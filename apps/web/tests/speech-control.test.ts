import { describe, expect, it } from 'vitest';
import { isCancel, isConfirm, parseUtterance, type ParseContext } from '../src/engine/intent';
import type { Action } from '../src/engine/types';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string, over: Partial<ParseContext> = {}) => parseUtterance(text, ctx(over)).actions[0];

/** Every sentence the product spec lists for natural teacher speech, as a table. */
const phrases: Array<[string, Partial<ParseContext>, Partial<Action>]> = [
  // 7.1 writing
  ['এখন লিখছি।', {}, { kind: 'WRITING_START' }],
  ['প্রথমে সমীকরণটি লিখে নিই।', {}, { kind: 'WRITING_START' }],
  ['এবার সূত্রটি লিখি।', {}, { kind: 'WRITING_START' }],
  ['এবার পরের ধাপে যাই।', { writingState: 'WRITING' }, { kind: 'WRITING_CONTINUE' }],
  ["Let's write the equation.", {}, { kind: 'WRITING_START' }],
  // 7.2 pause
  ['এখানে একটু থামলাম।', { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  ['একটু থামি।', { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  ['এখানে একটু বিরতি নিই।', { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  ['একটু অপেক্ষা করি।', { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  ['এখন আর লিখব না।', { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  ['এই পর্যন্ত থাক।', { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  ["Let's pause here.", { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  ['Let me stop here for a moment.', { writingState: 'WRITING' }, { kind: 'WRITING_PAUSE' }],
  // 7.3 resume
  ['এবার আবার শুরু করি।', { writingState: 'PAUSED' }, { kind: 'WRITING_RESUME' }],
  ['যেখান থেকে থেমেছিলাম, সেখান থেকে শুরু করি।', { writingState: 'PAUSED' }, { kind: 'WRITING_RESUME' }],
  ['আবার লিখতে শুরু করলাম।', { writingState: 'PAUSED' }, { kind: 'WRITING_RESUME' }],
  ['এবার পরের ধাপে যাই।', { writingState: 'PAUSED' }, { kind: 'WRITING_RESUME' }],
  ["Let's continue.", { writingState: 'PAUSED' }, { kind: 'WRITING_RESUME' }],
  ['Let us start again from where we stopped.', { writingState: 'PAUSED' }, { kind: 'WRITING_RESUME' }],
  // 7.4 finish
  ['লেখা শেষ করলাম।', { writingState: 'WRITING' }, { kind: 'WRITING_STOP' }],
  ['এখানেই লেখা শেষ।', { writingState: 'WRITING' }, { kind: 'WRITING_STOP' }],
  ['আজ এই পর্যন্তই লিখলাম।', { writingState: 'WRITING' }, { kind: 'WRITING_STOP' }],
  ['এই অংশটুকু শেষ করলাম।', { writingState: 'WRITING' }, { kind: 'WRITING_STOP' }],
  ['I have finished writing.', { writingState: 'WRITING' }, { kind: 'WRITING_STOP' }],
  // 7.5 erase and correction
  ['এবার একটু সংশোধন করি।', { writingState: 'WRITING', hasBoardContent: true }, { kind: 'CORRECT_LAST' }],
  ['এই সমীকরণটা আবার লিখি।', { writingState: 'WRITING', hasBoardContent: true }, { kind: 'CORRECT_LAST' }],
  ['ভুলটা ঠিক করে নিলাম।', { writingState: 'WRITING', hasBoardContent: true }, { kind: 'CORRECT_LAST' }],
  ["Let's correct this equation.", { writingState: 'WRITING', hasBoardContent: true }, { kind: 'CORRECT_LAST' }],
  ['শেষের লাইনটা মুছে ফেললাম।', { writingState: 'WRITING', hasBoardContent: true }, { kind: 'ERASE_LAST_LINE' }],
  ['আগের লেখাটা কেটে দিলাম।', { writingState: 'WRITING', hasBoardContent: true }, { kind: 'ERASE_LAST_LINE' }],
  // 7.6 movement
  ['এবার একটু বাম পাশে যাই।', {}, { kind: 'MOVE', direction: 'left' }],
  ['ডান পাশে সরে আসি।', {}, { kind: 'MOVE', direction: 'right' }],
  ['এবার মাঝখানে দাঁড়াই।', {}, { kind: 'MOVE', direction: 'center' }],
  ['বোর্ডের এই পাশে দাঁড়াই।', {}, { kind: 'MOVE', direction: 'board' }],
  ['একটু সামনে এগিয়ে আসি।', {}, { kind: 'MOVE', direction: 'front' }],
  ['এবার বোর্ডের দিকে ফিরি।', {}, { kind: 'MOVE', direction: 'board' }],
  ['এবার তোমাদের দিকে তাকাই।', {}, { kind: 'MOVE', direction: 'students' }],
  ["Let's move to the left.", {}, { kind: 'MOVE', direction: 'left' }],
  ["Let's face the board.", {}, { kind: 'MOVE', direction: 'board' }],
];

describe('spec Part 7 — natural first-person teacher speech', () => {
  for (const [phrase, over, expected] of phrases) {
    it(`understands "${phrase}"`, () => {
      expect(first(phrase, over)).toMatchObject(expected);
    });
  }
});

describe('spec 7.7 — a keyword alone must not trigger an action', () => {
  const traps = [
    'আজ আমরা অনেক দূর এগিয়ে গেছি।',
    'সে লিখে গেছে বইটা।',
    'বৃষ্টির কারণে ক্লাস থামিয়ে দিয়েছিল।',
    'আজকের আবহাওয়া বেশ ভালো আছে।',
  ];
  for (const phrase of traps) {
    it(`does not act on "${phrase}"`, () => {
      const action = first(phrase, { writingState: 'IDLE', hasBoardContent: true });
      expect(['UNKNOWN', 'TEACH']).toContain(action.kind);
    });
  }

  it('A নেgated writing sentence is a pause, never a start', () => {
    expect(first('আজ আর লিখি না।', { writingState: 'WRITING' })).toEqual({ kind: 'WRITING_PAUSE' });
  });
});

describe('spec Part 8 — explanation vs dictation vs action', () => {
  it('classifies an operation as an action', () => {
    expect(parseUtterance('এখন লিখছি।', ctx()).speech).toBe('action');
  });

  it('classifies board content as dictation', () => {
    expect(parseUtterance('x^2 + 5x + 6 = 0', ctx({ writingState: 'WRITING' })).speech).toBe('dictation');
  });

  it('does not write an explanation when dictation mode is off', () => {
    const r = parseUtterance('এখন আমরা দেখতে পাচ্ছি দুই পাশে দুই যোগ করলে সমীকরণ ঠিক থাকে', ctx({ writingState: 'WRITING', dictation: false }));
    expect(r.speech).toBe('explanation');
    expect(r.actions[0]).toMatchObject({ kind: 'TEACH' });
  });

  it('still writes when the teacher names the board explicitly', () => {
    const r = parseUtterance('বোর্ডে লেখো: x + 2 = 5', ctx({ writingState: 'PAUSED', dictation: false }));
    expect(r.speech).toBe('dictation');
    expect(r.actions[0]).toMatchObject({ kind: 'DICTATE', text: 'x + 2 = 5' });
  });

  it('never writes a question put to the class, even in dictation mode', () => {
    const r = parseUtterance('তোমরা কি বুঝেছ?', ctx({ writingState: 'WRITING', dictation: true }));
    expect(r.actions[0]).toMatchObject({ kind: 'TEACH' });
    expect(r.speech).toBe('explanation');
  });

  it('switches dictation mode by voice', () => {
    expect(first('শুধু বুঝিয়ে দাও।')).toEqual({ kind: 'SET_DICTATION', on: false });
    expect(first('যা বলছি তাই লেখো।')).toEqual({ kind: 'SET_DICTATION', on: true });
  });
});

describe('destructive actions ask before acting', () => {
  it('asks which line when an erase names no target', () => {
    const r = parseUtterance('এই অংশটা বাদ দিলাম।', ctx({ hasBoardContent: true, writingState: 'WRITING' }));
    expect(r.needsConfirmation).toBe(true);
    expect(r.question).toBeTruthy();
  });

  it('does not ask when the target is the last line', () => {
    const r = parseUtterance('শেষের লাইনটা মুছে ফেললাম।', ctx({ hasBoardContent: true }));
    expect(r.needsConfirmation).toBe(false);
  });

  it('recognises yes and no', () => {
    expect(isConfirm('হ্যাঁ।')).toBe(true);
    expect(isConfirm('Yes, do it.')).toBe(true);
    expect(isCancel('না।')).toBe(true);
    expect(isCancel('No, leave it.')).toBe(true);
    expect(isConfirm('x + 2 = 5')).toBe(false);
  });
});
