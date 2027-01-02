import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';
import { parseEquationWithVar, parseExpression } from '../src/engine/math/parser';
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

  it('solves a cubic with a rational root and a quadratic factor', () => {
    const r = runMath('solve', 'x^3 - 6x^2 + 11x - 6 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.title).toMatch(/Cubic/);
      expect(r.outcome.resultLatex).toContain('x = 1');
      expect(r.outcome.resultLatex).toContain('x = 2');
      expect(r.outcome.resultLatex).toContain('x = 3');
    }
  });

  it('solves a cubic with one rational root and exact surd roots', () => {
    const r = runMath('solve', 'x^3 - 2x = 0');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('x = 0');
      expect(r.outcome.resultLatex).toContain('\\sqrt{8}');
    }
  });

  it('answers a cubic with no rational root numerically, and the root is checked', () => {
    const r = runMath('solve', 'x^3 + x + 1 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.title).toMatch(/Cubic/);
      // the one real root is -0.6823278038..., so it is written as a rounded decimal, never as a surd
      expect(r.outcome.resultLatex).toContain('x = -0.682328');
      expect(r.outcome.resultLatex).not.toContain('\\sqrt');
      expect(r.outcome.steps.some((step) => /Cardano/.test(step.note))).toBe(true);
    }
  });

  it('answers a three-root cubic with the trigonometric form', () => {
    const r = runMath('solve', 'x^3 - 3x + 1 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('x = -1.879385');
      expect(r.outcome.resultLatex).toContain('x = 0.347296');
      expect(r.outcome.resultLatex).toContain('x = 1.532089');
      expect(r.outcome.steps.some((step) => /trigonometric/i.test(step.note))).toBe(true);
    }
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
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('\\left(x + 2\\right)');
      expect(r.outcome.resultLatex).toContain('\\left(x + 3\\right)');
    }
  });

  it('refuses unsupported input with a clear error (no silent wrong answer)', () => {
    const r = runMath('simplify', 'sin(x) + 1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('one variable at a time');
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

describe('the engine carries the teacher\'s own variable', () => {
  it('solves for y', () => {
    const r = runMath('solve', '3y - 4 = 8');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toBe('y = 4');
      expect(r.outcome.steps[0].latex).toBe('3y - 4 = 8');
    }
  });

  it('solves for t with the letter in every step', () => {
    const r = runMath('solve', '5t + 2 = 17');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toBe('t = 3');
      expect(r.outcome.steps.some((step) => step.latex.includes('t = \\frac'))).toBe(true);
    }
  });

  it('solves a quadratic in n', () => {
    const r = runMath('solve', 'n^2 - 5n + 6 = 0');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('n = ');
  });

  it('factors in y', () => {
    const r = runMath('factor', 'y^2 + 5y + 6');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('\\left(y + 2\\right)');
      expect(r.outcome.resultLatex).toContain('\\left(y + 3\\right)');
    }
  });

  it('still refuses two different letters', () => {
    const r = runMath('solve', '2x + 3y = 6');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('one variable at a time');
  });
});

describe('an equation is read as one unknown, not two', () => {
  it('refuses to fold y = 3x + 1 into a single-letter polynomial', () => {
    expect(() => parseEquationWithVar('y = 3x + 1')).toThrow(/one variable/);
  });

  it('still reads an equation that uses the same letter on both sides', () => {
    expect(parseEquationWithVar('2y + 4 = 8').v).toBe('y');
    expect(parseEquationWithVar('x^2 + 5x + 6 = 0').v).toBe('x');
  });
});

describe('both-sides algebra', () => {
  it('adds, subtracts, multiplies and divides both sides with an exact operand', () => {
    const add = runMath('add', '2 | x + 3 = 7');
    expect(add.ok && add.outcome.resultLatex).toBe('x + 5 = 9');
    const sub = runMath('subtract', '2 | x + 3 = 7');
    expect(sub.ok && sub.outcome.resultLatex).toBe('x + 1 = 5');
    const mul = runMath('multiply', '2 | x + 3 = 7');
    expect(mul.ok && mul.outcome.resultLatex).toBe('2x + 6 = 14');
    const div = runMath('divide', '2 | x + 3 = 7');
    expect(div.ok && div.outcome.resultLatex).toContain('\\frac{1}{2}x');
  });

  it('squares both sides', () => {
    const r = runMath('square', 'x + 3 = 7');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('49');
  });

  it('refuses division by zero and a missing equation', () => {
    const zero = runMath('divide', '0 | x + 1 = 2');
    expect(zero.ok).toBe(false);
    const missing = runMath('add', '2');
    expect(missing.ok).toBe(false);
  });

  it('computes GCD and LCM of whole numbers', () => {
    const gcd = runMath('gcd', '48, 18');
    expect(gcd.ok && gcd.outcome.resultLatex).toBe('6');
    const lcm = runMath('lcm', '4, 6');
    expect(lcm.ok && lcm.outcome.resultLatex).toBe('12');
    expect(runMath('gcd', '2.5, 5').ok).toBe(false);
  });

  it('computes a percentage in English and Bengali order', () => {
    const a = runMath('percent', '25% of 80');
    expect(a.ok && a.outcome.resultLatex).toBe('20');
    const b = runMath('percent', '৮০ এর ২৫%');
    expect(b.ok && b.outcome.resultLatex).toBe('20');
    const c = runMath('percent', '৮০ এর ২৫ শতাংশ');
    expect(c.ok && c.outcome.resultLatex).toBe('20');
    expect(runMath('percent', 'no numbers here').ok).toBe(false);
  });
});