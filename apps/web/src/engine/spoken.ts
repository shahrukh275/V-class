/**
 * Spoken mathematics, Bengali and English.
 *
 * A teacher dictating "দুই এক্স যোগ পাঁচ সমান সাত" expects `2x + 5 = 7` on the board, not the
 * words. Conversion is guarded: the rewritten text is only used when the deterministic parser
 * accepts it, so ordinary prose that happens to contain a maths word falls back untouched.
 */
import { parseEquation, parseExpression } from './math';
import { parseTwoVar } from './math/system';

/** Bengali number words. Words are matched longest-first, so পঞ্চাশ is never eaten by পাঁচ. */
const BENGALI_NUMBERS: Array<[string, string]> = [
  ['শূন্য', '0'],
  ['এক', '1'],
  ['দুই', '2'],
  ['তিন', '3'],
  ['চার', '4'],
  ['পাঁচ', '5'],
  ['ছয়', '6'],
  ['সাত', '7'],
  ['আট', '8'],
  ['নয়', '9'],
  ['দশ', '10'],
  ['এগারো', '11'],
  ['বারো', '12'],
  ['তেরো', '13'],
  ['চৌদ্দ', '14'],
  ['পনেরো', '15'],
  ['ষোলো', '16'],
  ['সতেরো', '17'],
  ['আঠারো', '18'],
  ['উনিশ', '19'],
  ['বিশ', '20'],
  ['একুশ', '21'],
  ['বাইশ', '22'],
  ['তেইশ', '23'],
  ['চব্বিশ', '24'],
  ['পঁচিশ', '25'],
  ['ছাব্বিশ', '26'],
  ['সাতাশ', '27'],
  ['আটাশ', '28'],
  ['ঊনত্রিশ', '29'],
  ['ত্রিশ', '30'],
  ['একত্রিশ', '31'],
  ['বত্রিশ', '32'],
  ['তেত্রিশ', '33'],
  ['চৌত্রিশ', '34'],
  ['পঁয়ত্রিশ', '35'],
  ['ছত্রিশ', '36'],
  ['সাঁইত্রিশ', '37'],
  ['আটত্রিশ', '38'],
  ['ঊনচল্লিশ', '39'],
  ['চল্লিশ', '40'],
  ['একচল্লিশ', '41'],
  ['বিয়াল্লিশ', '42'],
  ['তেতাল্লিশ', '43'],
  ['চুয়াল্লিশ', '44'],
  ['পঁয়তাল্লিশ', '45'],
  ['ছেচল্লিশ', '46'],
  ['সাতচল্লিশ', '47'],
  ['আটচল্লিশ', '48'],
  ['ঊনপঞ্চাশ', '49'],
  ['পঞ্চাশ', '50'],
  ['একান্ন', '51'],
  ['বায়ান্ন', '52'],
  ['তিপ্পান্ন', '53'],
  ['চুয়ান্ন', '54'],
  ['পঞ্চান্ন', '55'],
  ['ছাপ্পান্ন', '56'],
  ['সাতান্ন', '57'],
  ['আটান্ন', '58'],
  ['ঊনষাট', '59'],
  ['ষাট', '60'],
  ['একষট্টি', '61'],
  ['বাষট্টি', '62'],
  ['তেষট্টি', '63'],
  ['চৌষট্টি', '64'],
  ['পঁয়ষট্টি', '65'],
  ['ছেষট্টি', '66'],
  ['সাতষট্টি', '67'],
  ['আটষট্টি', '68'],
  ['ঊনসত্তর', '69'],
  ['সত্তর', '70'],
  ['একাত্তর', '71'],
  ['বাহাত্তর', '72'],
  ['তিয়াত্তর', '73'],
  ['চুয়াত্তর', '74'],
  ['পঁচাত্তর', '75'],
  ['ছিয়াত্তর', '76'],
  ['সাতাত্তর', '77'],
  ['আটাত্তর', '78'],
  ['ঊনআশি', '79'],
  ['আশি', '80'],
  ['একাশি', '81'],
  ['বিরাশি', '82'],
  ['তিরাশি', '83'],
  ['চুরাশি', '84'],
  ['পঁচাশি', '85'],
  ['ছিয়াশি', '86'],
  ['সাতাশি', '87'],
  ['আটাশি', '88'],
  ['ঊননব্বই', '89'],
  ['নব্বই', '90'],
  ['একানব্বই', '91'],
  ['বিরানব্বই', '92'],
  ['তিরানব্বই', '93'],
  ['চুরানব্বই', '94'],
  ['পঁচানব্বই', '95'],
  ['ছিয়ানব্বই', '96'],
  ['সাতানব্বই', '97'],
  ['আটানব্বই', '98'],
  ['নিরানব্বই', '99'],
  ['একশ', '100'],
  ['দুইশ', '200'],
  ['তিনশ', '300'],
  ['চারশ', '400'],
  ['পাঁচশ', '500'],
  ['ছয়শ', '600'],
  ['সাতশ', '700'],
  ['আটশ', '800'],
  ['নয়শ', '900'],
  ['একহাজার', '1000'],
];

