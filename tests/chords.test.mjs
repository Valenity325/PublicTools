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

test("recognizes major, minor, seventh and suspended chords in all keys", () => {
  assert.equal(chords.length, 84);
  for (const chord of chords) {
    const tracker = new Tracker(12000);
    const notes = chord.notes.map(p => 48 + chord.root + (p - chord.root + 12) % 12);
    tracker.feed(synth(tracker.rate, notes));
    assert.deepEqual(Array.from(tracker.finish(), s => s.name), [chord.name], chord.name);
    assert.equal(transpose(transpose(chord.name, 5), -5), chord.name);
  }
});

test("the bass distinguishes suspended chords with identical pitch classes", () => {
  for (const rate of [11025, 12000, 16000]) {
    const tracker = new Tracker(rate);
    // E, F#, B reordered to put B at the bottom, then resolve to B major.
    for (const notes of [[40, 47, 54, 59], [35, 47, 52, 54], [35, 47, 51, 54]]) {
      tracker.feed(synth(rate, notes, 1.4, -9));
    }
    const chart = tracker.finish();
    assert.deepEqual(Array.from(chart, s => s.name), ["Esus2", "Bsus4", "B"]);
    chart.forEach((s, i) => assert.ok(Math.abs(s.start - 1.4 * i) < .3, s.name + " at " + s.start));
  }
});

test("suspensions resolve in the upper register and in picked accompaniment", () => {
  for (const picked of [false, true]) {
    const tracker = new Tracker(12000);
    for (const step of [2, 4, 5, 4]) {
      if (picked) {
        for (const index of [0, 1, 2, 1, 0, 2, 1, 2]) {
          tracker.feed(synth(tracker.rate, [[53, 53 + step, 72][index]], .25));
        }
      } else {
        tracker.feed(synth(tracker.rate, [65, 65 + step, 72], .65));
      }
    }
    assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["Fsus2", "F", "Fsus4", "F"]);
  }
});

test("two pitches do not establish a suspension, and silence or a solo note ends it", () => {
  for (const interval of [2, 5, 7]) {
    const tracker = new Tracker(12000);
    tracker.feed(synth(tracker.rate, [48, 48 + interval], 1.5));
    assert.deepEqual(Array.from(tracker.finish(), s => s.name), [none]);
  }
  const tracker = new Tracker(12000);
  for (const notes of [[50, 57, 64], [], [50, 57, 67], [50]]) tracker.feed(synth(tracker.rate, notes));
  assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["Dsus2", none, "Dsus4", none]);
});

test("a fading third can sustain an established triad until silence", () => {
  const tracker = new Tracker(12000);
  tracker.feed(synth(tracker.rate, [48, 52, 55]));
  const backing = synth(tracker.rate, [48, 55], 2);
  const third = synth(tracker.rate, [52], 2);
  tracker.feed(backing.map((v, i) => v + .1 * third[i]));
  tracker.feed(synth(tracker.rate, []));
  const segments = tracker.finish();
  assert.deepEqual(Array.from(segments, s => s.name), ["C", none]);
  assert.ok(Math.abs(segments[1].start - 3) < .2);
});

