/**
 * Mouth openness from the real teacher's voice.
 *
 * The virtual teacher never speaks; it *mimes* the real teacher so the student sees the person they hear.
 * This is deliberately energy-based (RMS), not phoneme/viseme based: it needs no TTS, no model and no
 * licence, and it can follow the live microphone. Attack is faster than release so a mouth opens with a
 * syllable and closes naturally instead of chattering.
 */
export class LipSync {
  private value = 0;

  update(level: number, dtSeconds: number): number {
    const target = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
    const dt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(0.1, dtSeconds)) : 0;
    const rate = target > this.value ? 16 : 7;
    const k = 1 - Math.exp(-rate * dt);
    this.value += (target - this.value) * k;
    if (this.value < 0.005 && target === 0) this.value = 0;
    return this.value;
  }

  get openness(): number {
    return this.value;
  }

  reset(): void {
    this.value = 0;
  }
}

/** Speech RMS is small; scale it into the 0..1 the renderer wants and clamp. */
export function rmsToMouth(level: number): number {
  if (!Number.isFinite(level) || level <= 0) return 0;
  return Math.min(1, level * 8);
}

const engine = new LipSync();
let value = 0;
let lastAt = 0;
const listeners = new Set<(openness: number) => void>();
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * One shared store: both views render the same mouth from the same audio. `at` is injectable so the
 * smoothing is unit-testable without a real clock.
 */
export function pushMouthLevel(level: number, at: number = clock()): number {
  const dt = lastAt ? (at - lastAt) / 1000 : 1 / 60;
  lastAt = at;
  value = engine.update(level, dt);
  for (const listener of listeners) listener(value);
  return value;
}

export function mouthLevel(): number {
  return value;
}

export function subscribeMouth(listener: (openness: number) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetMouth(): void {
  engine.reset();
  value = 0;
  lastAt = 0;
  for (const listener of listeners) listener(0);
}
