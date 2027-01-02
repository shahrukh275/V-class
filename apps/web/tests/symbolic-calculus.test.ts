import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';
import { parseUtterance } from '../src/engine/intent';
import { Classroom } from '../src/engine/classroom';
import { differentiate, integrate, latex, parse } from '../src/engine/math/symbolic';

const d = (src: string): string => {
  const { expr, v } = parse(src);
  return latex(differentiate(expr, v));
};
const D = (src: string): string => {
  const { expr, v } = parse(src);
  return latex(integrate(expr, v));
};

describe('the offline engine differentiates beyond polynomials', () => {
  it('keeps the exact polynomial path', () => {
    const result = runMath('derivative', 'x^3 + 2x');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.resultLatex).toBe('\\frac{d}{dx}\\left(x^{3} + 2x\\right) = 3x^{2} + 2');
  });

  it('differentiates trigonometry, with the chain rule', () => {
    expect(d('sin(x)')).toBe('\\cos\\left(x\\right)');
    expect(d('cos(x)')).toBe('-\\sin\\left(x\\right)');
    expect(d('sin(2x)')).toBe('2\\,\\cos\\left(2\\,x\\right)');
    expect(d('tan(x)')).toBe('\\frac{1}{\\cos\\left(x\\right)^{2}}');
  });

  it('differentiates a product by the product rule', () => {
    expect(d('x^2*sin(x)')).toBe('2\\,x\\,\\sin\\left(x\\right) + x^{2}\\,\\cos\\left(x\\right)');
  });

  it('differentiates a quotient, a logarithm and an exponential', () => {
    expect(d('ln(x^2+1)')).toBe('\\frac{2\\,x}{x^{2} + 1}');
    expect(d('exp(3x)')).toBe('3\\,e^{3\\,x}');
    expect(d('e^(2x)')).toBe('2\\,e^{2\\,x}');
    expect(d('sqrt(x)')).toBe('\\frac{1}{2\\,x^{\\frac{1}{2}}}');
  });

  it('combines like terms so the answer reads like the book', () => {
    expect(d('2x + 3x')).toBe('5');
    expect(d('x*x')).toBe('2\\,x');
    expect(d('5')).toBe('0');
  });

  it('refuses what it cannot do exactly instead of guessing', () => {
    expect(() => d('log(x)')).toThrow(/maths service/);
    expect(() => d('foo(x)')).toThrow(/unknown name/);
  });
});

describe('the offline engine integrates beyond polynomials', () => {
  it('integrates trigonometry and exponentials exactly', () => {
    expect(D('cos(3x)')).toBe('\\frac{\\sin\\left(3\\,x\\right)}{3}');
    expect(D('sin(x)')).toBe('-\\cos\\left(x\\right)');
    expect(D('e^(2x)')).toBe('\\frac{e^{2\\,x}}{2}');
  });

  it('integrates a power, a reciprocal and a linear bracket', () => {
    expect(D('x^2')).toBe('\\frac{x^{3}}{3}');
    expect(D('1/x')).toBe('\\ln\\left(x\\right)');
    expect(D('(2x+1)^3')).toBe('\\frac{\\left(2\\,x + 1\\right)^{4}}{8}');
  });

  it('pulls a constant factor out and adds the terms', () => {
    expect(D('3x^2 + 2x')).toBe('x^{3} + x^{2}');
  });

  it('refuses an integral outside its table so the maths service can answer', () => {
    // `x*sin(x)` used to be the example here; integration by parts now answers it (ADR-145), so the example is
    // one the table genuinely does not own
    expect(() => D('x/(1+x^3)')).toThrow(/maths service/);
    const result = runMath('integral', 'x/(1+x^3)');
    expect(result.ok).toBe(false);
    expect(() => D('e^(x^2)')).toThrow(/maths service/);
  });

  it('writes the whole step on the board for an integral the engine owns', () => {
    const result = runMath('integral', 'cos(3x)');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.resultLatex).toBe('\\int \\cos\\left(3\\,x\\right)\\,dx = \\frac{\\sin\\left(3\\,x\\right)}{3} + C');
  });

  it('writes a derivative of a function the offline engine now owns', () => {
    const result = runMath('derivative', 'sin(2x)');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.resultLatex).toBe('\\frac{d}{dx}\\left(\\sin\\left(2\\,x\\right)\\right) = 2\\,\\cos\\left(2\\,x\\right)');
  });
});

