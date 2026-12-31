import { describe, expect, it } from 'vitest';
import { runMath } from '../src/engine/math';

describe('offline matrix and vector mathematics', () => {
  it('takes an exact determinant', () => {
    const result = runMath('det', '1,2;3,4');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.outcome.resultLatex).toContain('-2');
  });

  it('inverts a non-singular matrix with exact fractions', () => {
    const result = runMath('inverse', '1,2;3,4');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.outcome.resultLatex).toContain('A^{-1}');
      expect(result.outcome.resultLatex).toContain('\\frac{3}{2}');
    }
  });

  it('refuses a singular inverse', () => {
    const result = runMath('inverse', '1,2;2,4');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/singular/i);
  });

  it('finds the rank', () => {
    const result = runMath('rank', '1,2;2,4');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.outcome.resultLatex).toContain('= 1');
  });

  it('takes dot and cross products', () => {
    const dot = runMath('dot', '1,2,3;4,5,6');
    expect(dot.ok).toBe(true);
    if (dot.ok) expect(dot.outcome.resultLatex).toContain('32');
    const cross = runMath('cross', '1,2,3;4,5,6');
    expect(cross.ok).toBe(true);
    if (cross.ok) expect(cross.outcome.resultLatex).toContain('-3');
  });

  it('finds magnitude, unit vector and the angle between two vectors', () => {
    const magnitude = runMath('magnitude', '3,4');
    expect(magnitude.ok).toBe(true);
    if (magnitude.ok) expect(magnitude.outcome.resultLatex).toContain('5');
    const unit = runMath('unit', '3,4');
    expect(unit.ok).toBe(true);
    if (unit.ok) expect(unit.outcome.resultLatex).toContain('\\frac{3}{5}');
    const angle = runMath('angle', '1,0;0,1');
    expect(angle.ok).toBe(true);
    if (angle.ok) expect(angle.outcome.resultLatex).toContain('90');
  });
});
