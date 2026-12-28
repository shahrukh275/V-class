/**
 * Curated sentence transformations for English 2nd paper (voice, narration) and Bangla 2nd paper
 * (বাচ্য, উক্তি). Only sentences in the table are transformed; anything else is refused.
 *
 * A general transformer would need a parser and a model, and would guess. The textbook items are
 * fixed, so an exact-match table is the honest offline answer.
 */

import type { GrammarEntry } from './grammar';

export interface TransformPair {
  source: string;
  target: string;
}

export const VOICE: TransformPair[] = [
  { source: 'He writes a letter.', target: 'A letter is written by him.' },
  { source: 'She is reading a book.', target: 'A book is being read by her.' },
  { source: 'They have done the work.', target: 'The work has been done by them.' },
  { source: 'The boy broke the window.', target: 'The window was broken by the boy.' },
  { source: 'We will finish the project.', target: 'The project will be finished by us.' },
  { source: 'I know him.', target: 'He is known to me.' },
  { source: 'Open the door.', target: 'Let the door be opened.' },
  { source: 'Who did this?', target: 'By whom was this done?' },
  { source: 'আমি ভাত খাই।', target: 'আমার দ্বারা ভাত খাওয়া হয়।' },
  { source: 'সে বই পড়ে।', target: 'তার দ্বারা বই পড়া হয়।' },
  { source: 'ছেলেটি ফুল তুলেছে।', target: 'ছেলেটির দ্বারা ফুল তোলা হয়েছে।' },
];

export const NARRATION: TransformPair[] = [
  { source: 'He said, "I am happy."', target: 'He said that he was happy.' },
  { source: 'She said, "I will come tomorrow."', target: 'She said that she would come the next day.' },
  { source: 'The teacher said, "The earth is round."', target: 'The teacher said that the earth is round.' },
  { source: 'He said to me, "Where do you live?"', target: 'He asked me where I lived.' },
  { source: 'He said, "Do you like tea?"', target: 'He asked if I liked tea.' },
  { source: 'Father said to me, "Be quiet."', target: 'Father told me to be quiet.' },
  { source: 'সে বলল, "আমি ভালো আছি।"', target: 'সে বলল যে সে ভালো আছে।' },
  { source: 'রহিম বলল, "আমি কাল যাব।"', target: 'রহিম বলল যে সে পরদিন যাবে।' },
  { source: 'মা বললেন, "তুমি স্কুলে যাও।"', target: 'মা বললেন যে আমি স্কুলে যাই।' },
];

function norm(sentence: string): string {
  return sentence
    .replace(/[“”"'‘’]/g, '')
    .replace(/[.,;:!?।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** `voice:He writes a letter.` / `narration:He said, "I am happy."` -> a board-ready pair. */
export function transformLookup(term: string): GrammarEntry | null {
  const match = /^(voice|narration):(.+)$/i.exec(term.trim());
  if (!match) return null;
  const kind = match[1].toLowerCase();
  const table = kind === 'voice' ? VOICE : NARRATION;
  const wanted = norm(match[2]);
  const hit = table.find((pair) => norm(pair.source) === wanted);
  if (!hit) return null;
  const body = `"${hit.source}" → "${hit.target}"`;
  return {
    key: kind === 'voice' ? 'voice change' : 'narration change',
    aliases: [],
    bn: `${body}।`,
    en: `${body}.`,
  };
}
