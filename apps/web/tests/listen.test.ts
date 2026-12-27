import { describe, expect, test } from 'vitest';
import { EMPTY_LISTEN, Listener, levelOf, type FrameSource } from '../src/engine/listen';
import { DEFAULT_VAD, SAMPLE_RATE, frameLengthMs } from '../src/engine/vad';

const frame = (amplitude: number) => {
  const n = frameLengthMs(DEFAULT_VAD.frameMs);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = amplitude * Math.sin((2 * Math.PI * 200 * i) / SAMPLE_RATE);
  return out;
};

/** A stream scripted in advance: no microphone, no browser, no model. */
function scripted(frames: Float32Array[]): FrameSource {
  let at = 0;
  return { read: () => (at < frames.length ? frames[at++] : null) };
}

describe('listening without a recogniser (ADR-039)', () => {
  test('the meter is a level, not a guess: silence is 0 and a loud tone is high', () => {
    expect(levelOf(frame(0))).toBe(0);
    expect(levelOf(frame(0.0005))).toBe(0);
    expect(levelOf(frame(0.9))).toBeGreaterThan(0.35);
    expect(levelOf(frame(0.9))).toBeLessThanOrEqual(1);
  });

  test('nothing is reported until listening starts', () => {
    const listener = new Listener(scripted([frame(0.2)]));
    expect(listener.tick()).toBeNull();
    expect(listener.snapshot).toEqual(EMPTY_LISTEN);
  });

  test('speech is counted, silence is not, and the stream end stops listening', () => {
    const frames = [
      ...Array.from({ length: 10 }, () => frame(0.2)), // 200 ms of speech
      ...Array.from({ length: 30 }, () => frame(0)), // 600 ms of silence: the utterance closes
      ...Array.from({ length: 10 }, () => frame(0)), // nothing more
    ];
    let changes = 0;
    const listener = new Listener(scripted(frames), () => (changes += 1));
    listener.start();
    const state = listener.drain();
    expect(state.utterances).toBe(1);
    expect(state.lastSpeechMs).toBe(DEFAULT_VAD.frameMs * 10);
    expect(state.running).toBe(false);
    expect(changes).toBeGreaterThan(0);
  });

  test('a cough is not counted as something the teacher said', () => {
    const frames = [...Array.from({ length: 2 }, () => frame(0.3)), ...Array.from({ length: 30 }, () => frame(0))];
    const listener = new Listener(scripted(frames));
    listener.start();
    expect(listener.drain().utterances).toBe(0);
  });

  test('the picture can be stopped and started again without carrying a stale level', () => {
    const listener = new Listener(scripted([frame(0.5), frame(0)]));
    listener.start();
    listener.tick();
    expect(listener.snapshot.level).toBeGreaterThan(0);
    listener.stop();
    expect(listener.snapshot.level).toBe(0);
    expect(listener.snapshot.speaking).toBe(false);
    expect(listener.snapshot.running).toBe(false);
  });
});
