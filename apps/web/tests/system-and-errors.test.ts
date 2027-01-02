import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { parseUtterance, type ParseContext } from '../src/engine/intent';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const lastLine = (line: string): string => {
  const classroom = new Classroom();
  classroom.say(line);
  return classroom.board.live().map((object) => object.latex ?? object.text ?? '').slice(-1)[0] ?? '';
};

describe('a spoken system keeps all of its equations (ADR-155)', () => {
  it('carries the third equation into the intent', () => {
    const action = parseUtterance('solve x+y+z=6, x-y+z=2, 2x+y-z=1', ctx()).actions[0] as { input?: string };
    expect(action.input).toBe('x+y+z=6, x-y+z=2, 2x+y-z=1');
  });

  it('solves three unknowns through the classroom, in English and in Bengali', () => {
    // this threw out of say() because only two equations survived, and the pair solver refused "z"
    expect(lastLine('solve x+y+z=6, x-y+z=2, 2x+y-z=1')).toBe('x = 1,\\; y = 2,\\; z = 3');
    expect(lastLine('সমাধান করো x+y+z=6, x-y+z=2, 2x+y-z=1')).toBe('x = 1,\\; y = 2,\\; z = 3');
    expect(lastLine('solve x+y+z=6, x-y=0, z=2')).toBe('x = 2,\\; y = 2,\\; z = 2');
  });

  it('still solves a pair', () => {
    expect(lastLine('solve 2x+3y=7, x-y=1')).toBe('x = 2,\\; y = 1');
  });
});

describe('an engine error asks a question instead of breaking the window (ADR-155)', () => {
  it('never throws out of say()', () => {
    const classroom = new Classroom();
    // two lines that mention z reach the pair solver, which throws a MathError; the classroom turns it into a message
    expect(() => classroom.say('solve x+y=1, z=3')).not.toThrow();
    const result = classroom.say('solve x+y=1, z=3');
    expect(result.results[0]?.ok).toBe(false);
    expect((result.results[0] as { message?: string })?.message).toContain('maths engine');
  });
});

describe('a curve written as y = f(x) plots (ADR-155)', () => {
  it('reads the function, not the equation', () => {
    expect(lastLine('y=x^2-4 এর গ্রাফ আঁকো')).toBe('x^{2} - 4');
    expect(lastLine('y = x^2 - 4 plot')).toBe('x^{2} - 4');
  });

  it('still refuses an equation that is not a function', () => {
    const classroom = new Classroom();
    classroom.say('x+y=4 এর গ্রাফ আঁকো');
    expect((classroom.say('x+y=4 এর গ্রাফ আঁকো').results[0] as { message?: string })?.message).toContain(
      'not an equation',
    );
  });
});
