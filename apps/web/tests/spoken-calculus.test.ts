// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Classroom, plainFromLatex } from '../src/engine/classroom';

/** A teacher's own words, through the whole parse → board path (ADR-145). */
const said = (line: string) => {
  const classroom = new Classroom();
  const result = classroom.say(line);
  return { action: result.parse.actions[0], message: result.results[0]?.message ?? '', ok: result.results[0]?.ok };
};

describe('a calculus line the way a board writes it', () => {
  it('reads `x sin x` as x·sin x, in English and in Bengali', () => {
    expect(said('differentiate x sin x').action).toMatchObject({
      kind: 'MATH',
      op: 'derivative',
      input: 'x*sin(x)',
    });
    expect(said('x sin x এর যোগজ নির্ণয় করো').action).toMatchObject({
      kind: 'MATH',
      op: 'integral',
      input: 'x*sin(x)',
    });
  });

  it('accepts the spoken function name and an unbracketed argument', () => {
    expect(said('sine x এর অন্তরীকরণ করো').action).toMatchObject({ kind: 'MATH', op: 'derivative', input: 'sin(x)' });
    expect(said('integrate x cos 2x').action).toMatchObject({ kind: 'MATH', op: 'integral', input: 'x*cos(2x)' });
  });

  it('keeps the brackets of a squared function', () => {
    expect(said('সরল করো sin(x)^2 + cos(x)^2').action).toMatchObject({
      kind: 'MATH',
      op: 'simplify',
      input: 'sin(x)^2 + cos(x)^2',
    });
  });

  it('reads `lim x→0 sin(x)/x`, which puts the arrow first', () => {
    expect(said('lim x→0 sin(x)/x').action).toMatchObject({ kind: 'MATH', op: 'limit', input: 'sin(x)/x @ 0' });
    expect(said('lim x→∞ (2x+1)/(3x-5)').action).toMatchObject({
      kind: 'MATH',
      op: 'limit',
      input: '(2x+1)/(3x-5) @ inf',
    });
    expect(said('lim x→2 (x^2-4)/(x-2)').action).toMatchObject({
      kind: 'MATH',
      op: 'limit',
      input: '(x^2-4)/(x-2) @ 2',
    });
  });

  it('cancels the reciprocal a board would cancel', () => {
    expect(said('differentiate x ln x').message).toBe('Derivative: d/dx(x ln(x)) = ln(x) + 1');
  });

  it('never puts LaTeX source in the activity message', () => {
    expect(said('integrate x*e^x').message).toBe('Integral: ∫ x e^x dx = x e^x - e^x + C');
    expect(plainFromLatex('\\lim_{x \\to 0} \\frac{\\sin\\left(x\\right)}{x}')).toBe('lim_x → 0 sin(x)/x');
    expect(plainFromLatex('\\int x\\,e^{x}\\,dx = x\\,e^{x} - e^{x} + C')).toBe('∫ x e^x dx = x e^x - e^x + C');
  });
});

describe('the answer reaches the student board, not only the engine (a listed gap closed)', () => {
  it('renders the limit a teacher said as a board line a student can read', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { BoardLayer } = await import('../src/components/BoardLayer');

    const classroom = new Classroom();
    const said = classroom.say('lim x→0 sin(x)/x');
    expect(said.results[0]?.ok).toBe(true);

    // the plain line a student reads carries no LaTeX, and the mathematics is typeset by KaTeX on the board
    for (const object of classroom.board.live()) {
      expect(object.text ?? '').not.toContain('\\');
    }
    const html = renderToStaticMarkup(
      createElement(BoardLayer, { objects: classroom.board.live(), selected: [], interactive: false }),
    );
    expect(html).toContain('katex');
    expect(html).toContain('প্রশ্ন: সীমা · limit');
  });
});
