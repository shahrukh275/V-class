import { describe, expect, it } from 'vitest';
import { limit } from '../src/engine/math/limits';

const value = (src: string) => limit(src).resultLatex;

describe('a 0/0 limit is expanded around the point', () => {
  it('sin x / x', () => expect(value('sin(x)/x @ 0')).toBe('1'));
  it('tan x / x', () => expect(value('tan(x)/x @ 0')).toBe('1'));
  it('(1-cos)/x^2', () => expect(value('(1-cos(x))/x^2 @ 0')).toBe('1/2'));
  it('(e^x-1)/x', () => expect(value('(e^x-1)/x @ 0')).toBe('1'));
  it('ln(1+x)/x', () => expect(value('ln(1+x)/x @ 0')).toBe('1'));
  it('(sqrt(1+x)-1)/x', () => expect(value('(sqrt(1+x)-1)/x @ 0')).toBe('1/2'));
  it('expands around a point that is not zero', () => expect(value('ln(x)/(x-1) @ 1')).toBe('1'));
  it('handles a scaled argument', () => expect(value('(e^(2x)-1)/x @ 0')).toBe('2'));
  it('still cancels a polynomial factor first', () => expect(value('(x^2-4)/(x-2) @ 2')).toBe('4'));
  it('refuses sin x / x at 1', () => expect(() => limit('sin(x)/x @ 1')).toThrow());
  it('refuses 1/x at 0', () => expect(() => limit('1/x @ 0')).toThrow());
  it('refuses an irrational constant term', () => expect(() => limit('(sqrt(2+x)-1)/x @ 0')).toThrow());
});
