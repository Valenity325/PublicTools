import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const page = readFileSync(new URL("../tools/chords/index.html", import.meta.url), "utf8");
const script = id => page.match(new RegExp('<script[^>]* id="' + id + '">([\\s\\S]*?)</script>'))[1];
const { Tracker, chords, none, transpose, tones } = runInNewContext(script("chord-engine") + "\nChordEngine");

function synth(rate, notes, seconds = 1, cents = 0) {
  const audio = new Float32Array(Math.round(seconds * rate));
  for (const [j, midi] of notes.entries()) {
    const hz = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
    for (let i = 0; i < audio.length; i++) {
      const time = i / rate - j * .012;
      if (time < 0) continue;
      const phase = 2 * Math.PI * hz * time;
      audio[i] += .13 * Math.exp(-1.2 * time) *
        (Math.sin(phase) + .55 * Math.sin(phase * 2) + .31 * Math.sin(phase * 3) + .17 * Math.sin(phase * 5));
    }
  }
  return audio;
}

test("recognizes major, minor and seventh chords in all keys", () => {
  for (const chord of chords) {
    const tracker = new Tracker(12000);
    const notes = chord.notes.map(p => 48 + chord.root + (p - chord.root + 12) % 12);
    tracker.feed(synth(tracker.rate, notes));
    assert.deepEqual(Array.from(tracker.finish(), s => s.name), [chord.name], chord.name);
    assert.equal(transpose(transpose(chord.name, 5), -5), chord.name);
  }
});

test("strummed guitar changes, silence and timestamps survive different block sizes", () => {
  const progression = [[], [48, 52, 55, 60, 64], [43, 47, 50, 55, 59, 67], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60, 65], []];
  for (const rate of [11025, 12000, 16000]) {
    const tracker = new Tracker(rate);
    for (const notes of progression) {
      const sound = synth(rate, notes, 1, -11);
      for (let i = 0; i < sound.length; i += 128) tracker.feed(sound.subarray(i, i + 128));
    }
    const result = tracker.finish();
    assert.deepEqual(Array.from(result, s => s.name), [none, "C", "G", "Am", "F", none]);
    result.forEach(({ start }, i) => assert.ok(Math.abs(start - i) < .17, start + " vs " + i));
    assert.equal(tracker.duration, 6);
  }
});

test("silence, single notes and broadband noise yield no chord", () => {
  const tracker = new Tracker(12000);
  let seed = 42;
  tracker.feed(new Float32Array(8000));
  for (const note of [40, 45, 55, 69]) tracker.feed(synth(tracker.rate, [note]));
  tracker.feed(Float32Array.from({ length: 24000 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32 - .5;
  }));
  assert.deepEqual(Array.from(tracker.finish(), s => s.name), [none]);
  assert.equal(transpose(none, 7), none);
});

test("picks out a broken-chord accompaniment without song metadata or a chart", () => {
  const changes = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]];
  for (const rate of [11025, 12000, 16000]) {
    const tracker = new Tracker(rate);
    for (const notes of changes) {
      for (const string of [0, 1, 2, 1, 0, 2, 1, 2]) {
        const note = notes[string] + (string === 2 ? 12 : 0);
        const sound = synth(rate, [note], .25);
        for (let i = 0; i < sound.length; i += 512) tracker.feed(sound.subarray(i, i + 512));
      }
    }
    assert.ok(tracker.frames.length <= 13);
    assert.equal(tracker.segments[0].name, "C", "first chord available during playback");
    const chart = tracker.finish();
    assert.deepEqual(Array.from(chart, s => s.name), ["C", "G", "Am", "F"]);
    chart.forEach((s, i) => assert.ok(Math.abs(s.start - 2 * i) < .18, s.name + " at " + s.start));
  }
});

test("a moving melody does not replace a sustained backing chord", () => {
  const rate = 12000, tracker = new Tracker(rate);
  const changes = [[48, 52, 55], [43, 47, 50], [45, 48, 52]];
  const melody = [[67, 69, 67, 62], [69, 67, 64, 62], [64, 67, 64, 60]];
  changes.forEach((notes, bar) => {
    const audio = synth(rate, notes, 2);
    melody[bar].forEach((note, beat) => {
      const lead = synth(rate, [note], .5);
      const rhythm = synth(rate, [notes[0] - 12, ...notes], .5);
      for (let i = 0; i < lead.length; i++) audio[beat * rate / 2 + i] += .75 * rhythm[i] + 1.7 * lead[i];
    });
    tracker.feed(audio);
  });
  assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["C", "G", "Am"]);
});

test("the lookahead flushes short final chords at the end of a live stream", () => {
  const tracker = new Tracker(12000);
  for (const notes of [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]]) {
    tracker.feed(synth(tracker.rate, notes, .4));
  }
  const chart = tracker.finish();
  assert.deepEqual(Array.from(chart, s => s.name), ["C", "G", "Am", "F"]);
  assert.ok(chart.every((s, i) => s.start < tracker.duration && (!i || s.start > chart[i - 1].start)));
});