describe('a spoken calculus question reaches the offline engine', () => {
  const spoken = (utterance: string) =>
    parseUtterance(utterance, {
      lang: 'en',
      writingState: 'WRITING',
      hasBoardContent: false,
      lastEquation: null,
      hasSelection: false,
    }).actions[0];

  it('reads "differentiate sin(2x)" as a derivative, not as a standard angle', () => {
    const action = spoken('differentiate sin(2x)');
    expect(action).toEqual({ kind: 'MATH', op: 'derivative', input: 'sin(2x)' });
    if (action.kind !== 'MATH') return;
    const result = runMath('derivative', action.input ?? '');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.resultLatex).toBe('\\frac{d}{dx}\\left(\\sin\\left(2\\,x\\right)\\right) = 2\\,\\cos\\left(2\\,x\\right)');
  });

  it('keeps the bracket a logarithm needs', () => {
    const action = spoken('d/dx ln(x^2+1)');
    expect(action).toEqual({ kind: 'MATH', op: 'derivative', input: 'ln(x^2+1)' });
    if (action.kind !== 'MATH') return;
    const result = runMath('derivative', action.input ?? '');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.resultLatex).toBe('\\frac{d}{dx}\\left(\\ln\\left(x^{2} + 1\\right)\\right) = \\frac{2\\,x}{x^{2} + 1}');
  });

  it('reads an integral and still keeps the polynomial path exact', () => {
    expect(spoken('integrate cos(3x)')).toEqual({ kind: 'MATH', op: 'integral', input: 'cos(3x)' });
    const polynomial = spoken('differentiate 3x^2+2x');
    expect(polynomial).toEqual({ kind: 'MATH', op: 'derivative', input: '3x^2+2x' });
    if (polynomial.kind !== 'MATH') return;
    const result = runMath('derivative', polynomial.input ?? '');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.resultLatex).toBe('\\frac{d}{dx}\\left(3x^{2} + 2x\\right) = 6x + 2');
  });

  it('leaves a physics formula to the science pack', () => {
    const action = spoken('calculate force m=5 a=2');
    expect(action.kind).toBe('SCIENCE');
  });
});

describe('a calculus question is written on the real board', () => {
  it('writes d/dx sin(2x) through Classroom.apply', () => {
    const classroom = new Classroom();
    classroom.apply({ kind: 'SET_LANG', lang: 'en' });
    classroom.apply({ kind: 'WRITE_MODE' });
    const { results } = classroom.say('differentiate sin(2x)');
    expect(results[0].ok).toBe(true);
    const lines = classroom.board.live().map((object) => object.latex ?? object.text);
    expect(lines.join('\n')).toContain('2\\,\\cos\\left(2\\,x\\right)');
  });

  it('writes an integral the offline engine owns, with the constant of integration', () => {
    const classroom = new Classroom();
    classroom.apply({ kind: 'SET_LANG', lang: 'en' });
    classroom.apply({ kind: 'WRITE_MODE' });
    const { results } = classroom.say('integrate cos(3x)');
    expect(results[0].ok).toBe(true);
    const lines = classroom.board.live().map((object) => object.latex ?? object.text);
    expect(lines.join('\n')).toContain('+ C');
  });
});

describe('the integral table owns tan and cot', () => {
  it('integrates tan u as −ln(cos u), scaled by the inner slope', () => {
    expect(D('tan(x)')).toContain('\\ln');
    expect(D('tan(x)')).toContain('-');
    // the inner slope becomes the divisor of the logarithm
    expect(D('tan(2x)')).toContain('\\frac');
    expect(D('tan(2x)')).toContain('2\\,x');
  });

  it('integrates cot u as ln(sin u)', () => {
    expect(D('cot(x)')).toBe('\\ln\\left(\\sin\\left(x\\right)\\right)');
  });

  it('still refuses what is outside the table', () => {
    const { expr, v } = parse('sqrt(1+x^3)');
    expect(() => integrate(expr, v)).toThrow();
  });
});

describe('the integral table owns the squared and inverse-function forms', () => {
  it('integrates sin²u and cos²u by the double angle', () => {
    expect(D('sin(x)^2')).toBe('\\frac{x}{2} - \\frac{\\sin\\left(2\\,x\\right)}{4}');
    expect(D('cos(x)^2')).toBe('\\frac{x}{2} + \\frac{\\sin\\left(2\\,x\\right)}{4}');
    // a scaled argument divides by the slope: ∫cos²2x dx = x/2 + sin4x/8
    expect(D('cos(2x)^2')).toBe('\\frac{x}{2} + \\frac{\\sin\\left(4\\,x\\right)}{8}');
  });

  it('integrates sec²u and csc²u to tan and −cot', () => {
    expect(D('sec(x)^2')).toBe('\\tan\\left(x\\right)');
    expect(D('csc(x)^2')).toBe('-\\cot\\left(x\\right)');
  });

  it('integrates 1/(1+u²) to arctan and 1/√(1−u²) to arcsin', () => {
    expect(D('1/(1+x^2)')).toBe('\\arctan\\left(x\\right)');
    expect(D('1/sqrt(1-x^2)')).toBe('\\arcsin\\left(x\\right)');
    expect(D('1/(1+4x^2)')).toContain('\\arctan');
  });

  it('integrates 1/(1−u²) as a logarithm and still refuses a squared function outside the table', () => {
    const first = parse('1/(1-x^2)');
    expect(latex(integrate(first.expr, first.v))).toContain('\\ln');
    const second = parse('tan(x)^2');
    expect(() => integrate(second.expr, second.v)).toThrow();
  });
});
