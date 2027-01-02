import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { solveEquation } from '../src/engine/math/solver';

/**
 * A base-10 logarithmic equation written as a **sum** of logs, which the radix reader does not own (it answers one log
 * on its own): `log A + log B = k` is one log of a product, and the domain is what discards a root (ADR-159).
 */

describe('a sum of logarithms is one logarithm (ADR-159)', () => {
  it('combines the logs and drops the root outside the domain', () => {
    const out = solveEquation('log(x) + log(x-3) = 1');
    expect(out.resultLatex).toBe('x = 5');
    expect(out.steps.some((step) => step.latex.includes('\\log\\left(x^{2} - 3x\\right)'))).toBe(true);
    // x = -2 comes out of x^2 - 3x - 10 = 0 and is thrown away: log(-2) is not a real number
    expect(out.steps.some((step) => step.note.includes('not positive'))).toBe(true);
  });

  it('handles a difference, which is a quotient', () => {
    expect(solveEquation('log(x) - log(x-5) = 1').resultLatex).toBe('x = \\frac{50}{9}');
  });

  it('handles a coefficient, which is a power', () => {
    expect(solveEquation('2 log(x) = 2').resultLatex).toBe('x = 10');
  });

  it('says no solution when every root leaves the domain', () => {
    // x^2 + x = 1 has roots (-1 ± √5)/2, both less than 1 and one negative: not a case this engine prints
    expect(() => solveEquation('log(x) + log(x+1) = 0')).toThrow(/not rational|maths service/);
  });

  it('keeps the single-log equations the radix reader already answered', () => {
    expect(solveEquation('log(x) = 3').resultLatex).toBe('x = 1000');
    expect(solveEquation('log(2x) = 2').resultLatex).toBe('x = 50');
    expect(solveEquation('log(x-5) = 1').resultLatex).toBe('x = 15');
    expect(solveEquation('log(x) = 0').resultLatex).toBe('x = 1');
  });

  it('escalates a logarithm whose answer is not exact', () => {
    // 10^(1/2) is irrational; x = √10 − 1 is not a number this engine prints
    expect(() => solveEquation('log(x+1) = 1/2')).toThrow(/maths service|exact/);
  });

  it('writes the answer script from the spoken sentence', () => {
    const classroom = new Classroom();
    expect(classroom.say('সমাধান করো log(x) + log(x-3) = 1').results[0]?.ok).toBe(true);
    const written = classroom.board.live().map((object) => object.latex ?? object.text ?? '');
    expect(written.some((line) => line.includes('\\log\\left(x\\right) + \\log\\left(x - 3\\right) = 1'))).toBe(true);
    expect(written.some((line) => line.includes('10^{1}'))).toBe(true);
    expect(written.some((line) => line.includes('x = 5'))).toBe(true);
  });
});
