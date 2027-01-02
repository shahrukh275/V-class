import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';
import { solveEquation } from '../src/engine/math/solver';

const answer = (src: string) => solveEquation(src).resultLatex;

describe('a radix equation is solved by matching the base', () => {
  it('reads a power of the same base', () => {
    expect(answer('2^x = 8')).toBe('x = 3');
    expect(answer('3^(x+1) = 27')).toBe('x = 2');
    expect(answer('5^(2x) = 1/25')).toBe('x = -1');
    expect(answer('8 = 2^x')).toBe('x = 3');
  });

  it('reads a unit fraction exponent', () => {
    expect(answer('sqrt(x) = 5')).toBe('x = 25');
    expect(answer('x^(1/2) = 4')).toBe('x = 16');
  });

  it('refuses what has no exact answer', () => {
    expect(() => solveEquation('2^x = 3')).toThrow();
    expect(() => solveEquation('x^(3/2) = 8')).toThrow();
  });

  it('turns a logarithm equation back into a power', () => {
    expect(answer('log2(x) = 3')).toBe('x = 8');
    expect(answer('log_3(x+1) = 2')).toBe('x = 8');
    expect(answer('log(x) = 2')).toBe('x = 100');
    expect(answer('log_2(2x) = -1')).toBe('x = 1/4');
    expect(answer('ln(x) = 0')).toBe('x = 1');
  });

  it('refuses a logarithm without an exact answer', () => {
    expect(() => solveEquation('log2(x) = 1/2')).toThrow();
    expect(() => solveEquation('ln(x) = 2')).toThrow();
  });

  it('is reachable through the maths panel op', () => {
    const result = runMath('solve', '2^x = 8');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.outcome.resultLatex).toBe('x = 3');
  });

  it('leaves a polynomial equation to the polynomial solver', () => {
    expect(answer('x^2 = 9')).toBe('x = 3 \\;\\text{or}\\; x = -3');
  });
});
