import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { integrate, latex, parse } from '../src/engine/math/symbolic';

const i = (source: string) => latex(integrate(parse(source).expr, 'x'));

describe('x·ln(ax+b) is integrated by the shifted substitution (ADR-152)', () => {
  it('answers the first power of x with a shifted log', () => {
    expect(i('x*ln(2x+1)')).toBe(
      '\\frac{\\left(2\\,x + 1\\right)^{2}\\,\\ln\\left(2\\,x + 1\\right)}{8} - ' +
        '\\frac{\\left(2\\,x + 1\\right)^{2}}{16} - \\frac{\\left(2\\,x + 1\\right)\\,\\ln\\left(2\\,x + 1\\right)}{4} + ' +
        '\\frac{2\\,x + 1}{4}',
    );
    expect(i('x*ln(x+1)')).toBe(
      '\\frac{\\left(x + 1\\right)^{2}\\,\\ln\\left(x + 1\\right)}{2} - \\frac{\\left(x + 1\\right)^{2}}{4} - ' +
        '\\left(x + 1\\right)\\,\\ln\\left(x + 1\\right) + x + 1',
    );
  });

  it('keeps the unshifted table entry, which was already right', () => {
    expect(i('x*ln(x)')).toBe('\\frac{x^{2}\\,\\ln\\left(x\\right)}{2} - \\frac{x^{2}}{4}');
    expect(i('x*ln(2x)')).toBe('\\frac{x^{2}\\,\\ln\\left(2\\,x\\right)}{2} - \\frac{x^{2}}{4}');
  });

  it('still refuses what it cannot write as a school answer', () => {
    // a higher power of x turns into a long sum, and √x·e^x has no elementary antiderivative at all
    expect(() => integrate(parse('x^2*ln(2x+1)').expr, 'x')).toThrow(/maths service/u);
    expect(() => integrate(parse('x^(1/2)*exp(x)').expr, 'x')).toThrow(/maths service/u);
  });

  it('reaches the board through the spoken verb', () => {
    const classroom = new Classroom();
    const said = classroom.say('x ln(2x+1) এর যোগজ নির্ণয় করো');
    expect(said.results[0]?.ok).toBe(true);
    const lines = classroom.board.live().map((object) => object.latex ?? object.text ?? '');
    expect(lines.some((line) => line.includes('\\ln\\left(2\\,x + 1\\right)'))).toBe(true);
  });
});
