import type { BoardObject } from './types';

/**
 * The nouns a teacher uses for board content: "গ্রাফটা মুছে দাও", "বৃত্তটা দেখাও".
 *
 * Bengali speech appends a definite suffix (টা/টি) that the object's own label does not carry, so a
 * plain substring match fails exactly when the sentence is most natural. Matching the *kind* the
 * teacher named keeps pointing and erasing working, and several objects of that kind still produce a
 * question instead of a guess (see Classroom ERASE_REFERENCED).
 */
export interface ObjectNoun {
  /** the word a teacher says, for building a query */
  word: string;
  re: RegExp;
  matches: (o: BoardObject) => boolean;
}

export const OBJECT_NOUNS: ObjectNoun[] = [
  { word: 'গ্রাফ', re: /গ্রাফ|লেখচিত্র|graph/u, matches: (o) => o.type === 'plot' },
  { word: 'ছবি', re: /ছবি|চিত্র|image|picture/iu, matches: (o) => o.type === 'image' },
  { word: 'বৃত্ত', re: /বৃত্ত|গোল|circle/u, matches: (o) => o.type === 'shape' && o.shape === 'circle' },
  { word: 'ত্রিভুজ', re: /ত্রিভুজ|triangle/u, matches: (o) => o.type === 'shape' && o.shape === 'triangle' },
  { word: 'আয়ত', re: /আয়ত|চতুর্ভুজ|rectangle|square/u, matches: (o) => o.type === 'shape' && o.shape === 'rect' },
  { word: 'তীর', re: /তীর|arrow/u, matches: (o) => o.type === 'shape' && o.shape === 'arrow' },
  { word: 'রেখা', re: /রেখা|line/u, matches: (o) => o.type === 'shape' && o.shape === 'line' },
  { word: 'সমীকরণ', re: /সমীকরণ|equation/u, matches: (o) => o.type === 'equation' },
];

export function nounOf(text: string): ObjectNoun | null {
  return OBJECT_NOUNS.find((noun) => noun.re.test(text)) ?? null;
}