test("live audio blocks stay in order across worklet render boundaries", () => {
  let Processor;
  runInNewContext(script("chord-input"), {
    AudioWorkletProcessor: class {},
    registerProcessor(name, implementation) {
      assert.equal(name, "chord-input");
      Processor = implementation;
    }
  });
  for (const rate of [44100, 48000]) {
    const stride = Math.round(rate / 12000);
    const tracker = new Tracker(rate / stride);
    const node = new Processor({ processorOptions: { stride, hop: tracker.hop } });
    node.port = { postMessage: block => tracker.feed(block) };
    for (const chord of [[48, 52, 55], [45, 48, 52]]) {
      const samples = synth(rate, chord);
      for (let i = 0; i < samples.length; i += 128) node.process([[samples.subarray(i, i + 128)]]);
    }
    assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["C", "Am"]);
    assert.ok(Math.abs(tracker.duration - 2) < .101);
  }
});

test("note names use the chord's thirds and consistent accidentals", () => {
  assert.deepEqual(Array.from(tones("F#maj7")), ["F#", "A#", "C#", "E#"]);
  assert.deepEqual(Array.from(tones("Eb7")), ["Eb", "G", "Bb", "Db"]);
});

const { fingering, practiceTrack, rankCapos } = runInNewContext(
  script("chord-engine") + script("chord-music") + "\nChordMusic", { Blob, Math });

test("every displayed voicing plays all and only the labelled notes", () => {
  for (const [instrument, tuning] of Object.entries({ guitar: [4, 9, 2, 7, 11, 4], ukulele: [7, 0, 4, 9] })) {
    for (const chord of chords) {
      const frets = fingering(chord.name, instrument);
      const played = new Set(frets.flatMap((f, i) => f < 0 ? [] : [(tuning[i] + f) % 12]));
      assert.deepEqual(played, new Set(chord.notes), instrument + " " + chord.name);
    }
  }
});

test("capo shapes sound the target chord and edits round-trip at both transposition limits", () => {
  for (let capo = 0; capo <= 12; capo++) {
    for (const shift of [-11, -2, 0, 2, 11]) {
      for (const chord of chords) {
        const shape = transpose(chord.name, shift - capo);
        assert.equal(transpose(shape, capo), transpose(chord.name, shift));
        assert.equal(transpose(shape, capo - shift), chord.name);
      }
    }
  }
  assert.equal(transpose("D", -2), "C");
  assert.equal(transpose(none, -23), none);
});

test("capo suggestions use the selected instrument's shapes and keep the sounding key", () => {
  const song = ["C", "G", "Am", "F"];
  const guitar = rankCapos(song, "guitar");
  const best = guitar.positions[0];
  assert.equal(best.fret, 5);
  assert.equal(best.open, 4);
  assert.equal(best.barres, 0);
  assert.equal(guitar.positions.find(p => p.fret === 0).barres, 1);
  assert.deepEqual(song.map(name => transpose(name, -best.fret)), ["G", "D", "Em", "C"]);
  assert.equal(rankCapos(song, "ukulele").positions[0].fret, 0);
  assert.equal(rankCapos(song.map(name => transpose(name, -1)), "guitar").positions[0].fret, 4);
  assert.equal(rankCapos(["G", "D", "Em", "C"], "guitar").positions[0].fret, 0);
  assert.deepEqual(song, ["C", "G", "Am", "F"]);
});

test("rankings count repeated changes and compare all positions, including no capo", () => {
  const first = ["C", "G", "Am", "F"];
  const song = [...first, ...Array(8).fill("G")];
  const { positions, known } = rankCapos(song, "guitar");
  assert.equal(known, song.length);
  assert.equal(positions[0].fret, 0);
  assert.equal(positions[0].open, 11);
  assert.deepEqual(Array.from(positions, p => p.fret).sort((a, b) => a - b), Array.from({ length: 13 }, (_, i) => i));
  assert.ok(positions.every((p, i) => Number.isFinite(p.score) && (!i || p.score >= positions[i - 1].score)));
  assert.equal(positions.find(p => p.fret === 12).open, positions[0].open);
});

test("capo suggestions skip silence and unknown shapes, and match enharmonic chart spellings", () => {
  const mixed = rankCapos([none, "B", "Gb", "Abm", "E", "G/B", "Fadd9"], "guitar");
  assert.equal(mixed.known, 4);
  assert.equal(mixed.skipped, 2);
  assert.equal(mixed.positions[0].fret, 4);
  assert.deepEqual(fingering("Gb", "guitar"), fingering("F#", "guitar"));
  assert.equal(rankCapos([none, "G/B"], "ukulele").positions.length, 0);
  assert.equal(rankCapos([], "guitar").positions.length, 0);
  assert.ok(rankCapos(["Am7"], "ukulele").positions.every(p => Number.isFinite(p.score)));
});

test("practice audio produces a playable eight-chord chart", async () => {
  const audio = new Int16Array(await practiceTrack().arrayBuffer(), 44);
  assert.equal(audio.length / 24000, 16);
  const tracker = new Tracker(12000);
  tracker.feed(Float32Array.from({ length: audio.length / 2 }, (_, i) => audio[i * 2] / 32768));
  assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["C", "G", "Am", "Em", "F", "Dm", "G", "C"]);
});
