import { describe, expect, it } from 'vitest';
import { parseUtterance, type ParseContext } from '../src/engine/intent';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string, over: Partial<ParseContext> = {}) => parseUtterance(text, ctx(over)).actions[0];

describe('natural first-person Bengali speech', () => {
  it('starts writing from "প্রথমে সমীকরণটি লিখে নিই"', () => {
    expect(first('প্রথমে সমীকরণটি লিখে নিই।')).toEqual({ kind: 'WRITING_START' });
  });

  it('pauses from "এখানে একটু থামি"', () => {
    expect(first('এখানে একটু থামি।', { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_PAUSE' });
  });

  it('pauses (not stops) from "এখন আর লিখব না"', () => {
    expect(first('এখন আর লিখব না।', { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_PAUSE' });
  });

  it('treats "এই পর্যন্ত থাক" as a pause', () => {
    expect(first('এই পর্যন্ত থাক।', { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_PAUSE' });
  });

  it('resumes from "এবার আবার শুরু করি" when paused', () => {
    expect(first('এবার আবার শুরু করি।', { writingState: 'PAUSED' })).toEqual({ kind: 'WRITING_RESUME' });
  });

  it('continues (not resumes) from "এবার পরের ধাপে যাই" while writing', () => {
    expect(first('এবার পরের ধাপে যাই।', { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_CONTINUE' });
  });

  it('resumes from the same phrase while paused', () => {
    expect(first('এবার পরের ধাপে যাই।', { writingState: 'PAUSED' })).toEqual({ kind: 'WRITING_RESUME' });
  });

  it('finishes from "লেখা শেষ করলাম"', () => {
    expect(first('লেখা শেষ করলাম।', { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_STOP' });
  });

  it('does not confuse "শেষের লাইনটা" with finishing', () => {
    expect(first('শেষের লাইনটা ভুল হয়েছে, বাদ দিলাম।', { writingState: 'WRITING', hasBoardContent: true })).toEqual({
      kind: 'ERASE_LAST_LINE',
    });
  });
});

describe('erasing and correction', () => {
  it('erases a referenced label', () => {
    expect(first('ABC মুছে দাও।', { hasBoardContent: true })).toEqual({ kind: 'ERASE_REFERENCED', query: 'ABC' });
  });

  it('treats "ভুলটা ঠিক করে নিলাম" as a correction', () => {
    expect(first('ভুলটা ঠিক করে নিলাম।', { writingState: 'WRITING', hasBoardContent: true })).toEqual({ kind: 'CORRECT_LAST' });
  });

  it('undoes from "আগের লেখাটা ফিরিয়ে নিই"', () => {
    expect(first('আগের লেখাটা ফিরিয়ে নিই।', { hasBoardContent: true })).toEqual({ kind: 'UNDO' });
  });

  it('asks for confirmation instead of erasing when the board is empty', () => {
    const r = parseUtterance('এই অংশটা বাদ দিলাম।', ctx({ hasBoardContent: false }));
    expect(r.needsConfirmation).toBe(true);
  });

  it('never maps an erase phrase to "clear the board"', () => {
    const r = parseUtterance('সব মুছে ফেললাম।', ctx({ hasBoardContent: true }));
    expect(['ERASE_LAST_LINE', 'ERASE_REFERENCED']).toContain(r.actions[0].kind);
  });
});

describe('movement', () => {
  it('moves left', () => {
    expect(first('এবার একটু বাম পাশে যাই।')).toEqual({ kind: 'MOVE', direction: 'left' });
  });
  it('moves to the centre', () => {
    expect(first('এবার মাঝখানে দাঁড়াই।')).toEqual({ kind: 'MOVE', direction: 'center' });
  });
  it('faces the board', () => {
    expect(first('এবার বোর্ডের দিকে ফিরি।')).toEqual({ kind: 'MOVE', direction: 'board' });
  });
  it('faces the students', () => {
    expect(first('এবার তোমাদের দিকে তাকাই।')).toEqual({ kind: 'MOVE', direction: 'students' });
  });
  it('understands English movement', () => {
    expect(first("I'll stand on the right side.")).toEqual({ kind: 'MOVE', direction: 'right' });
  });
});

describe('English and mixed language', () => {
  it('pauses in English', () => {
    expect(first("Let's pause here.", { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_PAUSE' });
  });
  it('finishes in English', () => {
    expect(first("I'm done writing.", { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_STOP' });
  });
  it('handles a mixed-language solve', () => {
    const a = first('এই expression-টা simplify করি।', { hasBoardContent: true });
    expect(a).toMatchObject({ kind: 'MATH', op: 'simplify' });
  });
  it('handles mixed-language pausing', () => {
    expect(first('এখানে একটু pause নিই।', { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_PAUSE' });
  });
  it('switches language', () => {
    expect(first('এখন থেকে বাংলায় লেখো।')).toEqual({ kind: 'SET_LANG', lang: 'bn' });
    expect(first('Now let us use English.')).toEqual({ kind: 'SET_LANG', lang: 'en' });
  });
});

describe('context rules', () => {
  it('does not dictate when no writing task is active', () => {
    expect(first('আজকের আলোচনা শুরু করি।').kind).not.toBe('DICTATE');
  });

  it('dictates while writing', () => {
    expect(first('x স্কয়ার প্লাস ফাইভ এক্স প্লাস সিক্স', { writingState: 'WRITING' })).toMatchObject({ kind: 'DICTATE' });
  });

  it('routes a solve request to the maths engine, not to writing', () => {
    expect(first('x^2 + 5x + 6 = 0 সমাধান করি', { hasBoardContent: true })).toMatchObject({ kind: 'MATH', op: 'solve' });
  });

  it('extracts the expression from a spoken sentence', () => {
    const a = first('2x + 3 = 7 সমাধান করো', { hasBoardContent: true });
    expect(a).toMatchObject({ kind: 'MATH', op: 'solve', input: '2x + 3 = 7' });
  });

  it('reports UNKNOWN rather than inventing intent', () => {
    expect(first('আজ আবহাওয়া ভালো আছে।').kind).toBe('UNKNOWN');
  });
});

describe('both-sides algebra speech', () => {
  it('reads the acceptance phrase as a multiplying operation with operand 2', () => {
    expect(first('উভয় পাশে ২ দিয়ে গুণ করো।')).toMatchObject({ kind: 'MATH', op: 'multiply', input: '2' });
  });

  it('reads add, subtract, divide and square', () => {
    expect(first('দুই পাশে ৫ যোগ করো।')).toMatchObject({ kind: 'MATH', op: 'add', input: '5' });
    expect(first('উভয় পাশে ৩ বিয়োগ করো।')).toMatchObject({ kind: 'MATH', op: 'subtract', input: '3' });
    expect(first('উভয় পাশে ৪ দিয়ে ভাগ করো।')).toMatchObject({ kind: 'MATH', op: 'divide', input: '4' });
    expect(first('উভয় পাশে বর্গ করো।')).toMatchObject({ kind: 'MATH', op: 'square', input: null });
  });

  it('reads the English forms', () => {
    expect(first('multiply both sides by 2')).toMatchObject({ kind: 'MATH', op: 'multiply', input: '2' });
    expect(first('add 3 to both sides')).toMatchObject({ kind: 'MATH', op: 'add', input: '3' });
  });
});

describe('spoken arithmetic helpers', () => {
  it('recognises GCD and LCM without an equals sign', () => {
    expect(first('১২ আর ১৮-এর গসাগু')).toMatchObject({ kind: 'MATH', op: 'gcd', input: '12 18' });
    expect(first('৪ আর ৬ এর লসাগু')).toMatchObject({ kind: 'MATH', op: 'lcm', input: '4 6' });
  });

  it('recognises a percentage phrase', () => {
    expect(first('৮০ এর ২৫%')).toMatchObject({ kind: 'MATH', op: 'percent', input: '80 এর 25%' });
    expect(first('৮০ এর ২৫ শতাংশ')).toMatchObject({ kind: 'MATH', op: 'percent', input: '80 এর 25 শতাংশ' });
  });
});

describe('board look, notes and discussion', () => {
  it('cycles the wallpaper and the theme', () => {
    expect(first('ওয়ালপেপার বদলাও').kind).toBe('CYCLE_WALLPAPER');
    expect(first('change the wallpaper').kind).toBe('CYCLE_WALLPAPER');
    expect(first('থিম বদলাও').kind).toBe('CYCLE_BOARD_THEME');
  });

  it('reads a side note out of the sentence', () => {
    const a = first('নোট লেখো: কাল পরীক্ষা');
    expect(a).toEqual({ kind: 'NOTE', x: 560, y: 96, text: 'কাল পরীক্ষা' });
    const b = first('side note: bring the lab copy');
    expect(b.kind).toBe('NOTE');
    expect(b.kind === 'NOTE' && b.text).toBe('bring the lab copy');
  });

  it('switches between discussion and voice writing', () => {
    expect(first('আলোচনা শুরু করো').kind).toBe('DISCUSSION');
    expect(first('start discussion').kind).toBe('DISCUSSION');
    expect(first('লেখা চালু করো').kind).toBe('WRITE_MODE');
    expect(first('write mode on').kind).toBe('WRITE_MODE');
  });
});
