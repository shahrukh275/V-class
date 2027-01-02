import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { Frac } from '../src/engine/math/fraction';
import { integrate, latex, parse, type Expr } from '../src/engine/math/symbolic';
import { limit } from '../src/engine/math/limits';
import { simplifyExpression } from '../src/engine/math/solver';
import { solvePhysics } from '../src/engine/science';
import { spokenMath } from '../src/engine/spoken';

/**
 * The board writes a function without brackets — `sin x`, `ln x`, `sin²x`, `x ln x` — and the engine used to read the
 * letters as one name (`xlnx`) and refuse the line, so `∫x ln x dx` and `lim (sin x − x)/x³` needed SymPy for no
 * reason. A function name inside a run of letters is now its own token and its argument is the product after it
 * (ADR-157). Every answer here is checked numerically, not by its shape.
 */

function value(expr: Expr, x: number): number {
  switch (expr.k) {
    case 'num':
      return expr.v.toNumber();
    case 'const':
      return expr.name === 'e' ? Math.E : Math.PI;
    case 'var':
      return x;
    case 'add':
      return expr.terms.reduce((sum, term) => sum + value(term, x), 0);
    case 'mul':
      return expr.factors.reduce((product, factor) => product * value(factor, x), 1);
    case 'pow':
      return value(expr.base, x) ** value(expr.exp, x);
    case 'fn':
      switch (expr.name) {
        case 'sin':
          return Math.sin(value(expr.arg, x));
        case 'cos':
          return Math.cos(value(expr.arg, x));
        case 'tan':
          return Math.tan(value(expr.arg, x));
        case 'ln':
          return Math.log(value(expr.arg, x));
        case 'sqrt':
          return Math.sqrt(value(expr.arg, x));
        default:
          throw new Error(`no numeric ${expr.name}`);
      }
  }
}

const slope = (expr: Expr, x: number): number => {
  const h = 1e-6;
  return (value(expr, x + h) - value(expr, x - h)) / (2 * h);
};

