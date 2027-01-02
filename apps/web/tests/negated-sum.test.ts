import { describe, expect, it } from 'vitest';
import { Frac } from '../src/engine/math/fraction';
import { add, integrate, latex, mul, num, parse, variable } from '../src/engine/math/symbolic';

describe('a negated sum keeps its brackets (ADR-150)', () => {
  it('prints −(x + 1), not −x + 1', () => {
    const x = variable('x');
    const sum = add(x, num(new Frac(1)));
    expect(latex(mul(num(new Frac(-1)), sum))).toBe('-\\left(x + 1\\right)');
    // a numeric coefficient separates itself, so a second pair of brackets would only be noise
    expect(latex(mul(num(new Frac(-2)), sum))).toBe('-2\\,\\left(x + 1\\right)');
  });

  it('integrates ln(ax + b) with the right sign, which it used to get wrong', () => {
    // ∫ln(u) du = u ln u − u: the old printer dropped the brackets and wrote "− 2x + 1" for "− (2x + 1)"
    expect(latex(integrate(parse('ln(2x+1)').expr, 'x'))).toBe(
      '\\frac{\\left(2\\,x + 1\\right)\\,\\ln\\left(2\\,x + 1\\right) - \\left(2\\,x + 1\\right)}{2}',
    );
    expect(latex(integrate(parse('ln(x+1)').expr, 'x'))).toBe(
      '\\left(x + 1\\right)\\,\\ln\\left(x + 1\\right) - \\left(x + 1\\right)',
    );
    expect(latex(integrate(parse('ln(3x-2)').expr, 'x'))).toBe(
      '\\frac{\\left(3\\,x - 2\\right)\\,\\ln\\left(3\\,x - 2\\right) - \\left(3\\,x - 2\\right)}{3}',
    );
  });

  it('keeps a negated integral wrapped, so the whole answer is negated', () => {
    expect(latex(integrate(parse('-ln(x+1)').expr, 'x'))).toBe(
      '-\\left(\\left(x + 1\\right)\\,\\ln\\left(x + 1\\right) - \\left(x + 1\\right)\\right)',
    );
  });

  it('reaches the board as the same line, through the spoken verb', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    const said = classroom.say('ln(2x+1) এর যোগজ নির্ণয় করো');
    expect(said.results[0]?.ok).toBe(true);
    const written = classroom.board
      .live()
      .find((object) => (object.latex ?? '').includes('\\ln') && (object.latex ?? '').includes('- \\left('));
    expect(written?.latex).toContain('- \\left(2\\,x + 1\\right)');
  });
});
