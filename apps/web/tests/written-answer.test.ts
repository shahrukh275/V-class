import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';

const labels = (c: Classroom) => c.board.live().map((o) => o.label ?? '');
const texts = (c: Classroom) => c.board.live().map((o) => o.text ?? '');

describe('the written answer script', () => {
  it('Bangla: প্রশ্ন, সূত্র, মান বসিয়ে, উত্তর', () => {
    const c = new Classroom();
    const { results } = c.say('W বের করো F=5 s=2');
    expect(results[0].ok).toBe(true);
    expect(texts(c).some((t) => t.startsWith('প্রশ্ন:'))).toBe(true);
    expect(labels(c)).toContain('সূত্র');
    expect(labels(c)).toContain('মান বসিয়ে');
    expect(labels(c).some((l) => l.startsWith('উত্তর:'))).toBe(true);
  });

  it('English: Question, Formula, Substituting, Answer', () => {
    const c = new Classroom();
    c.apply({ kind: 'SET_LANG', lang: 'en' });
    c.say('W বের করো F=5 s=2');
    const all = labels(c);
    expect(texts(c).some((t) => t.startsWith('Question:'))).toBe(true);
    expect(all).toContain('Formula');
    expect(all).toContain('Substituting');
    expect(all.some((l) => l.startsWith('Answer:'))).toBe(true);
  });

  it('a chemistry answer uses the same script', () => {
    const c = new Classroom();
    c.say('H2O তে H এর শতকরা পরিমাণ');
    expect(texts(c).some((t) => t.startsWith('প্রশ্ন:'))).toBe(true);
    expect(labels(c)).toContain('মোলার ভর');
    expect(labels(c).some((l) => l.startsWith('উত্তর:'))).toBe(true);
  });

  it('saying it twice does not write a second script', () => {
    const c = new Classroom();
    c.say('W বের করো F=5 s=2');
    const n = c.board.live().length;
    c.say('W বের করো F=5 s=2');
    expect(c.board.live().length).toBe(n);
  });
});