test("passing seconds and fourths do not displace an audible third", () => {
  const tracker = new Tracker(12000);
  for (const note of [67, 62, 65, 64, 67, 62]) {
    const backing = synth(tracker.rate, [36, 48, 52, 55], .5);
    const lead = synth(tracker.rate, [note], .5);
    tracker.feed(backing.map((sample, i) => sample + 2.2 * lead[i]));
  }
  assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["C"]);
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

test("note spelling follows the chord degrees, including seconds and fourths", () => {
  assert.deepEqual(Array.from(tones("F#maj7")), ["F#", "A#", "C#", "E#"]);
  assert.deepEqual(Array.from(tones("Eb7")), ["Eb", "G", "Bb", "Db"]);
  assert.deepEqual(Array.from(tones("Esus2")), ["E", "F#", "B"]);
  assert.deepEqual(Array.from(tones("Bsus4")), ["B", "E", "F#"]);
  assert.deepEqual(Array.from(tones("Bbsus4")), ["Bb", "Eb", "F"]);
  assert.deepEqual(Array.from(tones("C#sus2")), ["C#", "D#", "G#"]);
  assert.deepEqual(Array.from(tones("Gbsus4")), ["Gb", "Cb", "Db"]);
  assert.equal(transpose("Gbsus4", -4), "Dsus4");
});

const { fingering, voicings, practiceTrack, rankCapos, pcm16, waveBlob } = runInNewContext(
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

test("all guitar alternatives keep the chord tones and leave ringing strings outside the barre", () => {
  const tuning = [4, 9, 2, 7, 11, 4];
  for (const chord of chords) {
    const options = voicings(chord.name, "guitar");
    const seen = new Set();
    for (const { frets, barre, open, partial } of options) {
      const key = chord.name + " " + frets.join("/") + " " + Boolean(barre);
      assert.ok(!seen.has(key), key);
      seen.add(key);
      assert.equal(frets.length, 6);
      const pitches = new Set(frets.flatMap((f, i) => f < 0 ? [] : [(tuning[i] + f) % 12]));
      assert.deepEqual(pitches, new Set(chord.notes), key);
      assert.equal(open, frets.includes(0));
      assert.equal(partial, Boolean(barre) && open);
      const held = frets.filter(f => f > 0).length;
      assert.ok(held - (barre?.saved ?? 0) <= 4, key);
      if (barre) {
        const { from, to, fret, saved } = barre;
        assert.ok(fret > 0 && from < to);
        assert.equal(frets[from], fret);
        assert.equal(frets[to], fret);
        const covered = frets.slice(from, to + 1);
        assert.ok(covered.every(f => f >= fret), key);
        assert.equal(covered.filter(f => f === fret).length, saved + 1);
      }
    }
    for (let capo = 0; capo <= 12; capo++) {
      const choices = voicings(chord.name, "guitar", capo);
      assert.ok(choices.length > 0, chord.name + " capo " + capo);
      assert.ok(choices.every(v => v.high + capo <= 19));
    }
  }
  assert.equal(voicings("G/B", "guitar").length, 0);
  assert.equal(voicings(none, "guitar").length, 0);
});

test("guitar offers moved E and A forms and partial barres including the open high E", () => {
  const c = voicings("C", "guitar");
  const aShape = c.find(v => v.form === "A");
  assert.deepEqual(Array.from(aShape.frets), [-1, 3, 5, 5, 5, 3]);
  assert.equal(aShape.barre.fret, 3);
  const partial = c.find(v => v.partial && v.barre.fret === 5);
  assert.deepEqual(Array.from(partial.frets), [-1, 3, 5, 5, 5, 0]);
  assert.deepEqual([partial.barre.from, partial.barre.to], [2, 4]);
  assert.deepEqual(Array.from(voicings("G", "guitar").find(v => v.form === "E").frets), [3, 5, 5, 4, 3, 3]);
  assert.ok(voicings("A", "guitar").some(v => v.partial && v.barre.saved === 2));
  assert.ok(voicings("Bsus4", "guitar").some(v => v.partial && v.frets.join() === "-1,2,4,4,0,0"));
  assert.equal(voicings("C", "ukulele").length, 1);
});

test("the least-effort sequence can favor a nearby barre, with gaps aligned to the chart", () => {
  const off = names => rankCapos(names, "guitar").positions.find(p => p.fret === 0);
  assert.equal(off(["C"]).plan[0].barre, null);
  const progression = off(["Abm", "C", "Abm", none, "G/B", "C"]);
  assert.equal(progression.plan[1].partial, true);
  assert.equal(progression.plan[1].barre.fret, 5);
  assert.equal(progression.partials, 1);
  assert.equal(progression.barres, 2);
  assert.equal(progression.plan[3], null);
  assert.equal(progression.plan[4], null);
  assert.equal(progression.plan[5].barre, null);
  assert.equal(off(["Bbm"]).plan[0].form, "Am");
  assert.equal(off(["Abm", "Bbm", "Abm"]).plan[1].form, "Em");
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
  assert.deepEqual(fingering("Gbsus4", "ukulele"), fingering("F#sus4", "ukulele"));
  assert.equal(rankCapos(["Esus2", "F#sus4", "Dbsus2"], "guitar").known, 3);
  assert.equal(rankCapos([none, "G/B"], "ukulele").positions.length, 0);
  assert.equal(rankCapos([], "guitar").positions.length, 0);
  assert.ok(rankCapos(["Am7"], "ukulele").positions.every(p => Number.isFinite(p.score)));
});

test("temporary replay joins signed mono blocks at the tracker rate and preserves their duration", async () => {
  for (const rate of [11025, 12000]) {
    const tracker = new Tracker(rate);
    const parts = [];
    for (const block of [synth(rate, [48, 52, 55]), synth(rate, [45, 48, 52])]) {
      tracker.feed(block);
      parts.push(pcm16(block));
    }
    const wav = waveBlob(rate, parts);
    assert.equal(wav.type, "audio/wav");
    const bytes = await wav.arrayBuffer();
    const header = new DataView(bytes);
    assert.equal(header.getUint32(4, true), bytes.byteLength - 8);
    assert.equal(header.getUint16(22, true), 1);
    assert.equal(header.getUint32(24, true), rate);
    assert.equal(header.getUint32(40, true), bytes.byteLength - 44);
    const samples = new Int16Array(bytes, 44);
    assert.equal(samples.length / rate, tracker.duration);
    const replay = new Tracker(rate);
    replay.feed(Float32Array.from(samples, sample => sample / 32768));
    const result = replay.finish();
    assert.deepEqual(Array.from(result, s => s.name), ["C", "Am"]);
    assert.deepEqual(result, tracker.finish());
  }
  assert.deepEqual(Array.from(new Int16Array(pcm16(new Float32Array([-2, 0, 2])))), [-32767, 0, 32767]);
});

test("practice audio produces a playable eight-chord chart", async () => {
  const audio = new Int16Array(await practiceTrack().arrayBuffer(), 44);
  assert.equal(audio.length / 24000, 16);
  const tracker = new Tracker(12000);
  tracker.feed(Float32Array.from({ length: audio.length / 2 }, (_, i) => audio[i * 2] / 32768));
  assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["C", "G", "Am", "Em", "F", "Dm", "G", "C"]);
});