/** English number words, matched as whole words only. */
const ENGLISH_NUMBERS: Array<[string, string]> = [
  ['zero', '0'],
  ['one', '1'],
  ['two', '2'],
  ['three', '3'],
  ['four', '4'],
  ['five', '5'],
  ['six', '6'],
  ['seven', '7'],
  ['eight', '8'],
  ['nine', '9'],
  ['ten', '10'],
  ['eleven', '11'],
  ['twelve', '12'],
  ['thirteen', '13'],
  ['fourteen', '14'],
  ['fifteen', '15'],
  ['sixteen', '16'],
  ['seventeen', '17'],
  ['eighteen', '18'],
  ['nineteen', '19'],
  ['twenty', '20'],
  ['thirty', '30'],
  ['forty', '40'],
  ['fifty', '50'],
  ['sixty', '60'],
  ['seventy', '70'],
  ['eighty', '80'],
  ['ninety', '90'],
  ['hundred', '100'],
  ['thousand', '1000'],
];

const BENGALI_OPERATORS: Array<[string, string]> = [
  ['সমান হয়', ' = '],
  ['সমান', ' = '],
  ['যোগফল', ' + '],
  ['যোগ', ' + '],
  ['বিয়োগফল', ' - '],
  ['বিয়োগ', ' - '],
  ['গুণফল', ' * '],
  ['গুণ', ' * '],
  ['ভাগফল', ' / '],
  ['ভাগ', ' / '],
  ['বিভাজিত', ' / '],
  ['দশমিক', '.'],
  ['বিন্দু', '.'],
  ['স্কোয়ার', '^2'],
  ['স্কয়ার', '^2'],
  ['কিউব', '^3'],
  ['শতাংশ', '%'],
  ['বন্ধনী খোলো', ' ( '],
  ['বন্ধনী বন্ধ', ' ) '],
  ['বন্ধনী খুলি', ' ( '],
  ['বন্ধনী', ' ( '],
  ['বাই', ' / '],
  ['ইনটু', ' * '],
];

const BENGALI_VARIABLES: Array<[string, string]> = [
  ['এক্স', 'x'],
  // the Bengali recognisers' measured miss for "এক্স" (কস, একস, ইইকস); only a maths sentence reaches
  // this table, so an ordinary "কস" word is never rewritten
  ['কস', 'x'],
  ['একস', 'x'],
  ['ইকস', 'x'],
  ['ওয়াই', 'y'],
  ['জেড', 'z'],
  ['এফ', 'f'],
  ['ভি', 'v'],
  ['সি', 'c'],
  ['বি', 'b'],
  ['ডি', 'd'],
  ['জি', 'g'],
  ['এইচ', 'h'],
  ['জে', 'j'],
  ['কে', 'k'],
  ['এল', 'l'],
  ['এম', 'm'],
  ['এন', 'n'],
  ['ও', 'o'],
  ['পি', 'p'],
  ['কিউ', 'q'],
  ['আর', 'r'],
  ['এস', 's'],
  ['টি', 't'],
  ['ইউ', 'u'],
  ['ডব্লিউ', 'w'],
];

