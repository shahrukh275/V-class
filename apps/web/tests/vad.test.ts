import { describe, expect, test } from 'vitest';
import { DEFAULT_VAD, SAMPLE_RATE, SpeechDetector, frameLengthMs, rms, zeroCrossingRate } from '../src/engine/vad';

/** A frame of silence, then a frame of a loud tone — enough to drive the state machine deterministically. */
const quiet = () => new Float32Array(frameLengthMs(DEFAULT_VAD.frameMs));
const loud = (amplitude = 0.2) => {
  const n = frameLengthMs(DEFAULT_VAD.frameMs);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = amplitude * Math.sin((2 * Math.PI * 180 * i) / SAMPLE_RATE);
  return out;
};

describe('voice activity detection without a model (ADR-038)', () => {
  test('energy and zero-crossing rate are measured on the frame, not guessed', () => {
    expect(rms(quiet())).toBe(0);
    expect(rms(loud(0.5))).toBeGreaterThan(0.3);
    expect(zeroCrossingRate(quiet())).toBe(0);
    // a 180 Hz tone crosses zero about twice per period
    expect(zeroCrossingRate(loud())).toBeGreaterThan(0.01);
    expect(zeroCrossingRate(loud())).toBeLessThan(0.1);
  });

  test('an utterance opens on speech and closes only after the hangover', () => {
    const vad = new SpeechDetector();
    expect(vad.push(loud()).event).toBe('start');
    // 200 ms of speech: past the 180 ms minimum, so this one is a sentence rather than a cough
    for (let i = 0; i < 9; i += 1) vad.push(loud());

    // 400 ms of silence is a pause inside a sentence, not the end of one
    let last;
    for (let i = 0; i < 20; i += 1) last = vad.push(quiet());
    expect(last!.speaking).toBe(true);
    expect(last!.event).toBeNull();

    // past the 500 ms hangover it ends, and the speech it carried is reported
    let ended = null;
    for (let i = 0; i < 10; i += 1) {
      const verdict = vad.push(quiet());
      if (verdict.event === 'end') ended = verdict;
    }
    expect(ended).not.toBeNull();
    expect(ended!.speechMs).toBe(DEFAULT_VAD.frameMs * 10);
  });

  test('a cough shorter than the minimum is dropped, not written on the board', () => {
    const vad = new SpeechDetector();
    vad.push(loud());
    let ignored = false;
    for (let i = 0; i < 40; i += 1) {
      const verdict = vad.push(quiet());
      if (verdict.event === 'ignored') ignored = true;
    }
    expect(ignored).toBe(true);
  });

  test('a microphone left open is cut at the maximum instead of running for ever', () => {
    const vad = new SpeechDetector({ ...DEFAULT_VAD, maxUtteranceMs: 200 });
    let cut = false;
    for (let i = 0; i < 20 && !cut; i += 1) cut = vad.push(loud()).event === 'end';
    expect(cut).toBe(true);
  });

  test('30 seconds of room noise can never open an utterance below the threshold', () => {
    const vad = new SpeechDetector();
    const noise = new Float32Array(frameLengthMs(20));
    for (let i = 0; i < noise.length; i += 1) noise[i] = 0.002 * (i % 7 === 0 ? -1 : 1);
    for (let frame = 0; frame < 1500; frame += 1) {
      expect(vad.push(noise).event).not.toBe('start');
    }
  });
});
