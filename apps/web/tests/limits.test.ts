import { describe, expect, it } from 'vitest';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import { limit, limitFromSentence, limitInput, parseLimitQuestion, parseLimitTarget, polyShape } from '../src/engine/math/limits';
import { add, mul, num } from '../src/engine/math/symbolic';
import { runMath } from '../src/engine/math';

/** The result line of a limit, so a test can assert the answer rather than the prose. */
function answer(input: string): string {
  const result = runMath('limit', input);
  if (!result.ok) throw new Error(result.error);
  return result.outcome.resultLatex;
}

function refusal(input: string): string {
  const result = runMath('limit', input);
  if (result.ok) throw new Error(`it should have refused: ${result.ok}`);
  return result.error;
}

describe('a limit the offline engine owns', () => {
  it('a polynomial at a point is a substitution', () => {
    expect(answer('x^2 + 1 @ 2')).toBe('5');
    expect(answer('x^2 + 1 @ -1/2')).toBe('5/4');
    const outcome = limit('x^2 + 1 @ 2');
    expect(outcome.steps[0].latex).toContain('\\lim_{x \\to 2}');
    expect(outcome.steps.at(-1)?.note).toBe('limit');
  });

  it('a rational at a point whose divisor is not zero is exact', () => {
    expect(answer('x^2/x @ 2')).toBe('2');
    expect(answer('(x + 1)/(x - 1) @ 3')).toBe('2');
    expect(answer('1/x @ 4')).toBe('1/4');
  });

  it('a plain division by zero still refuses, because there is no 0/0 to cancel', () => {
    expect(refusal('1/x @ 0')).toContain('SymPy');
    expect(refusal('(x+1)/(x-1) @ 1')).toContain('SymPy');
  });

  it('a polynomial at infinity is its dominant term', () => {
    expect(answer('x^2 + 3x @ inf')).toBe('\\infty');
    expect(answer('x^2 - 3x @ -inf')).toBe('\\infty');
    expect(answer('x^3 - 3x @ -inf')).toBe('-\\infty');
    expect(answer('2x^3 @ inf')).toBe('\\infty');
    expect(answer('-x @ inf')).toBe('-\\infty');
    // y = 5 has the same limit everywhere
    expect(answer('5 @ inf')).toBe('5');
  });

  it('a rational at infinity compares the degrees', () => {
    expect(answer('1/x @ inf')).toBe('0');
    expect(answer('(2x^2 + 1)/(x^2 - 3) @ inf')).toBe('2');
    expect(answer('(x^3)/(x^2) @ inf')).toBe('\\infty');
    expect(answer('(x^3)/(x^2) @ -inf')).toBe('-\\infty');
  });

  it('a transcendental 0/0 is expanded (ADR-138), and what it cannot expand is refused', () => {
    expect(answer('sin(x)/x @ 0')).toBe('1');
    expect(answer('ln(x) @ 1')).toBe('0');
    // a transcendental whose limit needs a value we cannot write exactly is still SymPy's job
    expect(refusal('sin(x)/x @ 1')).toContain('SymPy');
  });

  it('a fractional power is exact when the root is rational', () => {
    expect(answer('x^(1/2) @ 4')).toBe('2');
    expect(refusal('x^(1/2) @ 2')).toContain('SymPy');
  });

  it('an input with no point is refused, so the teacher is asked for one', () => {
    expect(() => limit('x^2 + 1')).toThrow(/বিন্দু|point/);
  });
});

describe('reading a spoken limit', () => {
  it('reads the Bengali form', () => {
    const question = limitFromSentence('x^2 + 1 এর লিমিট x = 2');
    expect(question?.expr).toBe('x^2 + 1');
    expect(question?.target).toEqual({ kind: 'at', value: expect.objectContaining({ n: 2n }) });
    expect(limitInput(question!)).toBe('x^2 + 1 @ 2');
  });

  it('reads the English form and infinity', () => {
    const question = limitFromSentence('limit of x^2/x as x tends to infinity');
    expect(question?.expr).toBe('x^2/x');
    expect(question?.target).toEqual({ kind: 'inf', sign: 1 });
    expect(limitInput(question!)).toBe('x^2/x @ inf');
  });

  it('reads the arrow form', () => {
    const question = limitFromSentence('1/x এর সীমা x → 0');
    expect(question?.expr).toBe('1/x');
    expect(limitInput(question!)).toBe('1/x @ 0');
  });

  it('a sentence with no point is not a limit question', () => {
    expect(limitFromSentence('x^2 এর লিমিট')).toBeNull();
    expect(limitFromSentence('কিছু লিখো')).toBeNull();
  });

  it('the target parser keeps a fraction exact and knows the two infinities', () => {
    expect(parseLimitTarget('2')).toEqual({ kind: 'at', value: expect.objectContaining({ n: 2n }) });
    expect(parseLimitTarget('-1/2')).toEqual({ kind: 'at', value: expect.objectContaining({ n: -1n, d: 2n }) });
    expect(parseLimitTarget('∞')).toEqual({ kind: 'inf', sign: 1 });
    expect(parseLimitTarget('-∞')).toEqual({ kind: 'inf', sign: -1 });
    expect(parseLimitTarget('')).toBeNull();
  });

  it('the engine reads the same question from a sentence and from its input form', () => {
    const spoken = limitFromSentence('x^2 এর লিমিট x = 3');
    const typed = parseLimitQuestion('x^2 @ 3');
    expect(spoken?.expr).toBe(typed?.expr);
    expect(limit(limitInput(spoken!)).resultLatex).toBe(limit('x^2 @ 3').resultLatex);
  });
});

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

