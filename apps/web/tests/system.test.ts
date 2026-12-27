import { describe, expect, it } from 'vitest';
import { parseTwoVar, solvePair } from '../src/engine/math/system';
import { Frac } from '../src/engine/math/fraction';

const plain = (f: Frac) => (f.d === 1n ? `${f.n}` : `${f.n}/${f.d}`);

describe('two-variable equations', () => {
  it('reads coefficients, signs and missing terms', () => {
    const one = parseTwoVar('x + y = 5');
    expect([plain(one.a), plain(one.b), plain(one.c)]).toEqual(['1', '1', '5']);

    const two = parseTwoVar('2x - 3y = -6');
    expect([plain(two.a), plain(two.b), plain(two.c)]).toEqual(['2', '-3', '-6']);

    const three = parseTwoVar('y = 4');
    expect([plain(three.a), plain(three.b), plain(three.c)]).toEqual(['0', '1', '4']);
  });

  it('refuses a non-linear or single-unknown line', () => {
    expect(() => parseTwoVar('xy = 6')).toThrow();
    expect(() => parseTwoVar('x^2 + y = 6')).toThrow();
    expect(() => parseTwoVar('5 = 5')).toThrow();
  });
});

describe('solving a pair', () => {
  it('solves x + y = 5 and x - y = 1 to x = 3, y = 2', () => {
    const out = solvePair('x + y = 5', 'x - y = 1');
    expect(out.resultLatex).toContain('x = 3');
    expect(out.resultLatex).toContain('y = 2');
    expect(out.steps.length).toBeGreaterThan(3);
    expect(out.steps.some((s) => s.note.includes('substituted back'))).toBe(true);
  });

  it('keeps fractions exact instead of rounding', () => {
    const out = solvePair('2x + 3y = 7', '4x - y = 1');
    expect(out.resultLatex).toContain('\\frac{5}{7}');
    expect(out.resultLatex).toContain('\\frac{13}{7}');
  });

  it('says so when the lines are parallel and when they are the same line', () => {
    expect(solvePair('x + y = 2', '2x + 2y = 4').resultLatex).toContain('infinitely many');
    expect(solvePair('x + y = 2', 'x + y = 5').resultLatex).toContain('no solution');
  });
});
