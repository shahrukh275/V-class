import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { differentiate, integrate, latex, parse } from '../src/engine/math/symbolic';

const d = (source: string) => latex(differentiate(parse(source).expr, 'x'));
const i = (source: string) => latex(integrate(parse(source).expr, 'x'));

describe('a fractional power is exact and reduced (ADR-149)', () => {
  it('differentiates x^{p/q} with the exponent folded, never printing 1/2 − 1', () => {
    expect(d('x^(1/2)')).toBe('\\frac{1}{2\\,\\sqrt{x}}');
    expect(d('x^(2/3)')).toBe('\\frac{2}{3\\,x^{\\frac{1}{3}}}');
    expect(d('x^(3/2)')).toBe('\\frac{3\\,\\sqrt{x}}{2}');
    expect(d('1/x^(1/2)')).toBe('-\\frac{1}{2\\,x^{\\frac{3}{2}}}');
  });

  it('differentiates a fractional power of a linear form with a reduced coefficient', () => {
    // 3 · 2/3 = 2: the chain rule's 3 folds into the exponent instead of printing 6/3
    expect(d('(3x+2)^(2/3)')).toBe('\\frac{2}{\\left(3\\,x + 2\\right)^{\\frac{1}{3}}}');
    expect(d('(2x+1)^(1/2)')).toBe('\\frac{1}{\\sqrt{2\\,x + 1}}');
  });

  it('integrates a fractional power, which it used to refuse', () => {
    expect(i('x^(1/2)')).toBe('\\frac{2\\,x^{\\frac{3}{2}}}{3}');
    expect(i('x^(2/3)')).toBe('\\frac{3\\,x^{\\frac{5}{3}}}{5}');
    expect(i('x^(3/2)')).toBe('\\frac{2\\,x^{\\frac{5}{2}}}{5}');
    expect(i('1/x^(1/2)')).toBe('2\\,\\sqrt{x}');
  });

  it('integrates a fractional power of a linear form, dividing by the inner slope', () => {
    expect(i('(2x+1)^(1/2)')).toBe('\\frac{\\left(2\\,x + 1\\right)^{\\frac{3}{2}}}{3}');
    expect(i('(3x+2)^(2/3)')).toBe('\\frac{\\left(3\\,x + 2\\right)^{\\frac{5}{3}}}{5}');
  });

  it('leaves the shapes it already owned alone', () => {
    expect(i('x^(-1)')).toBe('\\ln\\left(x\\right)');
    expect(i('x^(-2)')).toBe('-\\frac{1}{x}');
    expect(i('x^2')).toBe('\\frac{x^{3}}{3}');
    expect(d('x^2')).toBe('2\\,x');
    expect(i('sqrt(x)')).toBe('\\frac{2\\,x^{\\frac{3}{2}}}{3}');
  });

  it('reaches the board through the spoken verb', () => {
    const classroom = new Classroom();
    const said = classroom.say('x^(1/2) এর যোগজ নির্ণয় করো');
    expect(said.parse.actions[0]).toMatchObject({ kind: 'MATH', op: 'integral', input: 'x^(1/2)' });
    expect(said.results[0]?.ok).toBe(true);
    expect(classroom.board.live().some((object) => (object.latex ?? '').includes('x^{\\frac{3}{2}}'))).toBe(true);
  });
});