describe('a function written without brackets is a function (ADR-157)', () => {
  it('reads the loose forms as calls', () => {
    expect(latex(parse('sin x').expr)).toBe('\\sin\\left(x\\right)');
    expect(latex(parse('x ln x').expr)).toBe('x\\,\\ln\\left(x\\right)');
    expect(latex(parse('sin^2 x').expr)).toBe('\\sin\\left(x\\right)^{2}');
    expect(latex(parse('ln x / x').expr)).toBe('\\frac{\\ln\\left(x\\right)}{x}');
    expect(latex(parse('tan 2x').expr)).toBe('\\tan\\left(2\\,x\\right)');
    // a product of two calls is not one call with a product inside it
    expect(latex(parse('sin x cos x').expr)).toBe('\\sin\\left(x\\right)\\,\\cos\\left(x\\right)');
    // a power binds to the argument, not to the call
    expect(latex(parse('sin x^2').expr)).toBe('\\sin\\left(x^{2}\\right)');
  });

  it('still refuses a word that is not a function name', () => {
    expect(() => parse('foo(x)')).toThrow(/unknown name/);
    expect(() => parse('xy')).toThrow(/unknown name/);
  });

  it('integrates the loose forms by parts, checked by differentiating back', () => {
    const cases = ['x ln x', '3x ln x', 'x^2 ln x', 'ln x / x', '1/(x ln x)'];
    for (const src of cases) {
      const { expr, v } = parse(src);
      const answer = integrate(expr, v);
      for (const at of [1.3, 2.4, 3.7]) {
        const got = slope(answer, at);
        const want = value(expr, at);
        expect([src, Math.abs(got - want) < 1e-3 * Math.max(1, Math.abs(want))]).toEqual([src, true]);
      }
    }
    expect(latex(integrate(parse('x ln x').expr, 'x'))).toBe('\\frac{x^{2}\\,\\ln\\left(x\\right)}{2} - \\frac{x^{2}}{4}');
  });

  it('simplifies a spoken identity written without brackets', () => {
    expect(simplifyExpression('sin^2 x + cos^2 x').resultLatex).toBe('1');
    expect(simplifyExpression('1 - cos^2 x').resultLatex).toBe('\\sin\\left(x\\right)^{2}');
    // the pair rule needs equal coefficients: a difference of squares is not 1
    expect(() => simplifyExpression('sin^2 x - cos^2 x')).toThrow();
  });

  it('answers a 0/0 limit from the series of a loose function', () => {
    expect(limit('(sin x - x)/x^3 @ 0').resultLatex).toBe('-1/6');
    expect(limit('(x - sin x)/x^3 @ 0').resultLatex).toBe('1/6');
    expect(limit('(tan x - x)/x^3 @ 0').resultLatex).toBe('1/3');
  });

  it('writes all of it from the spoken sentence', () => {
    const cases: [string, string][] = [
      ['integrate x ln x', '\\frac{x^{2}\\,\\ln\\left(x\\right)}{2} - \\frac{x^{2}}{4}'],
      ['সমাকলন করো 1/(x ln x)', '\\ln\\left(\\ln\\left(x\\right)\\right)'],
      ['differentiate ln(3x+1) with respect to x', '\\frac{3}{3\\,x + 1}'],
      ['simplify sin^2 x + cos^2 x', '1'],
      ['limit of (sin x - x)/x^3 as x tends to 0', '-1/6'],
    ];
    for (const [said, want] of cases) {
      const classroom = new Classroom();
      expect(classroom.say(said).results[0]?.ok).toBe(true);
      const lines = classroom.board.live().map((object) => object.latex ?? object.text ?? '');
      expect([said, lines.some((line) => line.includes(want))]).toEqual([said, true]);
    }
  });

  it('drops the words of a calculus sentence instead of multiplying their letters', () => {
    const classroom = new Classroom();
    classroom.say('differentiate ln(3x+1) with respect to x');
    const lines = classroom.board.live().map((object) => object.latex ?? '');
    expect(lines.some((line) => line.includes('respect'))).toBe(false);
  });
});

describe('a square asked for by name answers in its own unit (ADR-157)', () => {
  it('reads a name and a number as a value', () => {
    const answer = solvePhysics('বর্গের ক্ষেত্রফল বাহু ৫');
    expect(answer.ok).toBe(true);
    expect(answer.ok && answer.outcome.resultLatex).toBe('A = 25\\;\\text{m^2}');
    const english = solvePhysics('area of a square with side 5');
    expect(english.ok && english.outcome.resultLatex).toBe('A = 25\\;\\text{m^2}');
    const rectangle = solvePhysics('আয়তক্ষেত্রের ক্ষেত্রফল দৈর্ঘ্য ৪ প্রস্থ ৫');
    expect(rectangle.ok && rectangle.outcome.resultLatex).toBe('A = 20\\;\\text{m^2}');
    const circle = solvePhysics('area of a circle radius 3');
    expect(circle.ok && circle.outcome.resultLatex).toContain('28.2743');
  });

  it('asks for the side when the sentence gives none', () => {
    const answer = solvePhysics('বর্গের ক্ষেত্রফল নির্ণয় করো');
    expect(answer.ok).toBe(false);
    expect(!answer.ok && answer.question).toContain('a (side)');
  });

  it('does not turn the word "square" in a sentence into a power', () => {
    expect(spokenMath('area of a square with side 5').converted).toBe(false);
    expect(spokenMath('a square plus b square').text).toBe('a^2+b^2');
    const classroom = new Classroom();
    classroom.say('area of a square with side 5');
    const latexLines = classroom.board.live().map((object) => object.latex ?? '');
    expect(latexLines.some((line) => line.includes('areaofa'))).toBe(false);
  });
});

describe('the two arithmetic helpers agree with the engine', () => {
  it('keeps a fractional power exact', () => {
    expect(new Frac(1n, 2n).add(new Frac(-1n)).toLatex()).toBe('-\\frac{1}{2}');
  });
});