describe('a limit sentence is an action, not a written line', () => {
  it('the travelling intent names op limit with the engine input', () => {
    const result = parseUtterance('x^2 + 1 এর লিমিট x = 2', ctx());
    const action = result.actions.find((entry) => entry.kind === 'MATH');
    expect(action).toBeDefined();
    expect(action && 'op' in action ? action.op : null).toBe('limit');
    expect(action && 'input' in action ? action.input : null).toBe('x^2 + 1 @ 2');
  });

  it('an English limit sentence is read too', () => {
    const result = parseUtterance('limit of (2x^2 + 1)/(x^2 - 3) as x tends to infinity', ctx({ lang: 'en' }));
    const action = result.actions.find((entry) => entry.kind === 'MATH');
    expect(action && 'op' in action ? action.op : null).toBe('limit');
    expect(action && 'input' in action ? action.input : null).toBe('(2x^2 + 1)/(x^2 - 3) @ inf');
  });

  it('a limit is not read as a derivative or an evaluate', () => {
    const result = parseUtterance('x^2 এর লিমিট x = 2', ctx());
    expect(result.actions.filter((entry) => entry.kind === 'MATH')).toHaveLength(1);
  });
});

describe('the polynomial shape a degree comparison needs', () => {
  it('reads the degree and the leading coefficient', () => {
    const shape = polyShape({ k: 'var', name: 'x' }, 'x');
    expect(shape).toEqual({ deg: 1, lead: expect.objectContaining({ n: 1n }) });
    expect(polyShape(num(0), 'x')).toBeNull();
    expect(polyShape(add(num(1), mul(num(3), { k: 'var', name: 'x' })), 'x')).toEqual({
      deg: 1,
      lead: expect.objectContaining({ n: 3n }),
    });
  });
});

describe('a 0/0 form is cancelled, not refused', () => {
  it('cancels the shared factor of a rational function', () => {
    expect(answer('(x^2-1)/(x-1) @ 1')).toBe('2');
    expect(answer('(x^2-4)/(x-2) @ 2')).toBe('4');
    expect(answer('(x^3-1)/(x-1) @ 1')).toBe('3');
    expect(answer('x^2/x @ 0')).toBe('0');
    expect(answer('(x^2-9)/(x^2-x-6) @ 3')).toBe('6/5');
  });

  it('cancels at a point that is not a whole number', () => {
    expect(answer('(x^2-1/4)/(x-1/2) @ 1/2')).toBe('1');
  });

  it('shows the 0/0 step and the cancelled fraction on the board', () => {
    const result = limit('(x^2-1)/(x-1) @ 1');
    const tex = result.steps.map((step) => step.latex).join(' | ');
    expect(tex).toContain('\\frac{0}{0}');
    expect(tex).toContain('x + 1');
    expect(result.steps.some((step) => /কাটা হলো|cancelled/.test(step.note ?? ''))).toBe(true);
  });

  it('a form the series table cannot expand is still refused', () => {
    expect(answer('(x^(1/2)-1)/(x-1) @ 1')).toBe('1/2');
    expect(refusal('1/x @ 0')).toContain('SymPy');
    expect(refusal('cos(x)/x @ 0')).toContain('SymPy');
  });

  it('a limit that stays 0/0 after cancelling is refused rather than divided', () => {
    // (x^2 - 2x + 1)/(x^2 - 1) at 1 is 0/0 and cancels once; a genuine 1/0 is not cancelled at all
    expect(answer('(x^2-2x+1)/(x^2-1) @ 1')).toBe('0');
    expect(refusal('(x+1)/(x^2-1) @ 1')).toContain('SymPy');
  });
});

describe('a limit at infinity prints a reduced ratio (ADR-153)', () => {
  it('does not write a fraction over 1', () => {
    const result = runMath('limit', '(3x^2+2x)/(x^2-1) @ inf');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const steps = (result.outcome.steps ?? []).map((step) => step.latex).join(' | ');
    expect(steps).not.toContain('\\frac{3}{1}');
    expect(steps).toContain('3');
  });
});
