import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';
import { parseExpression } from '../src/engine/math/parser';
import { polyToLatex } from '../src/engine/math/poly';

describe('math engine (exact rationals, no floating point)', () => {
  it('evaluates arithmetic with precedence', () => {
    const r = runMath('evaluate', '2 + 3 * 4');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toBe('14');
  });

  it('keeps exact fractions', () => {
    expect(polyToLatex(parseExpression('1/2 + 1/3'))).toBe('\\frac{5}{6}');
  });

  it('simplifies like terms', () => {
    const r = runMath('simplify', '2x + 3x - 4 + 1');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toBe('5x - 3');
  });

  it('expands a product', () => {
    const r = runMath('expand', '(x + 1)(x + 2)');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toBe('x^{2} + 3x + 2');
  });

  it('solves a linear equation with steps', () => {
    const r = runMath('solve', '2x + 3 = 7');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toBe('x = 2');
      expect(r.outcome.steps.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('solves a quadratic with two rational roots', () => {
    const r = runMath('solve', 'x^2 + 5x + 6 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toMatch(/x = -2.*x = -3/);
  });

  it('solves a quadratic with irrational roots symbolically', () => {
    const r = runMath('solve', 'x^2 - 2 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('\\sqrt{8}');
  });

  it('reports no real roots instead of inventing one', () => {
    const r = runMath('solve', 'x^2 + 1 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('no real solution');
  });

  it('factorises a quadratic', () => {
    const r = runMath('factor', 'x^2 + 5x + 6');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toBe('\\left(x + 2\\right)\\left(x + 3\\right)');
  });

  it('refuses unsupported input with a clear error (no silent wrong answer)', () => {
    const r = runMath('simplify', 'sin(x) + 1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('only the variable x');
  });

  it('computes mean, median and mode', () => {
    const mean = runMath('mean', '2, 4, 6, 8');
    const median = runMath('median', '2, 4, 6, 8');
    const mode = runMath('mode', '1, 2, 2, 3');
    expect(mean.ok && mean.outcome.resultLatex).toBe('5');
    expect(median.ok && median.outcome.resultLatex).toBe('5');
    expect(mode.ok && mode.outcome.resultLatex).toBe('2');
  });

  it('accepts Bengali digits', () => {
    const r = runMath('evaluate', '২ + ৩');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toBe('5');
  });

  it('rejects division by zero instead of returning Infinity', () => {
    const r = runMath('simplify', '1/0');
    expect(r.ok).toBe(false);
  });
});

describe('step quality', () => {
  it('does not repeat the same line twice', () => {
    const r = runMath('solve', 'x^2 + 5x + 6 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) {
      const latexes = r.outcome.steps.map((s) => s.latex);
      expect(new Set(latexes).size).toBe(latexes.length);
    }
  });

  it('keeps the sign correct when moving terms', () => {
    const r = runMath('solve', '2x + 3 = 7');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.steps.map((s) => s.latex)).toContain('2x - 4 = 0');
  });
});