const LATIN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\b(?:equals|equal to)\b/giu, ' = '],
  [/\b(?:plus|added to)\b/giu, ' + '],
  [/\b(?:minus|subtracted from)\b/giu, ' - '],
  [/\b(?:multiplied by|times|into)\b/giu, ' * '],
  [/\b(?:divided by|over|by)\b/giu, ' / '],
  [/\b(?:open bracket|bracket open)\b/giu, ' ( '],
  [/\b(?:close bracket|bracket close)\b/giu, ' ) '],
  [/\bsquared\b/giu, '^2'],
  // "a square plus b square" is a² + b², but "area of a square with side 5" is a sentence: the word stays a word
  // when a preposition or the word `root` follows it (ADR-157)
  [/\bsquare\b(?!\s*(?:root|with|of|and|is|has|can|shape)\b)/giu, '^2'],
  [/\bcubed\b/giu, '^3'],
  [/\bef\b/giu, 'f'],
  [/\bvee\b/giu, 'v'],
  [/\bsee\b/giu, 'c'],
  [/\bbee\b/giu, 'b'],
  [/\bdee\b/giu, 'd'],
  [/\bgee\b/giu, 'g'],
  [/\baitch\b/giu, 'h'],
  [/\bjay\b/giu, 'j'],
  [/\bkay\b/giu, 'k'],
  [/\bel\b/giu, 'l'],
  [/\bem\b/giu, 'm'],
  [/\ben\b/giu, 'n'],
  [/\boh\b/giu, 'o'],
  [/\bpee\b/giu, 'p'],
  [/\b(?:cue|queue)\b/giu, 'q'],
  [/\bar\b/giu, 'r'],
  [/\bess\b/giu, 's'],
  [/\btee\b/giu, 't'],
  [/\byou\b/giu, 'u'],
  [/\b(?:double u|double you)\b/giu, 'w'],
  [/(?<![a-z])eks?(?![a-z])/giu, 'x'],
  [/(?<![a-z])why(?![a-z])/giu, 'y'],
  [/(?<![a-z])(?:zed|zee)(?![a-z])/giu, 'z'],
];

export interface SpokenMath {
  text: string;
  converted: boolean;
}

/** True when the deterministic engine accepts one equation — one unknown or a linear x/y line. */
export function parsesOne(text: string): boolean {
  try {
    parseEquation(text);
    return true;
  } catch {
    // fall through to the two-unknown reader
  }
  try {
    parseTwoVar(text);
    return true;
  } catch {
    return false;
  }
}

/** True when the deterministic engine accepts the text as an expression, equation, or a pair of them. */
export function parses(text: string): boolean {
  if (text.includes('=')) {
    const parts = text.split(/[,;]/u).map((part) => part.trim()).filter(Boolean);
    if (parts.length >= 2) return parts.every(parsesOne);
    return parsesOne(text);
  }
  try {
    parseExpression(text);
    return true;
  } catch {
    return false;
  }
}

function replaceAll(input: string, table: Array<[string, string]>): { text: string; changed: boolean } {
  let text = input;
  let changed = false;
  for (const [from, to] of table) {
    if (text.includes(from)) {
      text = text.split(from).join(to);
      changed = true;
    }
  }
  return { text, changed };
}

/**
 * One pass, longest match first. Word order must not decide the result: এক্স has to win over এক,
 * দশমিক over দশ, সমান হয় over সমান.
 */
const DICTIONARY: Array<[string, string]> = [...BENGALI_VARIABLES, ...BENGALI_OPERATORS, ...BENGALI_NUMBERS].sort(
  (a, b) => b[0].length - a[0].length,
);

function tokenise(input: string): { text: string; changed: boolean } {
  let out = '';
  let changed = false;
  let i = 0;
  while (i < input.length) {
    const hit = DICTIONARY.find(([word]) => input.startsWith(word, i));
    if (hit) {
      out += hit[1];
      i += hit[0].length;
      changed = true;
    } else {
      out += input[i];
      i += 1;
    }
  }
  return { text: out, changed };
}

/** Bengali digits and number words → ASCII digits. Used where a size is spoken, not an expression. */
export function spokenNumbers(raw: string): string {
  let out = raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  for (const [word, value] of [...BENGALI_NUMBERS].sort((a, b) => b[0].length - a[0].length)) {
    out = out.split(word).join(value);
  }
  return out;
}

const POWER_BASE = String.raw`(\([^()]*\)|[a-z](?:\w*)?(?:\([^()]*\))?|\d+(?:\.\d+)?)`;
const POWER_EXPONENT = String.raw`(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?|\([^()]*\))`;
const POWER_WORD_BN = String.raw`(?:ঘাত|পাওয়ার|পাওয়ার)`;
const POWER_WORD_EN = String.raw`(?:to\s+the\s+power(?:\s+of)?|raised\s+to(?:\s+the\s+power(?:\s+of)?)?|power)`;

