import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { spokenPower } from '../src/engine/spoken';

describe('a power spoken as a word is read as a power (ADR-151)', () => {
  it('reads the Bengali forms, exponent before or after the word', () => {
    expect(spokenPower('x এর ২/৩ ঘাত')).toBe('x^(2/3)');
    expect(spokenPower('x এর পাওয়ার ২')).toBe('x^(2)');
    expect(spokenPower('x এর ঘাত ৩')).toBe('x^(3)');
    expect(spokenPower('x এর বর্গ')).toBe('x^(2)');
    expect(spokenPower('x এর ঘন')).toBe('x^(3)');
    expect(spokenPower('x এর বর্গমূল')).toBe('sqrt(x)');
    expect(spokenPower('(x+1) এর বর্গ')).toBe('(x+1)^(2)');
  });

  it('reads the English forms', () => {
    expect(spokenPower('x squared')).toBe('x^(2)');
    expect(spokenPower('x cubed')).toBe('x^(3)');
    expect(spokenPower('x to the power 2')).toBe('x^(2)');
    expect(spokenPower('x power 3')).toBe('x^(3)');
  });

  it('leaves prose alone: a word is only rewritten behind a maths token', () => {
    expect(spokenPower('বর্গক্ষেত্রের ক্ষেত্রফল নির্ণয় করো')).toBe('বর্গক্ষেত্রের ক্ষেত্রফল নির্ণয় করো');
    expect(spokenPower('বর্গের বাহুর দৈর্ঘ্য ৫ সেমি')).toBe('বর্গের বাহুর দৈর্ঘ্য 5 সেমি');
  });

  it('reaches the board: the integral of a spoken fractional power', () => {
    const classroom = new Classroom();
    const said = classroom.say('x এর ২/৩ ঘাত এর যোগজ নির্ণয় করো');
    expect(said.parse.actions[0]).toMatchObject({ kind: 'MATH', op: 'integral', input: 'x^(2/3)' });
    expect(classroom.board.live().some((object) => (object.latex ?? '').includes('x^{\\frac{5}{3}}'))).toBe(true);
  });

  it('reaches the board: the derivative of a spoken square and the integral of a spoken root', () => {
    const classroom = new Classroom();
    expect(classroom.say('x এর বর্গ এর অন্তরীকরণ').results[0]?.ok).toBe(true);
    const lines = classroom.board.live().map((object) => object.latex ?? object.text ?? '');
    expect(lines.some((line) => line.includes('= 2x'))).toBe(true);

    const second = new Classroom();
    expect(second.say('x এর বর্গমূল এর যোগজ').results[0]?.ok).toBe(true);
    expect(second.board.live().some((object) => (object.latex ?? '').includes('x^{\\frac{3}{2}}'))).toBe(true);
  });

  it('still asks when the sentence names no expression', () => {
    const classroom = new Classroom();
    const said = classroom.say('বর্গক্ষেত্রের ক্ষেত্রফল নির্ণয় করো');
    // the science pack owns this sentence now, and it asks for the side instead of writing anything (ADR-157)
    expect(said.parse.actions[0]?.kind).toBe('SCIENCE');
    expect(said.results[0]?.ok).toBe(false);
    expect(classroom.board.live()).toHaveLength(0);
  });
});
