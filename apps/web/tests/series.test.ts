import { describe, expect, it } from 'vitest';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import { DEFAULT_SERIES_TERMS, series, seriesCoefficient, seriesFromSentence } from '../src/engine/math/series';
import { Frac } from '../src/engine/math/fraction';
import { runMath } from '../src/engine/math';

const CTX: ParseContext = { board: [], lang: 'bn', problem: null } as unknown as ParseContext;

/** The expansion line, so a test asserts the mathematics rather than the prose around it. */
function expansion(input: string): string {
  const result = runMath('series', input);
  if (!result.ok) throw new Error(result.error);
  return result.outcome.resultLatex;
}

function refusal(input: string): string {
  const result = runMath('series', input);
  if (result.ok) throw new Error(`it should have refused: ${result.outcome.resultLatex}`);
  return result.error;
}

describe('the series table is exact', () => {
  it('gives the coefficients of e^u, sin u, cos u, ln(1+u) and 1/(1-u)', () => {
    expect(seriesCoefficient('exp', 0).equals(Frac.ONE)).toBe(true);
    expect(seriesCoefficient('exp', 3)).toEqual(new Frac(1, 6));
    expect(seriesCoefficient('sin', 0).isZero()).toBe(true);
    expect(seriesCoefficient('sin', 3)).toEqual(new Frac(-1, 6));
    expect(seriesCoefficient('sin', 5)).toEqual(new Frac(1, 120));
    expect(seriesCoefficient('cos', 0)).toEqual(Frac.ONE);
    expect(seriesCoefficient('cos', 2)).toEqual(new Frac(-1, 2));
    expect(seriesCoefficient('cos', 4)).toEqual(new Frac(1, 24));
    expect(seriesCoefficient('ln1p', 0).isZero()).toBe(true);
    expect(seriesCoefficient('ln1p', 3)).toEqual(new Frac(1, 3));
    expect(seriesCoefficient('ln1p', 4)).toEqual(new Frac(-1, 4));
    expect(seriesCoefficient('geometric', 7)).toEqual(Frac.ONE);
  });
});

describe('a series the offline engine owns', () => {
  it('expands e^x in ascending order', () => {
    expect(expansion('e^x to 5 terms')).toBe(
      '1 + x + \\frac{x^{2}}{2} + \\frac{x^{3}}{6} + \\frac{x^{4}}{24} + \\cdots',
    );
  });

  it('expands sin, cos and ln(1+x) with alternating signs', () => {
    expect(expansion('sin(x) to 3 terms')).toBe('x - \\frac{x^{3}}{6} + \\frac{x^{5}}{120} + \\cdots');
    expect(expansion('cos x to 3 terms')).toBe('1 - \\frac{x^{2}}{2} + \\frac{x^{4}}{24} + \\cdots');
    expect(expansion('ln(1+x) to 4 terms')).toBe(
      'x - \\frac{x^{2}}{2} + \\frac{x^{3}}{3} - \\frac{x^{4}}{4} + \\cdots',
    );
  });

  it('expands a geometric series and a scaled argument', () => {
    expect(expansion('1/(1-x) to 4 terms')).toBe('1 + x + x^{2} + x^{3} + \\cdots');
    // e^{2x}: the k-th power carries a^k = 2^k, and 2^2/2! = 2 while 2^3/3! = 4/3
    expect(expansion('e^(2x) to 4 terms')).toBe('1 + 2\\,x + 2\\,x^{2} + \\frac{4\\,x^{3}}{3} + \\cdots');
  });

  it('reads a Bengali and a plain request, and counts written terms', () => {
    const bn = seriesFromSentence('e^x এর ধারা ৪ পদ পর্যন্ত');
    expect(bn?.source).toBe('e^x');
    expect(bn?.terms).toBe(4);
    // "sin x" without brackets is what a teacher says
    expect(seriesFromSentence('sin x series')?.source).toBe('sin(x)');
    expect(seriesFromSentence('বিস্তার করো x^2')).toBeNull();
  });

  it('defaults to five terms and never writes more than eight', () => {
    expect(seriesFromSentence('series e^x')?.terms).toBe(DEFAULT_SERIES_TERMS);
    expect(seriesFromSentence('series e^x to 99 terms')?.terms).toBe(8);
    expect(series({ source: 'e^x', terms: 1, v: 'x' }, false).steps.at(-1)?.latex).toBe('1 + \\cdots');
  });

  it('refuses what the table does not own instead of guessing', () => {
    expect(refusal('tan(x) to 4 terms')).toMatch(/needs the maths service/);
    expect(refusal('e^(x+1) to 4 terms')).toMatch(/needs the maths service/);
    expect(refusal('sqrt(1+x) to 4 terms')).toMatch(/needs the maths service/);
  });
});

describe('the spoken series verb', () => {
  it('is claimed before the plain expand verb', () => {
    const bn = parseUtterance('e^x এর ধারা লিখো', CTX);
    const action = bn.actions[0];
    expect(action?.kind).toBe('MATH');
    if (action?.kind === 'MATH') {
      expect(action.op).toBe('series');
      expect(action.input).toContain('e^x');
    }
  });

  it('leaves an ordinary prose sentence alone', () => {
    const said = parseUtterance('আজকের ধারা শেষ', CTX);
    expect(said.actions.every((a) => a.kind !== 'MATH' || a.op !== 'series')).toBe(true);
  });
});
