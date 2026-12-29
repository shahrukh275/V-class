import { describe, expect, it } from 'vitest';
import { figureScale, solveCircle, solveRectangle, solveTriangle } from '../src/engine/geometry';

describe('measured figures', () => {
  it('draws a 3-4-5 triangle with the right angle at A', () => {
    const t = solveTriangle([3, 4, 5], 'cm');
    expect(t.kind).toBe('triangle');
    expect(t.sideLabels).toEqual(['3 cm', '5 cm', '4 cm']);
    expect(t.rightAngleAt).toBe(0);
  });

  it('keeps the drawn sides in the same ratio as the real ones', () => {
    const t = solveTriangle([3, 4, 5], 'cm');
    const len = (i: number) => {
      const p = t.points[i];
      const q = t.points[(i + 1) % 3];
      return Math.hypot(q.x - p.x, q.y - p.y);
    };
    const [ab, bc, ca] = [len(0), len(1), len(2)];
    // AB:CA:BC must equal 3:4:5
    expect(ab / ca).toBeCloseTo(3 / 4, 1);
    expect(bc / ca).toBeCloseTo(5 / 4, 1);
  });

  it('marks no right angle when the sides do not make one', () => {
    expect(solveTriangle([4, 5, 6]).rightAngleAt).toBeNull();
  });

  it('refuses sides that cannot close a triangle', () => {
    expect(() => solveTriangle([1, 1, 9])).toThrow(/cannot close/);
    expect(() => solveTriangle([3, 4])).toThrow(/three positive sides/);
  });

  it('a rectangle carries its two sizes on all four sides', () => {
    const r = solveRectangle([6, 4], 'cm');
    expect(r.sideLabels).toEqual(['6 cm', '4 cm', '6 cm', '4 cm']);
    expect(r.rightAngleAt).toBe(0);
  });

  it('a circle carries its radius and a drawn radius that matches the scale', () => {
    const c = solveCircle([5], 'cm');
    expect(c.sideLabels).toEqual(['5 cm']);
    expect(c.radius).toBeGreaterThan(0);
    expect(figureScale(c)).toBeCloseTo(c.radius! / 5, 5);
  });
});
