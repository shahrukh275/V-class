import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';

const labels = (c: Classroom) => c.board.live().map((o) => o.label ?? '');
const texts = (c: Classroom) => c.board.live().map((o) => o.text ?? '');
const latexes = (c: Classroom) => c.board.live().map((o) => o.latex ?? '');

describe('the written answer script', () => {
  it('Bangla: প্রশ্ন, আমরা জানি, = ধাপ, উত্তর', () => {
    const c = new Classroom();
    const { results } = c.say('W বের করো F=5 s=2');
    expect(results[0].ok).toBe(true);
    expect(texts(c).some((t) => t.startsWith('প্রশ্ন:'))).toBe(true);
    expect(labels(c)).toContain('আমরা জানি,');
    expect(latexes(c)).toContain('= 5 \\cdot 2');
    expect(labels(c).some((l) => l.startsWith('উত্তর:'))).toBe(true);
  });

  it('English: Question, We know, = steps, Answer', () => {
    const c = new Classroom();
    c.apply({ kind: 'SET_LANG', lang: 'en' });
    c.say('W বের করো F=5 s=2');
    expect(texts(c).some((t) => t.startsWith('Question:'))).toBe(true);
    expect(labels(c)).toContain('We know,');
    expect(latexes(c)).toContain('= 5 \\cdot 2');
    expect(labels(c).some((l) => l.startsWith('Answer:'))).toBe(true);
  });

  it('a chemistry answer uses the same chain', () => {
    const c = new Classroom();
    c.say('H2O তে H এর শতকরা পরিমাণ');
    expect(texts(c).some((t) => t.startsWith('প্রশ্ন:'))).toBe(true);
    expect(labels(c)).toContain('আমরা জানি,');
    expect(labels(c).some((l) => l.startsWith('উত্তর:'))).toBe(true);
  });

  it('higher maths uses the chain too', () => {
    const c = new Classroom();
    c.say('সমান্তর ধারার ১০তম পদ a=2 d=3');
    expect(labels(c)).toContain('আমরা জানি,');
    expect(latexes(c).some((l) => l.startsWith('= '))).toBe(true);
  });

  it('the lens chain shows the rearranged formula and = lines', () => {
    const c = new Classroom();
    c.say('লেন্স f বের করো u=2 v=3');
    const all = latexes(c);
    expect(all).toContain('f = \\frac{uv}{u+v}');
    expect(all).toContain('= (2 \\cdot 3)/(2+3)');
    expect(all).toContain('= 6/5');
    expect(all).toContain('= 1.2\\;\\text{cm}');
    expect(all.some((l) => l.includes('-এর মান'))).toBe(true);
  });

  it('heat shows each arithmetic operation and the final sentence', () => {
    const c = new Classroom();
    c.say('তাপ বের করো m=2 c=4200 dT=10');
    const all = latexes(c);
    expect(all).toContain('= 8400 \\cdot 10');
    expect(all).toContain('= 84000\\;\\text{J}');
    expect(all.some((l) => l.includes('-এর মান'))).toBe(true);
  });

  it('English writes the final sentence in English', () => {
    const c = new Classroom();
    c.apply({ kind: 'SET_LANG', lang: 'en' });
    c.say('তাপ বের করো m=2 c=4200 dT=10');
    expect(latexes(c).some((l) => l.includes('the value of'))).toBe(true);
  });

  it('factorisation: দেওয়া আছে, split, group, factors, উত্তর sentence', () => {
    const c = new Classroom();
    const { results } = c.say('a^2 - 5a + 6 উৎপাদক করো');
    expect(results[0].ok).toBe(true);
    expect(texts(c)).toContain('দেওয়া আছে');
    const all = latexes(c);
    expect(all).toContain('a^{2} - 3a - 2a + 6');
    expect(all.some((l) => l.includes('a\\left(a - 3\\right) - 2\\left(a - 3\\right)'))).toBe(true);
    expect(all.some((l) => l.includes('\\left(a - 3\\right)\\left(a - 2\\right)'))).toBe(true);
    expect(all).toContain('b = r_1 + r_2,\\; c = r_1 r_2');
    expect(texts(c)).toContain('মধ্যপদ ভাগের নিয়ম');
    expect(all.some((l) => l.includes('এর নির্ণেয় মান'))).toBe(true);
  });

  it('factorisation in English: Given and Answer', () => {
    const c = new Classroom();
    c.apply({ kind: 'SET_LANG', lang: 'en' });
    c.say('a^2 - 5a + 6 উৎপাদক করো');
    expect(texts(c)).toContain('Given');
    expect(latexes(c).some((l) => l.includes('Answer:'))).toBe(true);
  });


  it('step-by-step: one line, then next line, then all', () => {
    const c = new Classroom();
    c.say('ধাপে ধাপে লিখো');
    c.say('লেন্স f বের করো u=2 v=3');
    expect(c.board.live().length).toBe(1);
    c.say('পরের লাইন');
    expect(c.board.live().length).toBe(2);
    c.say('সব লিখো');
    expect(c.board.live().length).toBeGreaterThan(2);
    expect(latexes(c)).toContain('= 1.2\\;\\text{cm}');
  });

  it('dictated lines are written one by one, math lines as mathematics', () => {
    const c = new Classroom();
    c.apply({ kind: 'WRITING_START' });
    const lines = ['আমরা জানি,', '1/f = 1/v + 1/c', 'f = v*c/(v+c)', '= 2*3/(2+3)', '= 6/5', '= 1.2', 'f এর মান 1.2 cm'];
    for (const l of lines) c.apply({ kind: 'DICTATE', text: l });
    const objs = c.board.live();
    expect(objs.length).toBe(7);
    expect(objs[0].type).toBe('text');
    expect(objs[1].latex).toBe('\\frac{1}{f} = \\frac{1}{v} + \\frac{1}{c}');
    expect(objs[3].latex).toBe('= \\frac{2 \\cdot 3}{2 + 3}');
    expect(objs[6].type).toBe('text');
  });

  it('the lens example is written line by line exactly as dictated', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    for (const line of ['আমরা জানি,', '1/f = 1/v + 1/c', 'f = v*c/(v+c)', '= 2*3/(2+3)', '= 6/5', '= 30', 'f এর মাণ 30']) {
      c.say(line);
    }
    expect(c.board.live().map((o) => o.latex ?? o.text)).toEqual([
      'আমরা জানি,',
      '\\frac{1}{f} = \\frac{1}{v} + \\frac{1}{c}',
      'f = \\frac{v \\cdot c}{v + c}',
      '= \\frac{2 \\cdot 3}{2 + 3}',
      '= \\frac{6}{5}',
      '= 30',
      'f এর মাণ 30',
    ]);
  });

  it('a fraction line is tall enough that the next line does not collide', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('1/f = 1/v + 1/c');
    c.say('f = v*c/(v+c)');
    const [first, second] = c.board.live();
    expect(first.geometry.h).toBe(84);
    expect(second.geometry.y).toBeGreaterThanOrEqual(first.geometry.y + 84);
  });

  it('a dictation verb is not written on the board', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('লিখো আমরা জানি');
    expect(c.board.live()[0].text).toBe('আমরা জানি');
    c.say('write a square minus five a plus six');
    expect(c.board.live()[1].latex).toBe('a^{2} - 5a + 6');
  });

  it('a mixed-language spoken fraction is written as an equation', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('লিখো এক বাই এফ সমান এক বাই ভি যোগ এক বাই সি');
    const obj = c.board.live()[0];
    expect(obj.type).toBe('equation');
    expect(obj.latex).toBe('\\frac{1}{f} = \\frac{1}{v} + \\frac{1}{c}');
  });

  it('saying it twice does not write a second script', () => {
    const c = new Classroom();
    c.say('W বের করো F=5 s=2');
    const n = c.board.live().length;
    c.say('W বের করো F=5 s=2');
    expect(c.board.live().length).toBe(n);
  });
});
