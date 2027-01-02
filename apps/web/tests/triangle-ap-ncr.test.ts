import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { higherMath } from '../src/engine/higher';

/**
 * Three Class 9 measurement/combinatorics questions the intent parser could not read, although the arithmetic for them
 * was already in `higher.ts` (ADR-161):
 * a triangle's area from its three sides or from two sides and the angle between them, an AP read from the sequence the
 * teacher lists instead of `a=…, d=…`, and the `nCr` notation a textbook writes.
 */

const said = (sentence: string) => {
  const classroom = new Classroom();
  const result = classroom.say(sentence);
  return { result, lines: classroom.board.live().map((object) => object.latex ?? object.text ?? '') };
};

describe("a triangle's area is Heron or ½ab sin C (ADR-161)", () => {
  it('answers 24 for the 6, 8, 10 triangle in Bengali and in English', () => {
    for (const sentence of [
      'ত্রিভুজের বাহু 6, 8, 10 এর ক্ষেত্রফল নির্ণয় করো',
      'find the area of a triangle with sides 6 cm, 8 cm and 10 cm',
    ]) {
      const { result, lines } = said(sentence);
      expect(result.results[0]?.ok).toBe(true);
      expect(result.results[0]?.message).toContain('A = 24');
      expect(lines.some((line) => line.includes('s(s-a)(s-b)(s-c)'))).toBe(true);
    }
  });

  it('does not answer Pythagoras when the question is an area', () => {
    // the number 10 was ignored and a hypotenuse was written instead, so the class got an answer to a question nobody asked
    const { result } = said('ত্রিভুজের বাহু 6, 8, 10 এর ক্ষেত্রফল নির্ণয় করো');
    expect(result.results[0]?.message).not.toContain('Pythagoras');
  });

  it('answers 5√3 for two sides and the angle between them', () => {
    for (const sentence of [
      'find the area of a triangle with sides 5 cm and 4 cm and an angle of 60 degrees',
      'triangle SAS 5, 60, 4 area',
    ]) {
      const { result } = said(sentence);
      expect(result.results[0]?.ok).toBe(true);
      expect(result.results[0]?.message).toContain('5sqrt(3)');
    }
  });

  it('keeps a non-exact area approximate and refuses sides that make no triangle', () => {
    const rough = higherMath('tri3:5:6:7');
    expect(rough.ok && rough.outcome.resultLatex).toContain('\\approx');
    expect(higherMath('tri3:1:2:10').ok).toBe(false);
    expect(higherMath('tri2:5:200:4').ok).toBe(false);
  });
});

describe('an AP is read from the sequence the teacher lists (ADR-161)', () => {
  it('finds the 10th term of 2, 5, 8', () => {
    for (const sentence of ['2, 5, 8, ... সমান্তর ধারার 10তম পদ কত', 'find the 10th term of the AP 2, 5, 8']) {
      const { result } = said(sentence);
      expect(result.results[0]?.ok).toBe(true);
      expect(result.results[0]?.message).toContain('t_10 = 29');
    }
  });

  it('writes the general term when there is no n', () => {
    const { result } = said('2, 5, 8 এর সাধারণ পদ কত');
    expect(result.results[0]?.ok).toBe(true);
    expect(result.results[0]?.message).toContain('t_n = 3n - 1');
  });

  it('refuses a sequence whose gaps are not equal', () => {
    // 2, 5, 10 is not an AP; the engine must not invent a difference from the first two terms
    expect(said('2, 5, 10 সমান্তর ধারার 10তম পদ কত').result.results[0]?.ok).toBe(false);
  });

  it('keeps the a=…, d=… form working', () => {
    expect(said('সমান্তর ধারায় a=2, d=3, 10তম পদ কত').result.results[0]?.message).toContain('t_10 = 29');
  });
});

describe('the nCr notation a textbook writes (ADR-161)', () => {
  it('answers 5C2 = 10', () => {
    expect(said('5C2 এর মান কত').result.results[0]?.message).toContain('= 10');
    expect(said('5P2 এর মান কত').result.results[0]?.message).toContain('= 20');
  });

  it('does not read a measurement as a combination', () => {
    // "6 cm" must stay a length: the rule needs a digit after the letter
    const result = said('6 cm বাহুর বর্গের ক্ষেত্রফল কত').result.results[0];
    expect(result?.message ?? '').not.toContain('nCr');
  });
});
