import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';
import { integrate, latex, parse } from '../src/engine/math/symbolic';

const tex = (src: string) => latex(integrate(parse(src).expr, 'x'));
const refused = (src: string) => {
  try {
    integrate(parse(src).expr, 'x');
    return false;
  } catch {
    return true;
  }
};

describe('integration by parts, on the school table (ADR-145)', () => {
  it('turns x e^x into x e^x − e^x', () => {
    expect(tex('x*e^x')).toBe('x\\,e^{x} - e^{x}');
    // a rate of 2 divides twice: ∫x e^{2x} = x e^{2x}/2 − e^{2x}/4
    expect(tex('x*e^(2x)')).toBe('\\frac{x\\,e^{2\\,x}}{2} - \\frac{e^{2\\,x}}{4}');
  });

  it('recurses for x² e^x and x² sin x', () => {
    expect(tex('x^2*e^x')).toBe('x^{2}\\,e^{x} - 2\\,\\left(x\\,e^{x} - e^{x}\\right)');
    expect(tex('x^2*sin(x)')).toBe('-x^{2}\\,\\cos\\left(x\\right) + 2\\,\\left(x\\,\\sin\\left(x\\right) + \\cos\\left(x\\right)\\right)');
  });

  it('keeps the sign of the sine recursion right', () => {
    expect(tex('x*sin(x)')).toBe('-x\\,\\cos\\left(x\\right) + \\sin\\left(x\\right)');
    expect(tex('x*cos(2x)')).toBe('\\frac{x\\,\\sin\\left(2\\,x\\right)}{2} + \\frac{\\cos\\left(2\\,x\\right)}{4}');
  });

  it('answers x ln x and x² ln x, and reads ln(2x) as the same entry', () => {
    expect(tex('x*ln(x)')).toBe('\\frac{x^{2}\\,\\ln\\left(x\\right)}{2} - \\frac{x^{2}}{4}');
    expect(tex('x^2*ln(x)')).toBe('\\frac{x^{3}\\,\\ln\\left(x\\right)}{3} - \\frac{x^{3}}{9}');
    expect(tex('x*ln(2x)')).toBe('\\frac{x^{2}\\,\\ln\\left(2\\,x\\right)}{2} - \\frac{x^{2}}{4}');
  });

  it('answers the e^u sin u / e^u cos u pair by the double-angle trick', () => {
    expect(tex('e^x*sin(x)')).toBe('\\frac{e^{x}\\,\\left(\\sin\\left(x\\right) - \\cos\\left(x\\right)\\right)}{2}');
    expect(tex('e^x*cos(x)')).toBe('\\frac{e^{x}\\,\\left(\\sin\\left(x\\right) + \\cos\\left(x\\right)\\right)}{2}');
    expect(tex('sin(x)*cos(x)')).toBe('-\\frac{\\cos\\left(2\\,x\\right)}{4}');
  });

  it('refuses what parts cannot reach', () => {
    // a shifted log of the first power is answered by the substitution (ADR-152), so it is no longer refused here
    expect(refused('x*ln(2x+1)')).toBe(false);
    expect(refused('x^2*sin(x)*cos(x)')).toBe(true);
    expect(refused('1/(x^2+1)^2')).toBe(true);
    expect(refused('e^(x^2)')).toBe(true);
  });

  it('writes the answer as a board line, with the + C a teacher expects', () => {
    const result = runMath('integral', 'x*e^x');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.resultLatex).toBe(
      '\\int x\\,e^{x}\\,dx = x\\,e^{x} - e^{x} + C',
    );
  });
});
