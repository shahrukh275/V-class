import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import { grammarLookup } from '../src/engine/grammar';
import { lookupDefinition } from '../src/engine/science';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string) => parseUtterance(text, ctx()).actions[0];

describe('English grammar lookups', () => {
  it('synonym of happy', () => {
    expect(first('synonym of happy')).toMatchObject({ kind: 'SCIENCE', op: 'define', input: 'synonym:happy' });
  });

  it('antonym of hot', () => {
    expect(first('antonym of hot')).toMatchObject({ kind: 'SCIENCE', op: 'define', input: 'antonym:hot' });
  });

  it('degree of good gives both forms', () => {
    const entry = lookupDefinition('degree:good');
    expect(entry?.en).toContain('better');
    expect(entry?.en).toContain('best');
  });

  it('change the degree of good', () => {
    expect(first('change the degree of good')).toMatchObject({ op: 'define', input: 'degree:good' });
  });
});

describe('Bangla grammar lookups', () => {
  it('happy এর সমার্থক শব্দ', () => {
    expect(first('happy এর সমার্থক শব্দ')).toMatchObject({ op: 'define', input: 'synonym:happy' });
  });

  it('বিদ্যালয়ের সন্ধি বিচ্ছেদ', () => {
    expect(first('বিদ্যালয়ের সন্ধি বিচ্ছেদ')).toMatchObject({ op: 'define', input: 'sandhi:বিদ্যালয়' });
    expect(lookupDefinition('sandhi:বিদ্যালয়')?.bn).toContain('বিদ্যা + আলয়');
  });

  it('সন্ধি বিচ্ছেদ করো বিদ্যালয়', () => {
    expect(first('সন্ধি বিচ্ছেদ করো বিদ্যালয়')).toMatchObject({ op: 'define', input: 'sandhi:বিদ্যালয়' });
  });

  it('রাজপুত্রের সমাস', () => {
    expect(first('রাজপুত্রের সমাস')).toMatchObject({ op: 'define', input: 'samas:রাজপুত্র' });
    expect(lookupDefinition('samas:রাজপুত্র')?.bn).toContain('তৎপুরুষ');
  });

  it('সমাস নির্ণয় করো রাজপুত্র', () => {
    expect(first('সমাস নির্ণয় করো রাজপুত্র')).toMatchObject({ op: 'define', input: 'samas:রাজপুত্র' });
  });
});

describe('mixed Bangla + English grammar phrasing', () => {
  it('happy এর synonym কী', () => {
    expect(first('happy এর synonym কী')).toMatchObject({ op: 'define', input: 'synonym:happy' });
  });

  it('good এর degree', () => {
    expect(first('good এর degree')).toMatchObject({ op: 'define', input: 'degree:good' });
  });
});

describe('grammar refuses what it does not own', () => {
  it('an unknown synonym is not invented', () => {
    expect(grammarLookup('synonym:zzzz')).toBeNull();
    expect(lookupDefinition('synonym:zzzz')).toBeNull();
  });

  it('an unknown word does not become a SCIENCE action', () => {
    expect(first('synonym of zzzz')?.kind).not.toBe('SCIENCE');
  });
});

describe('grammar notes reach the board', () => {
  it('writes the synonym note', () => {
    const c = new Classroom();
    const { results } = c.say('synonym of happy');
    expect(results[0].ok).toBe(true);
    const text = c.board.live()[0].text;
    expect(text).toContain('synonym of happy');
    expect(text).toContain('joyful');
  });

  it('writes the sandhi split', () => {
    const c = new Classroom();
    const { results } = c.say('বিদ্যালয়ের সন্ধি বিচ্ছেদ');
    expect(results[0].ok).toBe(true);
    expect(c.board.live()[0].text).toContain('বিদ্যা + আলয়');
  });
});
