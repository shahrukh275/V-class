import { describe, expect, it } from 'vitest';
import { cubicDiscriminant, depressCubic, realCubicRoots, rootLatex } from '../src/engine/math/cubic';
import { Frac } from '../src/engine/math/fraction';

/** Coefficients in the order the solver uses: [d, c, b, a] for ax³ + bx² + cx + d. */
const cubic = (a: number, b: number, c: number, d: number) => [new Frac(d), new Frac(c), new Frac(b), new Frac(a)];

describe('a cubic with no rational root (ADR-125)', () => {
  it('depresses the cubic, removing the square term', () => {
    // x³ - 3x² + 3x - 1 = (x - 1)³, so the depressed cubic is t³ with x = t - shift = t + 1
    const { shift, p, q } = depressCubic(new Frac(-1), new Frac(3), new Frac(-3), new Frac(1));
    expect(shift.toNumber()).toBe(-1);
    expect(p.isZero()).toBe(true);
    expect(q.isZero()).toBe(true);
  });

  it('reads the discriminant that says how many real roots there are', () => {
    const one = depressCubic(new Frac(1), new Frac(1), new Frac(0), new Frac(1));
    expect(cubicDiscriminant(one.p, one.q).toNumber()).toBeGreaterThan(0);
    const three = depressCubic(new Frac(1), new Frac(-3), new Frac(0), new Frac(1));
    expect(cubicDiscriminant(three.p, three.q).toNumber()).toBeLessThan(0);
  });

  it('answers the single real root of x³ + x + 1', () => {
    const solved = realCubicRoots(cubic(1, 0, 1, 1))!;
    expect(solved.kind).toBe('one');
    expect(solved.roots).toEqual([-0.682328]);
    // substituted back: (-0.682328)³ + (-0.682328) + 1 is a few parts in a million
    const x = solved.roots[0];
    expect(Math.abs(x ** 3 + x + 1)).toBeLessThan(1e-5);
  });

  it('answers all three real roots of x³ - 3x + 1, in order', () => {
    const solved = realCubicRoots(cubic(1, 0, -3, 1))!;
    expect(solved.kind).toBe('three');
    expect(solved.roots).toEqual([-1.879385, 0.347296, 1.532089]);
    for (const x of solved.roots) expect(Math.abs(x ** 3 - 3 * x + 1)).toBeLessThan(1e-5);
  });

  it('answers a repeated root once, and it is checked like any other', () => {
    // t³ - 3t + 2 = (t - 1)²(t + 2)
    const solved = realCubicRoots(cubic(1, 0, -3, 2))!;
    expect(solved.kind).toBe('double');
    expect(solved.roots).toEqual([-2, 1]);
  });

  it('keeps a scaled cubic honest: 2x³ - 4x + 1 has no rational root either', () => {
    const solved = realCubicRoots(cubic(2, 0, -4, 1))!;
    expect(solved.kind).toBe('three');
    for (const x of solved.roots) expect(Math.abs(2 * x ** 3 - 4 * x + 1)).toBeLessThan(1e-5);
  });

  it('refuses what it cannot stand behind', () => {
    expect(realCubicRoots(cubic(0, 0, 1, 1))).toBeNull();
    expect(realCubicRoots([])).toBeNull();
  });

  it('prints a root as a trimmed decimal, never as -0', () => {
    expect(rootLatex(-0.6823278038280193)).toBe('-0.682328');
    expect(rootLatex(1.5)).toBe('1.5');
    expect(rootLatex(-0.0000001)).toBe('0');
  });
});
