import { describe, expect, it } from 'vitest';
import { integrate, latex, parse } from '../src/engine/math/symbolic';

const tex = (src: string, v = 'x') => latex(integrate(parse(src).expr, v));

describe('the integral table reaches past the plain school forms', () => {
  it('scales the inverse-function integrals by the constant', () => {
    expect(tex('1/(4+x^2)')).toBe('\\frac{\\arctan\\left(\\frac{x}{2}\\right)}{2}');
    expect(tex('1/(1+x^2)')).toBe('\\arctan\\left(x\\right)');
    expect(tex('1/sqrt(9-x^2)')).toBe('\\arcsin\\left(\\frac{x}{3}\\right)');
    expect(tex('1/sqrt(1-x^2)')).toBe('\\arcsin\\left(x\\right)');
  });

  it('writes the difference of squares as a logarithm', () => {
    expect(tex('1/(x^2-4)')).toBe('\\frac{\\ln\\left(\\frac{x - 2}{x + 2}\\right)}{4}');
  });

  it('reads sec and csc products', () => {
    expect(tex('sec(x)*tan(x)')).toBe('\\sec\\left(x\\right)');
    expect(tex('csc(x)*cot(x)')).toBe('-\\csc\\left(x\\right)');
  });

  it('absorbs a square coefficient into u', () => {
    expect(tex('1/(9+4x^2)')).toBe('\\frac{\\arctan\\left(\\frac{2\\,x}{3}\\right)}{6}');
  });

  it('refuses a constant that has no exact root, instead of approximating it', () => {
    expect(() => integrate(parse('1/(2+x^2)').expr, 'x')).toThrow();
    expect(() => integrate(parse('1/(x^2+2)').expr, 'x')).toThrow();
  });
});
