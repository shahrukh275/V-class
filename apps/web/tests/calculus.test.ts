import { describe, expect, it } from 'vitest';
import { derivativePolynomial, integralPolynomial } from '../src/engine/math/calculus';
import { parseExpression } from '../src/engine/math';
import { Frac } from '../src/engine/math/fraction';
import { polyToLatex } from '../src/engine/math/poly';
import { parseUtterance, type ParseContext } from '../src/engine/intent';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string) => parseUtterance(text, ctx()).actions[0];

describe('offline polynomial calculus', () => {
  it('differentiates a polynomial exactly', () => {
    expect(polyToLatex(derivativePolynomial(parseExpression('3x^3 - 2x + 7')))).toBe('9x^{2} - 2');
  });

  it('integrates a polynomial exactly, with the constant of integration in the outcome', () => {
    expect(polyToLatex(integralPolynomial(parseExpression('6x^2 + 4x')))).toBe('2x^{3} + 2x^{2}');
  });

  it('turns a spoken derivative into a local maths action', () => {
    expect(first('differentiate x^3 + 2x')).toEqual({ kind: 'MATH', op: 'derivative', input: 'x^3 + 2x' });
  });

  it('turns a spoken integral into a local maths action', () => {
    expect(first('integrate 6x^2 + 4x')).toEqual({ kind: 'MATH', op: 'integral', input: '6x^2 + 4x' });
  });

  it('accepts a bare variable for differentiation', () => {
    expect(first('differentiate x')).toEqual({ kind: 'MATH', op: 'derivative', input: 'x' });
  });

  it('keeps the constant term derivative at zero', () => {
    expect(derivativePolynomial([new Frac(7)]).map((f) => f.toLatex())).toEqual(['0']);
  });
});
