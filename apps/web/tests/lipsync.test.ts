import { beforeEach, describe, expect, it } from 'vitest';
import { LipSync, mouthLevel, pushMouthLevel, resetMouth, rmsToMouth, subscribeMouth } from '../src/engine/lipsync';

describe('the mouth follows the real teacher voice', () => {
  beforeEach(() => resetMouth());

  it('opens on a step and never overshoots', () => {
    const lip = new LipSync();
    const first = lip.update(1, 0.02);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);
    let last = first;
    for (let i = 0; i < 40; i += 1) {
      const next = lip.update(1, 0.02);
      expect(next).toBeGreaterThanOrEqual(last);
      expect(next).toBeLessThanOrEqual(1);
      last = next;
    }
    expect(last).toBeGreaterThan(0.9);
  });

  it('closes more slowly than it opens', () => {
    const lip = new LipSync();
    for (let i = 0; i < 40; i += 1) lip.update(1, 0.02);
    const open = lip.openness;
    lip.update(0, 0.02);
    expect(lip.openness).toBeGreaterThan(0);
    expect(lip.openness).toBeLessThan(open);
  });

  it('clamps bad input and ignores negative time', () => {
    const lip = new LipSync();
    lip.update(5, 0.02);
    expect(lip.openness).toBeLessThanOrEqual(1);
    lip.reset();
    lip.update(Number.NaN, 0.02);
    expect(lip.openness).toBe(0);
    lip.update(1, -1);
    expect(lip.openness).toBe(0);
  });

  it('maps speech RMS into the renderer range', () => {
    expect(rmsToMouth(0)).toBe(0);
    expect(rmsToMouth(-1)).toBe(0);
    expect(rmsToMouth(Number.NaN)).toBe(0);
    expect(rmsToMouth(0.001)).toBeCloseTo(0.008, 5);
    expect(rmsToMouth(1)).toBe(1);
  });

  it('notifies subscribers and resets to closed', () => {
    const seen: number[] = [];
    const off = subscribeMouth((value) => seen.push(value));
    pushMouthLevel(1, 1000);
    pushMouthLevel(1, 1020);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBeGreaterThan(seen[0]);
    resetMouth();
    expect(seen[seen.length - 1]).toBe(0);
    expect(mouthLevel()).toBe(0);
    off();
    pushMouthLevel(1, 1100);
    expect(seen).toHaveLength(3);
  });
});
