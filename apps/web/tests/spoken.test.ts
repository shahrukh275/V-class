import { describe, expect, it } from 'vitest';
import { spokenMath } from '../src/engine/spoken';

const cases: Array<[string, string]> = [
  ['দুই এক্স যোগ পাঁচ সমান সাত', '2x+5=7'],
  ['২ কস যোগ ৫ সমান ৭', '2x+5=7'],
  ['একস যোগ ৫ সমান ৭', 'x+5=7'],
  ['তিন ওয়াই বিয়োগ চার সমান আট', '3y-4=8'],
  ['এক্স স্কোয়ার যোগ পাঁচ এক্স যোগ ছয় সমান শূন্য', 'x^2+5x+6=0'],
  ['দশ ভাগ দুই সমান পাঁচ', '10/2=5'],
  ['সাত গুণ আট সমান ছাপ্পান্ন', '7*8=56'],
  ['x squared plus five x plus six equals zero', 'x^2+5x+6=0'],
  ['two plus three equals five', '2+3=5'],
  ['দুই দশমিক পাঁচ যোগ এক সমান তিন দশমিক পাঁচ', '2.5+1=3.5'],
  ['( দুই এক্স যোগ এক ) ভাগ দুই সমান পাঁচ', '(2x+1)/2=5'],
];

describe('Bengali and English spoken mathematics', () => {
  for (const [said, expected] of cases) {
    it(`writes "${said}" as ${expected}`, () => {
      expect(spokenMath(said).text.replace(/\s+/g, '')).toBe(expected);
    });
  }

  it('leaves ordinary prose alone', () => {
    for (const said of [
      'আজ আমরা দুইটা অধ্যায় শেষ করব',
      'প্রথম লাইনটা লিখে রাখি',
      'এখন যোগ করি', // a command, not board content
      'ত্রিভুজের তিনটি বাহু সমান',
    ]) {
      const out = spokenMath(said);
      expect(out.converted).toBe(false);
      expect(out.text).toBe(said);
    }
  });

  it('keeps already-written notation untouched', () => {
    expect(spokenMath('x^2 + 5x + 6 = 0')).toEqual({ text: 'x^2 + 5x + 6 = 0', converted: false });
  });

  it('handles Bengali digits and mixed scripts', () => {
    expect(spokenMath('২x যোগ ৫ = ৭').text.replace(/\s+/g, '')).toBe('2x+5=7');
  });

  it('writes a mixed-language fraction line', () => {
    expect(spokenMath('one by f equals one by v plus one by c').text.replace(/\s+/g, '')).toBe('1/f=1/v+1/c');
  });

  it('reads Bengali letter names', () => {
    expect(spokenMath('এক বাই এফ').text.replace(/\s+/g, '')).toBe('1/f');
  });

  it('reads square and a product line', () => {
    expect(spokenMath('a square minus five a plus six').text.replace(/\s+/g, '')).toBe('a^2-5a+6');
    expect(spokenMath('two into three by open bracket two plus three close bracket').text.replace(/\s+/g, '')).toBe('2*3/(2+3)');
  });

  it('leaves prose alone', () => {
    expect(spokenMath('আমরা জানি').converted).toBe(false);
  });

  it('writes a letter the engine cannot solve yet, instead of falling back to words', () => {
    expect(spokenMath('তিন ওয়াই বিয়োগ চার সমান আট')).toEqual({ text: '3y-4=8', converted: true });
  });
});
