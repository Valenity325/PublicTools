import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const page = readFileSync(new URL("../tools/tuner/index.html", import.meta.url), "utf8");
const script = page.match(/<script id="tuner-pitch">([\s\S]*?)<\/script>/)[1];
const { tunings, PitchDetector, frequency, centsBetween, nearestString } = runInNewContext(script + "\nTunerPitch");

function stringSound(size, rate, hz, partials) {
  return Float32Array.from({ length: size }, (_, i) => {
    const phase = 2 * Math.PI * hz * i / rate;
    return partials.reduce((sum, gain, h) => sum + .15 * gain * Math.sin((h + 1) * phase + .14 * h), 0);
  });
}

test("harmonic-rich open strings keep their octave and cent offset", () => {
  // A dominant second harmonic can produce a false period at half the string's period.
  // At 32 kHz an unrefined period multiple can also bias the low guitar E by several cents.
  for (const rate of [32000, 44100, 48000]) {
    const detector = new PitchDetector(rate);
    for (const notes of Object.values(tunings)) {
      for (const [index, midi] of notes.entries()) {
        for (const cents of [-49, 0, 27]) {
          const hz = frequency(midi, 440) * 2 ** (cents / 1200);
          for (const partials of [[.25, 1, .1, .12], [.6, .9, .65, .45, .3, .2]]) {
            const measured = detector.detect(stringSound(detector.frameSize, rate, hz, partials));
            assert.ok(Math.abs(centsBetween(measured, hz)) < 1, rate + " Hz sample rate, MIDI " + midi + ", offset " + cents);
            assert.equal(nearestString(notes, measured, 440, 0), index);
          }
        }
      }
    }
    assert.equal(detector.detect(new Float32Array(detector.frameSize)), 0);
  }
});
