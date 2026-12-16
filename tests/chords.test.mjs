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

const { fingering, practiceTrack } = runInNewContext(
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

test("practice audio produces a playable eight-chord chart", async () => {
  const audio = new Int16Array(await practiceTrack().arrayBuffer(), 44);
  const tracker = new Tracker(12000);
  tracker.feed(Float32Array.from({ length: audio.length / 2 }, (_, i) => audio[i * 2] / 32768));
  assert.deepEqual(Array.from(tracker.finish(), s => s.name), ["C", "G", "Am", "Em", "F", "Dm", "G", "C"]);
});
