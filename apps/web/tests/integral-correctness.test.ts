import { describe, expect, it } from 'vitest';
import { Frac } from '../src/engine/math/fraction';
import { integrate, latex, parse } from '../src/engine/math/symbolic';
import type { Expr } from '../src/engine/math/symbolic';

/**
 * Every antiderivative the table prints is checked by differentiating it back at sample points.
 *
 * A table entry can be *shaped* right and still be wrong: `∫√(x² − 1) dx` answered `x√(x²−1)/2 + arcsin(x)/2`
 * (ADR-156) because the difference-of-squares branch never looked at which side the constant was on. Comparing latex
 * would not have caught that; a numeric derivative of the answer against the integrand does.
 */

function value(expr: Expr, x: number): number {
  switch (expr.k) {
    case 'num':
      return expr.v.toNumber();
    case 'const':
      return expr.name === 'e' ? Math.E : Math.PI;
    case 'var':
      return x;
    case 'add':
      return expr.terms.reduce((sum, term) => sum + value(term, x), 0);
    case 'mul':
      return expr.factors.reduce((product, factor) => product * value(factor, x), 1);
    case 'pow':
      return value(expr.base, x) ** value(expr.exp, x);
    case 'fn': {
      const u = value(expr.arg, x);
      switch (expr.name) {
        case 'sin':
          return Math.sin(u);
        case 'cos':
          return Math.cos(u);
        case 'tan':
          return Math.tan(u);
        case 'cot':
          return 1 / Math.tan(u);
        case 'sec':
          return 1 / Math.cos(u);
        case 'csc':
          return 1 / Math.sin(u);
        case 'ln':
          return Math.log(u);
        case 'exp':
          return Math.exp(u);
        case 'sqrt':
          return Math.sqrt(u);
        case 'asin':
          return Math.asin(u);
        case 'atan':
          return Math.atan(u);
        default:
          throw new Error(`no numeric value for ${expr.name}`);
      }
    }
  }
}

/** d/dx of the antiderivative, by a central difference — the answer is checked, not its spelling. */
function slope(expr: Expr, x: number): number {
  const h = 1e-6 * Math.max(1, Math.abs(x));
  const at = (t: number) => value(expr, t);
  return (at(x + h) - at(x - h)) / (2 * h);
}

const SAMPLES: Record<string, number[]> = {
  'sqrt(x^2-1)': [2, 3, 5],
  'sqrt(x^2-4)': [3, 4, 6],
  'sqrt(1+x^2)': [-2, 0, 1.5],
  'sqrt(x^2+4)': [-3, 0, 2],
  'sqrt(1-x^2)': [-0.5, 0, 0.5],
  'sqrt(4-x^2)': [-1, 0, 1],
  'ln(x^2)': [1, 2, 5],
  'ln((2x+1)^3)': [1, 2, 4],
  '1/(x*ln(x))': [2, 3, 7],
  '1/(x*ln(x)^2)': [2, 3, 7],
  'ln(x)/x': [0.5, 2, 5],
  '3/(x*ln(x))': [2, 4, 9],
  '1/((2x+1)*ln(2x+1))': [1, 2, 3],
};

describe('every printed antiderivative differentiates back to its integrand', () => {
  for (const [source, points] of Object.entries(SAMPLES)) {
    it(`∫ ${source} dx`, () => {
      const antiderivative = integrate(parse(source).expr, 'x');
      for (const x of points) {
        const expected = value(parse(source).expr, x);
        const actual = slope(antiderivative, x);
        const tolerance = Math.max(1e-4, Math.abs(expected) * 1e-3);
        expect(Math.abs(actual - expected)).toBeLessThan(tolerance);
      }
    });
  }

  it('keeps the arcsin form for a² − u², where it is the right answer', () => {
    const answer = latex(integrate(parse('sqrt(4-x^2)').expr, 'x'));
    expect(answer).toContain('\\arcsin');
    const wrongSide = latex(integrate(parse('sqrt(x^2-4)').expr, 'x'));
    expect(wrongSide).not.toContain('\\arcsin');
  });

  it('writes the logarithmic-derivative answers as a textbook does', () => {
    expect(latex(integrate(parse('ln(x^2)').expr, 'x'))).toBe(
      '2\\,\\left(x\\,\\ln\\left(x\\right) - x\\right)',
    );
    expect(latex(integrate(parse('1/(x*ln(x))').expr, 'x'))).toBe('\\ln\\left(\\ln\\left(x\\right)\\right)');
    expect(latex(integrate(parse('ln(x)/x').expr, 'x'))).toBe('\\frac{\\ln\\left(x\\right)^{2}}{2}');
    expect(latex(integrate(parse('1/(x*ln(x)^2)').expr, 'x'))).toBe('-\\frac{1}{\\ln\\left(x\\right)}');
  });

  it('refuses what it cannot take, rather than guessing', () => {
    expect(() => integrate(parse('sin(x)/x').expr, 'x')).toThrow(/maths service/u);
    expect(() => integrate(parse('1/(x^2*ln(x))').expr, 'x')).toThrow(/maths service/u);
    expect(() => integrate(parse('ln(ln(x))').expr, 'x')).toThrow(/maths service/u);
    expect(() => integrate(parse('e^(x^2)').expr, 'x')).toThrow(/maths service/u);
  });

  it('does not hijack a power of a logarithm of another argument', () => {
    // `ln(x)/ln(2x)` is not a logarithmic derivative: the two arguments differ
    expect(() => integrate(parse('ln(x)/(x*ln(2x))').expr, 'x')).toThrow(/maths service/u);
  });
});

describe('a fraction of ln x keeps its constant', () => {
  it('scales the answer by the numerator', () => {
    const scaled = integrate(parse('3/(x*ln(x))').expr, 'x');
    const plain = integrate(parse('1/(x*ln(x))').expr, 'x');
    expect(value(scaled, 4)).toBeCloseTo(3 * value(plain, 4), 9);
  });

  it('scales by 1/a when the argument is shifted', () => {
    const answer = latex(integrate(parse('1/((2x+1)*ln(2x+1))').expr, 'x'));
    expect(answer).toBe('\\frac{\\ln\\left(\\ln\\left(2\\,x + 1\\right)\\right)}{2}');
  });

  it('is exact, not a decimal', () => {
    // a coefficient that is not an integer still comes out as a fraction
    expect(latex(integrate(parse('1/(3x*ln(3x))').expr, 'x'))).toBe('\\frac{\\ln\\left(\\ln\\left(3\\,x\\right)\\right)}{3}');
    expect(Frac.ONE.toNumber()).toBe(1);
  });
});
