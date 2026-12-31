import { describe, expect, it } from 'vitest';
import { solveThree, splitThree } from '../src/engine/math/three';

describe('three linear equations in three unknowns', () => {
  it('solves an exact system and checks it', () => {
    const outcome = solveThree('x + y + z = 6', 'x - y + z = 2', '2x + y - z = 1');
    expect(outcome.resultLatex).toContain('x = 1');
    expect(outcome.resultLatex).toContain('y = 2');
    expect(outcome.resultLatex).toContain('z = 3');
    expect(outcome.steps.some((step) => step.note.includes('substituted'))).toBe(true);
  });

  it('refuses a singular system instead of inventing a point', () => {
    const outcome = solveThree('x + y + z = 1', '2x + 2y + 2z = 2', 'x - y + z = 0');
    expect(outcome.resultLatex).toContain('no unique solution');
  });

  it('splits three equations spoken in one breath', () => {
    expect(splitThree('x+y=1, x-y=3, 2x+y=4')).toEqual(['x+y=1', 'x-y=3', '2x+y=4']);
    expect(splitThree('x+y=1, x-y=3')).toBeNull();
  });
});
