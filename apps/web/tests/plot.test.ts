import { describe, expect, test } from 'vitest';
import { formatTick, PLOT_SAMPLES, plotFunction, prettyPoly, ticks, valueAt } from '../src/engine/math/plot';
import { Frac } from '../src/engine/math/fraction';
import { parseExpression } from '../src/engine/math/parser';

const plot = (src: string) => {
  const result = plotFunction(src);
  if (!result.ok) throw new Error(`expected a plot for "${src}": ${result.error}`);
  return result.plot;
};

describe('plotFunction', () => {
  test('samples the curve from the exact engine, left to right', () => {
    const p = plot('x^2-4');
    expect(p.points).toHaveLength(PLOT_SAMPLES);
    expect(p.points[0][0]).toBe(-6);
    expect(p.points[p.points.length - 1][0]).toBe(6);
    const at = (x: number) => p.points.find(([px]) => Math.abs(px - x) < 1e-9)?.[1];
    // exact rational sampling: integer points carry no floating point error at all
    expect(at(0)).toBe(-4);
    expect(at(2)).toBe(0);
    expect(at(-2)).toBe(0);
    expect(at(3)).toBe(5);
    expect(at(-6)).toBe(32);
  });

  test('writes the caption a teacher would write', () => {
    expect(plot('x^2-4').pretty).toBe('y = x² − 4');
    expect(plot('2x+1').pretty).toBe('y = 2x + 1');
    expect(plot('x^3-2x').pretty).toBe('y = x³ − 2x');
    expect(plot('5').pretty).toBe('y = 5');
    expect(plot('-x^2+1').pretty).toBe('y = −x² + 1');
  });

  test('keeps LaTeX for the equation layer', () => {
    expect(plot('x^2-4').latex).toBe('x^{2} - 4');
  });

  test('frames a quadratic around its vertex so the shape is readable', () => {
    const p = plot('x^2-4');
    // vertex at (0, -4): the window is symmetric and clears both roots with room above
    expect(p.yMin).toBeCloseTo(-6.4);
    expect(p.yMax).toBeCloseTo(6.4);
    const q = plot('x^2+2x-3');
    // vertex at (-1, -4)
    expect(q.yMin).toBeCloseTo(-6.4);
    expect(q.yMax).toBeCloseTo(6.4);
  });

  test('a line always shows the origin', () => {
    const p = plot('2x+1');
    expect(p.yMin).toBeLessThan(0);
    expect(p.yMax).toBeGreaterThan(0);
    expect(p.points.every(([, y]) => Number.isFinite(y))).toBe(true);
  });

  test('reads Bengali digits inside the expression', () => {
    expect(plot('x^2 - ৪').pretty).toBe('y = x² − 4');
  });

  test('a variable other than x is plotted under its own name', () => {
    const p = plot('y^2-1');
    expect(p.variable).toBe('y');
    expect(p.pretty).toBe('f(y) = y² − 1');
  });

  test('refuses what the engine cannot sample, instead of drawing a guess', () => {
    expect(plotFunction('')).toEqual({ ok: false, error: 'no expression to plot' });
    const equation = plotFunction('x^2=4');
    expect(equation.ok).toBe(false);
    expect(equation.ok === false && equation.error).toMatch(/single expression/);
    const degree7 = plotFunction('x^7');
    expect(degree7.ok).toBe(false);
    expect(degree7.ok === false && degree7.error).toMatch(/degree 6/);
    // division by the variable is not a polynomial: the parser rejects it rather than sampling it
    expect(plotFunction('1/x').ok).toBe(false);
  });
});

describe('ticks', () => {
  test('uses a readable step', () => {
    expect(ticks(-6, 6, 6)).toEqual([-6, -4, -2, 0, 2, 4, 6]);
    expect(ticks(-6.4, 6.4, 6)).toEqual([-6, -4, -2, 0, 2, 4, 6]);
    expect(ticks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  });

  test('never returns binary noise or an impossible window', () => {
    for (const t of ticks(0, 0.3, 3)) expect(String(t)).not.toContain('0000000');
    expect(ticks(5, 5)).toEqual([]);
    expect(ticks(NaN, 5)).toEqual([]);
  });
});

describe('formatTick', () => {
  test('follows the classroom language', () => {
    expect(formatTick(-4, 'en')).toBe('−4');
    expect(formatTick(-4, 'bn')).toBe('−৪');
    expect(formatTick(2.5, 'bn')).toBe('২.৫');
    expect(formatTick(2.5, 'mixed')).toBe('২.৫');
  });
});

describe('prettyPoly and valueAt', () => {
  test('fraction coefficients stay readable', () => {
    const p = parseExpression('x^2/2-1');
    expect(prettyPoly(p)).toBe('(1/2)x² − 1');
  });

  test('valueAt is exact at rational points', () => {
    const p = parseExpression('3x^2-2x+1');
    expect(valueAt(p, new Frac(1, 2)).toString()).toBe('3/4');
  });
});
