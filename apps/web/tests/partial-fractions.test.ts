import { describe, expect, it } from 'vitest';
import { integrate, latex, parse } from '../src/engine/math/symbolic';

/** The antiderivative a teacher writes on the board, or `null` when the engine refuses (ADR-147). */
const tex = (source: string): string | null => {
  try {
    return latex(integrate(parse(source).expr, 'x'));
  } catch {
    return null;
  }
};

describe('partial fractions, for the rational integrands a board carries (ADR-147)', () => {
  it('separates two different linear factors', () => {
    expect(tex('(x+1)/(x^2-3x+2)')).toBe('-2\\,\\ln\\left(x - 1\\right) + 3\\,\\ln\\left(x - 2\\right)');
    expect(tex('1/((x+1)*(x+2))')).toBe('\\ln\\left(x + 1\\right) - \\ln\\left(x + 2\\right)');
  });

  it('keeps the difference-of-squares form the table already owns, because the table answers first', () => {
    expect(tex('1/(x^2-1)')).toBe('\\frac{\\ln\\left(\\frac{x - 1}{x + 1}\\right)}{2}');
  });

  it('writes a repeated linear factor as a power, not as a single log', () => {
    expect(tex('5/(x-2)^2')).toBe('-\\frac{5}{x - 2}');
    expect(tex('1/x^2')).toBe('-\\frac{1}{x}');
    expect(tex('1/(x^2+2x+1)')).toBe('-\\frac{1}{x + 1}');
    expect(tex('1/(x*(x+1)^2)')).toBe('\\ln\\left(x\\right) - \\ln\\left(x + 1\\right) + \\frac{1}{\\left(x + 1\\right)}');
  });

  it('finds every root behind a zero root, instead of dropping the rest of the factorisation', () => {
    expect(tex('1/(x^3-x)')).toBe(
      '-\\ln\\left(x\\right) + \\frac{\\ln\\left(x - 1\\right)}{2} + \\frac{\\ln\\left(x + 1\\right)}{2}',
    );
    expect(tex('1/(x^3-2x^2)')).toBe(
      '-\\frac{\\ln\\left(x\\right)}{4} + \\frac{1}{2\\,x} + \\frac{\\ln\\left(x - 2\\right)}{4}',
    );
  });

  it('splits a cubic into a log and an arctan, with the surd printed as a surd', () => {
    expect(tex('x/(1+x^3)')).toBe(
      '-\\frac{\\ln\\left(x + 1\\right)}{3} + \\frac{\\ln\\left(x^{2} - x + 1\\right)}{6} + \\frac{\\sqrt{3}\\,\\arctan\\left(\\frac{\\left(2\\,x - 1\\right)\\,\\sqrt{3}}{3}\\right)}{3}',
    );
  });

  it('turns an irreducible quadratic into one log and one arctan', () => {
    expect(tex('1/(x^2+4x+13)')).toBe('\\frac{\\arctan\\left(\\frac{2\\,x + 4}{6}\\right)}{3}');
    expect(tex('(2x+3)/(x^2+x+1)')).toBe(
      '\\ln\\left(x^{2} + x + 1\\right) + \\frac{4\\,\\sqrt{3}\\,\\arctan\\left(\\frac{\\left(2\\,x + 1\\right)\\,\\sqrt{3}}{3}\\right)}{3}',
    );
    expect(tex('x/(x^2+1)')).toBe('\\frac{\\ln\\left(x^{2} + 1\\right)}{2}');
  });

  it('reduces a surd instead of printing √8', () => {
    // ∫dx/(x²+2) = (1/√2) arctan(x/√2); the board writes it as √2·arctan(x√2/2)/2
    expect(tex('1/(x^2+2)')).toBe('\\frac{\\sqrt{2}\\,\\arctan\\left(\\frac{x\\,\\sqrt{2}}{2}\\right)}{2}');
  });

  it('divides an improper fraction before decomposing it', () => {
    expect(tex('(x^3+1)/(x+1)')).toBe('x - \\frac{x^{2}}{2} + \\frac{x^{3}}{3}');
    expect(tex('(x^2+1)/(x-1)')).toBe('x + \\frac{x^{2}}{2} + 2\\,\\ln\\left(x - 1\\right)');
  });

  it('refuses what it cannot print exactly, so the maths service answers instead', () => {
    expect(tex('1/(x^2+1)^2')).toBeNull(); // a repeated irreducible quadratic
    expect(tex('1/(x^2-2)')).toBeNull(); // two irrational roots
    expect(tex('1/(x^3+x+1)')).toBeNull(); // no rational root
    expect(tex('sqrt(1+x^3)')).toBeNull(); // not a rational function at all
  });

  it('reaches the classroom through the maths verb, as a written line', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    const result = classroom.say('x/(1+x^3) এর যোগজ নির্ণয় করো');
    expect(result.parse.actions[0]).toMatchObject({ kind: 'MATH', op: 'integral', input: 'x/(1+x^3)' });
    expect(result.results[0]?.ok).toBe(true);
  });
});
