import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';
import { simplifyTrig, trigRewrite } from '../src/engine/math/trig';
import { parse } from '../src/engine/math/symbolic';

const answer = (src: string) => simplifyTrig(src).resultLatex;
const refused = (src: string) => {
  try {
    simplifyTrig(src);
    return false;
  } catch {
    return true;
  }
};

describe('the school trigonometric identities (ADR-142)', () => {
  it('sin²x + cos²x is 1, with any shared coefficient', () => {
    expect(answer('sin(x)^2 + cos(x)^2')).toBe('1');
    expect(answer('cos(x)^2 + sin(x)^2')).toBe('1');
    expect(answer('2*sin(x)^2 + 2*cos(x)^2')).toBe('2');
    expect(answer('sin(x)^2 + cos(x)^2 + tan(x)')).toBe('\\tan\\left(x\\right) + 1');
  });

  it('a product or a quotient collapses to one function', () => {
    expect(answer('sin(x)/cos(x)')).toBe('\\tan\\left(x\\right)');
    expect(answer('tan(x)*cos(x)')).toBe('\\sin\\left(x\\right)');
  });

  it('one minus a square is the other square, and only when the constant matches', () => {
    expect(answer('1 - cos(x)^2')).toBe('\\sin\\left(x\\right)^{2}');
    expect(answer('1 - sin(x)^2')).toBe('\\cos\\left(x\\right)^{2}');
    // 5 − cos²x = 4 + sin²x is a longer line, not a simplification
    expect(refused('5 - cos(x)^2')).toBe(true);
  });

  it('a nested sum is rewritten inside its factor', () => {
    expect(answer('2*(sin(x)^2 + cos(x)^2)')).toBe('2');
  });

  it('refuses what is not one of its identities, so the maths service is asked', () => {
    expect(refused('sin(x)^2 - cos(x)^2')).toBe(true);
    expect(refused('sin(x)^2 + cos(y)^2')).toBe(true);
    expect(refused('sin(x)*cos(x)')).toBe(true);
    expect(refused('tan(x)*sin(x)')).toBe(true);
    expect(refused('sin(x) + cos(x)')).toBe(true);
  });

  it('reads a Bengali-style line too', () => {
    expect(answer('২sin(x)^2 + ২cos(x)^2')).toBe('2');
  });

  it('leaves a line the identities do not shorten alone', () => {
    const { expr } = parse('sin(x)^2');
    expect(trigRewrite(expr)).toEqual(expr);
    expect(refused('sin(x)^2')).toBe(true);
  });

  it('the simplify verb answers it on the board and still collects a polynomial', () => {
    const trig = runMath('simplify', 'sin(x)^2 + cos(x)^2');
    expect(trig.ok).toBe(true);
    if (trig.ok) expect(trig.outcome.resultLatex).toBe('1');

    const poly = runMath('simplify', '2x + 3x');
    expect(poly.ok).toBe(true);
    if (poly.ok) expect(poly.outcome.resultLatex).toBe('5x');
  });

  it('a trig line with no identity fails the call rather than writing the same line', () => {
    const result = runMath('simplify', 'sin(x) + cos(x)');
    expect(result.ok).toBe(false);
  });
});