/**
 * A power spoken as a word, which is how a Bengali teacher says it: "x এর ২/৩ ঘাত", "x এর পাওয়ার ২",
 * "x to the power 2", "x এর বর্গ", "x এর ঘন", "x এর বর্গমূল" → `x^(2/3)`, `x^(2)`, `x^(2)`, `x^(3)`, `sqrt(x)`.
 *
 * The base has to be a maths token in front of the word, so prose such as "বর্গক্ষেত্রের ক্ষেত্রফল" is left alone: a
 * word is only rewritten when a letter, a number or a bracket group names what is raised. Anything this function does
 * not recognise comes back untouched, and the caller still refuses an expression it cannot parse.
 */
export function spokenPower(raw: string): string {
  let out = raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  const power = (base: string, exponent: string): string => `${base}^(${exponent.replace(/\s+/g, '')})`;
  out = out.replace(new RegExp(`${POWER_BASE}\\s*এর\\s*বর্গমূল`, 'giu'), (_m, base: string) => `sqrt(${base})`);
  out = out.replace(new RegExp(`${POWER_BASE}\\s*এর\\s*বর্গ(?!মূল)`, 'giu'), (_m, base: string) => power(base, '2'));
  out = out.replace(new RegExp(`${POWER_BASE}\\s*এর\\s*ঘন`, 'giu'), (_m, base: string) => power(base, '3'));
  out = out.replace(
    new RegExp(`${POWER_BASE}\\s*এর\\s*${POWER_EXPONENT}\\s*${POWER_WORD_BN}`, 'giu'),
    (_m, base: string, exponent: string) => power(base, exponent),
  );
  // the word can also come first: "x এর পাওয়ার ২", "x এর ঘাত ৩"
  out = out.replace(
    new RegExp(`${POWER_BASE}\\s*এর\\s*${POWER_WORD_BN}\\s*${POWER_EXPONENT}`, 'giu'),
    (_m, base: string, exponent: string) => power(base, exponent),
  );
  out = out.replace(
    new RegExp(`${POWER_BASE}\\s+${POWER_WORD_EN}\\s*(?:of\\s+)?${POWER_EXPONENT}`, 'giu'),
    (_m, base: string, exponent: string) => power(base, exponent),
  );
  out = out.replace(new RegExp(`${POWER_BASE}\\s+squared\\b`, 'giu'), (_m, base: string) => power(base, '2'));
  out = out.replace(new RegExp(`${POWER_BASE}\\s+cubed\\b`, 'giu'), (_m, base: string) => power(base, '3'));
  return out;
}

export function spokenMath(raw: string): SpokenMath {
  const original = raw.trim();
  if (!original) return { text: original, converted: false };

  const words = tokenise(original);
  let out = words.text;
  let changed = words.changed;

  const english = replaceAll(out, [...ENGLISH_NUMBERS].sort((a, b) => b[0].length - a[0].length));
  out = english.text;
  changed = changed || english.changed;
  for (const [pattern, replacement] of LATIN_REPLACEMENTS) {
    if (pattern.test(out)) {
      out = out.replace(pattern, replacement);
      changed = true;
    }
  }

  if (!changed) return { text: original, converted: false };
  const compact = out
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .replace(/\s*([=+\-*/^()])\s*/g, '$1')
    .replace(/(\d)\s+([a-z])/gi, '$1$2')
    .replace(/([a-z])\s+(\d)/gi, '$1$2')
    .replace(/([a-z])\s+([a-z])/gi, '$1$2')
    .trim();

  // Trailing prose ("… সমাধান করি") must not stop the maths in front of it from being written, so the
  // longest run of maths characters that the engine accepts is the candidate.
  const runs = compact
    .split(/[^0-9a-z+\-*/^=,;.() ]+/iu)
    .map((run) => run.trim())
    .filter(Boolean);
  const candidate = runs.length ? runs.reduce((a, b) => (b.length > a.length ? b : a)) : compact;

  // Two guards: the deterministic engine must accept the notation, or the notation must be pure
  // maths symbols. Either way no word of the original sentence may survive, so prose that only
  // mentions a maths word keeps its plain text.
  // a lone number is not mathematics worth replacing a sentence with
  const hasOperator = /[=+\-*/^,;]/u.test(candidate);
  const notation = /^[0-9a-z^+\-*/=.,;()]+$/i.test(candidate);
  // a symbolic line may carry no digit at all ("f=vc/(v+c)"), so require an operator that means maths
  const mathsy = /=|\/|\^|\d/u.test(candidate) && /[a-z0-9]/i.test(candidate);
  const pureNotation = notation && mathsy;
  if (!hasOperator || (!parses(candidate) && !pureNotation)) return { text: original, converted: false };
  return { text: candidate, converted: candidate !== original };
}
