import { describe, expect, it } from 'vitest';
import { READ_RATES, clampRate, readableText, readObjects, speakable } from '../src/engine/read-aloud';
import { createSpeechEngine } from '../src/engine/speech';
import type { BoardObject } from '../src/engine/types';
import { Classroom } from '../src/engine/classroom';

const object = (text: string, deleted = false) =>
  ({ id: text, type: 'text', text, deleted, geometry: { x: 0, y: 0, w: 10, h: 10 }, style: {}, version: 1 }) as unknown as BoardObject;

function fakeWindow() {
  const spoken: { text: string; lang: string; rate: number }[] = [];
  const win = {
    SpeechSynthesisUtterance: class {
      lang = '';
      rate = 1;
      pitch = 1;
      volume = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    },
    speechSynthesis: {
      speak: (utterance: { text: string; lang: string; rate: number }) =>
        spoken.push({ text: utterance.text, lang: utterance.lang, rate: utterance.rate }),
      cancel: () => {},
    },
  };
  return { win, spoken };
}

describe('reading the board out loud', () => {
  it('keeps the words and the digits, and drops the LaTeX', () => {
    // the command goes, the numbers stay: `1 f = 1 v + 1 c` is at least honest about what is on the board
    expect(readableText('\\frac{1}{f} = \\frac{1}{v} + \\frac{1}{c}')).toBe('1 f = 1 v + 1 c');
    expect(readableText('আমরা জানি  f = 1.2 cm')).toBe('আমরা জানি f = 1.2 cm');
    expect(readableText('x^2 + 3x = 4')).toBe('x 2 + 3x = 4');
  });

  it('holds the speed inside a range a person can still follow', () => {
    expect(clampRate(0.1)).toBe(0.5);
    expect(clampRate(9)).toBe(1.4);
    expect(clampRate(Number.NaN)).toBe(0.8);
    expect(READ_RATES.every((rate) => clampRate(rate) === rate)).toBe(true);
  });

  it('never speaks a tombstone or an empty block', () => {
    expect(speakable([object('a'), object('b', true), object('   ')])).toHaveLength(1);
  });

  it('speaks the selection in the teacher\'s language at the chosen speed', () => {
    const { win, spoken } = fakeWindow();
    const count = readObjects([object('আমরা জানি'), object('উত্তর ১২')], 'bn', 0.65, createSpeechEngine(win as never));
    expect(count).toBe(2);
    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe('আমরা জানি. উত্তর ১২');
    expect(spoken[0].lang).toBe('bn-BD');
    expect(spoken[0].rate).toBe(0.65);
  });

  it('says nothing when the host has no voice', () => {
    expect(readObjects([object('hello')], 'en', 1, createSpeechEngine({} as never))).toBe(0);
  });

  it('reads what this classroom actually wrote', () => {
    const { win, spoken } = fakeWindow();
    const classroom = new Classroom();
    classroom.board.add({ type: 'text', text: 'প্রথম লাইন', x: 80, y: 100 });
    const spokenCount = readObjects(classroom.board.live(), 'bn', 0.8, createSpeechEngine(win as never));
    expect(spokenCount).toBe(1);
    expect(spoken[0].text).toBe('প্রথম লাইন');
  });
});
