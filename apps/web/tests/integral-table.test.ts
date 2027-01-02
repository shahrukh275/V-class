import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';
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

  it('prints an irrational coefficient as a surd, never as a decimal (ADR-147)', () => {
    // ∫dx/(x²+2) = arctan(x/√2)/√2: the root is irrational, but the surd is exact, so partial fractions now answer it
    // (1/√2) arctan(x/√2), rationalised the way a board writes it, and with √8 reduced to 2√2 on the way
    expect(tex('1/(2+x^2)')).toBe('\\frac{\\sqrt{2}\\,\\arctan\\left(\\frac{x\\,\\sqrt{2}}{2}\\right)}{2}');
    expect(tex('1/(x^2+2)')).toBe('\\frac{\\sqrt{2}\\,\\arctan\\left(\\frac{x\\,\\sqrt{2}}{2}\\right)}{2}');
  });
});

describe('the integral table at the HSC edge (ADR-143)', () => {
  const board = (src: string) => {
    const result = runMath('integral', src);
    if (!result.ok) throw new Error(`refused: ${src}`);
    return result.outcome.resultLatex;
  };

  it('sec and csc integrate to a logarithm, at any linear rate', () => {
    expect(board('sec(x)')).toBe(
      '\\int \\sec\\left(x\\right)\\,dx = \\ln\\left(\\sec\\left(x\\right) + \\tan\\left(x\\right)\\right) + C',
    );
    expect(board('csc(x)')).toBe(
      '\\int \\csc\\left(x\\right)\\,dx = \\ln\\left(\\csc\\left(x\\right) - \\cot\\left(x\\right)\\right) + C',
    );
    // ∫ sec(2x) dx = (1/2) ln(sec 2x + tan 2x): the rate divides the answer
    expect(board('sec(2x)')).toContain('\\frac{\\ln\\left(\\sec\\left(2\\,x\\right) + \\tan\\left(2\\,x\\right)\\right)}{2}');
  });

  it('the semicircle integral keeps its radius and absorbs its coefficient', () => {
    expect(tex('sqrt(9-x^2)')).toBe(
      '\\frac{x\\,\\sqrt{-x^{2} + 9}}{2} + \\frac{9\\,\\arcsin\\left(\\frac{x}{3}\\right)}{2}',
    );
    // 9 − 4x² is a² − (2x)², so the arcsin takes 2x/3 and the radicand keeps its 4
    expect(tex('sqrt(9-4x^2)')).toBe(
      '\\frac{x\\,\\sqrt{-4\\,x^{2} + 9} + \\frac{9\\,\\arcsin\\left(\\frac{2\\,x}{3}\\right)}{2}}{2}',
    );
  });

  it('a² − u² and u² − a² differ by the sign of the log, and both are right', () => {
    // the orientation this branch used to get backwards: ∫1/(9−x²) = (1/6) ln((x+3)/(3−x))
    expect(tex('1/(9-x^2)')).toBe('\\frac{\\ln\\left(\\frac{x + 3}{-x + 3}\\right)}{6}');
    expect(tex('1/(x^2-9)')).toBe('\\frac{\\ln\\left(\\frac{x - 3}{x + 3}\\right)}{6}');
    // the coefficient belongs inside u: (1/12) ln((2x+3)/(3−2x)), not (1/6) ln((x+3)/(3−x))
    expect(tex('1/(9-4x^2)')).toBe('\\frac{\\ln\\left(\\frac{2\\,x + 3}{-2\\,x + 3}\\right)}{12}');
  });

  it('refuses the shapes it does not own, so the maths service answers them', () => {
    // √(u²+a²) and √(u²−a²) are answered since ADR-156; a radicand with no square form still is not
    expect(() => integrate(parse('sqrt(x^3+1)').expr, 'x')).toThrow();
    expect(() => integrate(parse('e^(x^2)').expr, 'x')).toThrow();
    // a repeated irreducible quadratic is outside partial fractions (ADR-147)
    expect(() => integrate(parse('1/(x^2+1)^2').expr, 'x')).toThrow();
  });
});
