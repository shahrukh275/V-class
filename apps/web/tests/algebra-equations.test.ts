import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { solveEquation } from '../src/engine/math/solver';
import { parseUtterance } from '../src/engine/intent';

/**
 * Three Class 9 equations the polynomial path cannot read (ADR-158): a fraction, a root and the biquadratic. Each one
 * used to answer `this engine cannot …` — and `1/(x-2) = 3` answered **x = 1/5**, a wrong number, because the intent
 * extractor had dropped the brackets and the line it solved was `1/x - 2 = 3`.
 */

const lines = (said: string): string[] => {
  const classroom = new Classroom();
  classroom.say(said);
  return classroom.board.live().map((object) => object.latex ?? object.text ?? '');
};

describe('a rational equation is cross-multiplied (ADR-158)', () => {
  it('solves a fraction on one side', () => {
    expect(solveEquation('1/(x-2) = 3').resultLatex).toBe('x = \\frac{7}{3}');
    expect(solveEquation('(x+2)/(x-1) = 3').resultLatex).toBe('x = \\frac{5}{2}');
    expect(solveEquation('(x-1)/(x+1) = 2').resultLatex).toBe('x = -3');
  });

  it('keeps the brackets the teacher wrote', () => {
    // the extractor used to flatten `1/(x-2) = 3` into `1/ x-2 = 3`, which answered 1/5
    const ctx = { lang: 'bn' as const, hasBoardContent: false, lastEquation: null, hasSelection: false, writingState: 'IDLE' as const };
    const intent = parseUtterance('সমাধান করো 1/(x-2) = 3', ctx);
    expect(intent.actions[0]).toMatchObject({ kind: 'MATH', op: 'solve', input: '1/(x-2) = 3' });
    expect(lines('সমাধান করো 1/(x-2) = 3').some((line) => line.includes('\\frac{7}{3}'))).toBe(true);
  });

  it('drops a root that makes the denominator zero', () => {
    // x = 2 is excluded: 2 - 2 = 0
    const out = solveEquation('(x^2-4)/(x-2) = 0');
    expect(out.resultLatex).toBe('x = -2');
    expect(out.steps.some((step) => step.note.includes('denominator is zero'))).toBe(true);
  });
});

describe('a radical equation is squared and checked (ADR-158)', () => {
  it('answers the root that fits and rejects the one squaring invented', () => {
    const out = solveEquation('sqrt(x+3) = x-3');
    expect(out.resultLatex).toBe('x = 6');
    expect(out.steps.some((step) => step.note.includes('extraneous'))).toBe(true);
    expect(solveEquation('sqrt(2x+3) = x').resultLatex).toBe('x = 3');
  });

  it('says there is no solution when every root is extraneous', () => {
    expect(solveEquation('sqrt(x+1) = -1').resultLatex).toBe('\\text{no solution}');
  });

  it('asks the maths service for a radical shape it does not own', () => {
    expect(() => solveEquation('sqrt(x)+1 = 0')).toThrow(/maths service/);
    expect(() => solveEquation('sqrt(x+1) + sqrt(x-1) = 2')).toThrow(/maths service/);
  });
});

describe('a biquadratic is a quadratic in x² (ADR-158)', () => {
  it('answers four roots', () => {
    expect(solveEquation('x^4-5x^2+4=0').resultLatex).toBe('x = -2 \\;\\text{or}\\; x = -1 \\;\\text{or}\\; x = 1 \\;\\text{or}\\; x = 2');
    expect(solveEquation('x^4-9x^2=0').resultLatex).toBe('x = -3 \\;\\text{or}\\; x = 0 \\;\\text{or}\\; x = 3');
  });

  it('says no real root when the only u is negative', () => {
    expect(solveEquation('x^4+2x^2+1=0').resultLatex).toBe('\\text{no real solution}');
  });

  it('does not swallow a quartic with an odd power', () => {
    expect(() => solveEquation('x^4-x+1=0')).toThrow(/degree 3/);
  });

  it('writes the answer script line by line', () => {
    const written = lines('সমাধান করো x^4-5x^2+4=0');
    expect(written.some((line) => line.includes('u = x^{2}'))).toBe(true);
    expect(written.some((line) => line.includes('\\pm 2'))).toBe(true);
  });
});

describe('the other equations still answer the same way', () => {
  it('leaves linear, quadratic and radix equations alone', () => {
    expect(solveEquation('x+1=3').resultLatex).toBe('x = 2');
    expect(solveEquation('x^2-5x+6=0').resultLatex).toBe('x = 3 \\;\\text{or}\\; x = 2');
    expect(solveEquation('2^x = 8').resultLatex).toBe('x = 3');
  });

  it('still refuses a two-unknown equation', () => {
    expect(() => solveEquation('3x + 4y = 12')).toThrow(/one variable at a time/);
  });

  it('no longer counts the letters of a function name as unknowns', () => {
    // `sqrt`, `sin` and `cos` were reported as variables s, q, r, t
    expect(() => solveEquation('sin(x) = 0.5')).toThrow(/maths service|one variable/);
    expect(() => solveEquation('sin(x) = 0.5')).not.toThrow(/found s, i/);
  });
});

describe('the answer reaches the student board, not only the engine', () => {
  const cases: [string, string][] = [
    ['সমাধান করো 1/(x-2) = 3', 'ভগ্নাংশ সমীকরণ · rational equation'],
    ['সমাধান করো sqrt(x+3) = x-3', 'মূলদ সমীকরণ · radical equation'],
    ['সমাধান করো x^4-5x^2+4=0', 'দ্বিচক্র সমীকরণ · biquadratic'],
    ['সমাধান করো log(x) + log(x-3) = 1', 'লগারিদমিক সমীকরণ · logarithmic equation'],
  ];

  it('paints every answer script the teacher hears', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { BoardLayer } = await import('../src/components/BoardLayer');
    for (const [sentence, title] of cases) {
      const classroom = new Classroom();
      expect(classroom.say(sentence).results[0]?.ok).toBe(true);
      // a student reads words, never LaTeX source, and the mathematics is typeset by KaTeX
      for (const object of classroom.board.live()) expect(object.text ?? '').not.toContain('\\');
      const html = renderToStaticMarkup(
        createElement(BoardLayer, { objects: classroom.board.live(), selected: [], interactive: false }),
      );
      expect(html).toContain('katex');
      expect(html).toContain(title);
    }
  });
});
