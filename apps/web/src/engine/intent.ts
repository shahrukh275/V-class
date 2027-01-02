import { looksMathematical } from './math';
import { limitFromSentence, limitInput } from './math/limits';
import { seriesFromSentence } from './math/series';
import { nounOf } from './nouns';
import { detectScience } from './science';
import { spokenMath, spokenNumbers, spokenPower } from './spoken';
import type { Action, FigureKind, Lang, ShapeKind, WritingState } from './types';

/**
 * Teacher speech is classified before anything executes (spec Part 8):
 *  - `action`      classroom operation (write start/pause/resume/stop, erase, move, maths …)
 *  - `dictation`   content that belongs on the board
 *  - `explanation` the teacher talking to the class — acknowledged, never written
 */
export type SpeechKind = 'action' | 'dictation' | 'explanation';

export interface ParseContext {
  writingState: WritingState;
  lang: Lang;
  hasBoardContent: boolean;
  lastEquation: string | null;
  hasSelection: boolean;
  /** when false the teacher is explaining and only explicit board markers write. Default true. */
  dictation?: boolean;
}

export interface ParseResult {
  actions: Action[];
  confidence: number;
  needsConfirmation: boolean;
  reason: string;
  speech: SpeechKind;
  /** the question put to the teacher when `needsConfirmation` is true */
  question?: string;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Lower-cases Latin, converts Bengali digits, strips punctuation that carries no intent. */
export function normaliseUtterance(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const idx = BN_DIGITS.indexOf(ch);
    if (idx >= 0) out += String(idx);
    else out += ch;
  }
  return out
    .toLowerCase()
    .replace(/[\u0964।॥]/g, ' ')
    .replace(/[,.!?"'`“”‘’:;()\[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const has = (text: string, ...patterns: RegExp[]) => patterns.some((p) => p.test(text));

/* ------------------------------------------------------------------ phrase sets */

const STOP =
  /(লেখা শেষ|শেষ করলাম|এখানেই লেখা শেষ|এখানেই শেষ|এই পর্যন্তই লিখলাম|আজ এই পর্যন্ত|অংশটুকু শেষ করলাম|done writing|finished writing|i(?:'m| am) done writing|writing is done|that(?:'s| is) all for (?:today|now))/u;
const PAUSE =
  /(থামলাম|থামি(?!য়|য়ে)|একটু থামি|বিরতি নিই|বিরতি|একটু অপেক্ষা|অপেক্ষা করি|আর লিখব না|এই পর্যন্ত থাক|let me pause|লিখি না|লেখব না|আর লিখি না|let me stop here|pause here|take a pause|pause)/u;
const RESUME =
  /(আবার শুরু|সেখান থেকে শুরু|যেখান থেকে থেমেছিলাম|চালিয়ে যাই|আবার লিখতে|resume|let s continue|let us continue|lets continue|pick up where|continue from|start again from|where (?:i|we) stopped)/u;
const START =
  /(লিখছি|লিখে নিই|লিখি|লেখা শুরু|লিখতে থাকি|let me write|i(?:'m| am) writing|let s write|let us write|lets write|start writing|write this)/u;
const CONTINUE = /(পরের ধাপ|পরের লাইন|পরের অংশ|এখান থেকে চালিয়ে|next step|next line|carry on)/u;
const ERASE_VERB = /(মুছ|বাদ দিলাম|বাদ দি|কেটে দিলাম|কাটি|erase|remove|delete|wipe)/u;
const LAST_MARK = /(শেষের|শেষ লাইন|আগের লাইন|আগের লেখা|শেষ লেখা|last line|latest line|previous line|last content|last thing)/u;
const UNDO = /(আনডু|undo|ফিরিয়ে আন|ফিরিয়ে নিই|আগের অবস্থায়|revert)/u;
const REDO = /(redo|রিডু)/u;
const CORRECT = /(ভুল|ঠিক করে|সংশোধন|আবার লিখি|rewrite|correct (?:that|it|this)|mistake)/u;
const MOVE_VERB = /(যাই|সরে|দাঁড়াই|এসো|আসি|ফিরি|তাকাই|move|stand|go |come |face|turn towards|walk)/u;
const LANG_BN = /(বাংলায়|বাংলা ভাষায়|in bengali|in bangla|use bengali)/u;
const LANG_EN = /(ইংরেজিতে|in english|use english)/u;
const LANG_MIXED = /(মিশ্র|mixed language|both languages)/u;

const DICTATION_OFF =
  /(শুধু বুঝিয়ে|বুঝিয়ে দাও|এখন লিখবে না|লিখবে না এখন|dictation (?:off|বন্ধ)|explanation mode|only explain|just explain)/u;
const DICTATION_ON = /(যা বলছি তাই লেখো|যা বলব তাই লেখো|dictation (?:on|চালু)|write whatever i say)/u;

/** One line at a time, on the teacher's cue. */
const STEP_OFF = /(একসাথে লিখো|একবারে লিখো|সব লিখো|write (?:it )?all|all at once|whole solution)/u;
const STEP_ON = /(ধাপে ধাপে|এক লাইন করে|একটি একটি করে|লাইন করে লিখো|line by line|step by step|one line at a time)/u;
const NEXT_LINE = /(পরের লাইন|পরবর্তী লাইন|next line|continue the solution)/u;
const BLACKBOARD = /(কালো বোর্ড|কালচে বোর্ড|black ?board)/u;
const WHITEBOARD = /(সাদা বোর্ড|white ?board)/u;

/** A teacher addressing the class: never board content. */
const ADDRESSING_CLASS = /(তোমরা|আপনারা|ছাত্রছাত্রীরা|শিক্ষার্থীরা|students|everyone|did you all|can you all)/u;
const QUESTION_TO_CLASS = /(বুঝেছ|বুঝেছো|পেরেছ|লক্ষ্য করেছ|understand|got it|clear\?)/u;
const NARRATION =
  /(আমরা|দেখতে পাচ্ছি|দেখছি|বুঝতে পারছি|মনে রাখো|লক্ষ্য কর|খেয়াল কর|as you can see|let me explain|remember that|notice that)/u;
/** Explicit request to put something on the board, whatever mode is active. */
const BOARD_MARKER = /(বোর্ডে লেখো|বোর্ডে লিখি|বোর্ডে লিখে রাখো|লিখে রাখো|write (?:this |that )?on the board|on the board\s*:)/u;

const CONFIRM = /^(?:হ্যাঁ|হা|ঠিক আছে|আচ্ছা|করো|করে ফেলো|yes|yeah|yep|ok|okay|confirm|do it|go ahead)(?:\s|$)/u;
const CANCEL = /^(?:না|নাহ|থাক|রাখো|no|nope|cancel|leave it|drop it)(?:\s|$)/u;

/** Shapes a teacher names in class, in the order that matters ("সরলরেখা" is a line, not a rect). */
const DRAW_SHAPES: Array<{ shape: ShapeKind; label: string; re: RegExp }> = [
  { shape: 'protractor', label: 'প্রোট্রাক্টর', re: /(প্রোট্রাক্টর|চাঁদা|protractor)/iu },
  { shape: 'ruler', label: 'স্কেল', re: /(স্কেল|রুলার|ruler|scale)/iu },
  { shape: 'circle', label: 'বৃত্ত', re: /(বৃত্ত|গোল|circle|round)/u },
  { shape: 'triangle', label: 'ত্রিভুজ', re: /(ত্রিভুজ|triangle)/u },
  { shape: 'square', label: 'বর্গ', re: /(বর্গ|square)/iu },
  { shape: 'rect', label: 'আয়ত', re: /(আয়ত|চতুর্ভুজ|rectangle|rect)\b/u },
  { shape: 'arrow', label: 'তীর', re: /(তীর|arrow)/u },
  { shape: 'line', label: 'রেখা', re: /(রেখা|line)/u },
];
const DRAW_VERB = /(আঁক|এঁক|draw|sketch)/u;
/** "গ্রাফটা আঁকো", "plot y = x^2 - 4": a graph is drawn from an expression, not from a shape name. */
const PLOT_NOUN = /(গ্রাফ|লেখচিত্র|graphs?|plot)/u;
const PLOT_FILLER_BN = /(গ্রাফ|লেখচিত্র|আঁকো|এঁকো|আঁকি|এর|টা|টি|এবার|এই|করো|করি|দাও|নিই|একটা|একটি)/gu;
/** Latin filler is matched on word boundaries, so "tan" never loses its "a". */
const PLOT_FILLER_EN = /\b(?:graphs?|plots?|draw|sketch|the|of|a|an|please|for|me|this|that)\b/giu;
const POINT_VERB = /(দেখাও|দেখাই|দেখাচ্ছি|দেখিয়ে|point|show (?:it|that|this))/u;

const SYSTEM =
  /(দুই সমীকরণ|দুটি সমীকরণ|দুইটি সমীকরণ|সমীকরণ ?জোড়|দুই চলক|দুই অজ্ঞাত|দুটি অজ্ঞাত|simultaneous|system of equations|two equations|pair of equations)/u;

/** Keeps commas, so "x + y = 5, x - y = 1" survives as two equations instead of one run-on. */
const SYSTEM_NOISE =
  /(সমাধান|সমীকরণ|দুই|দুটি|দুইটি|চলক|অজ্ঞাত|জোড়|solve|simultaneous|system|equations?|pair|of|kar|kori|করো|করি|কর|দাও|এবার|এই|তা|টা|টি|লিখি|লিখে|নিই|লেখা|নির্ণয়)/giu;

export function extractSystem(text: string): string | null {
  const cleaned = text
    .replace(SYSTEM_NOISE, ' ')
    .replace(/[^0-9a-z+\-*/^=,;\s]/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = cleaned
    .split(/[,;]|\band\b/u)
    .map((part) => part.trim())
    .filter((part) => part.includes('='));
  if (parts.length < 2) return null;
  // two *assignments* are not a pair of equations: `a=2, d=3` was read as a simultaneous system and answered
  // "this system solver works with x and y, not a" instead of letting the AP reader take the sentence (ADR-161).
  // A real pair shares an unknown.
  const letters = parts.map((part) => new Set(part.match(/[a-z]/giu)?.map((letter) => letter.toLowerCase()) ?? []));
  const shared = letters.some((set) => letters.every((other) => other === set || [...set].some((letter) => other.has(letter))));
  if (!shared) return null;
  // every equation is kept: a three-unknown system lost its third line here, and the solver then threw on `z` (ADR-155)
  return parts.slice(0, 3).join(', ');
}


/** Both-sides operations carry an operand ("2") or nothing ("square"); the equation comes from the board. */
const BOTH_SIDES_PATTERNS: { op: 'add' | 'subtract' | 'multiply' | 'divide' | 'square'; re: RegExp }[] = [
  {
    op: 'multiply',
    re: /(?:উভয়|দুই)\s*পাশে\s*(.{1,30}?)\s*(?:দিয়ে\s*)?গুণ(?=\s*(?:করো|করি|দাও|দে|।|$))|multiply both sides(?:\s+by)?\s+(.{1,30})/iu,
  },
  {
    op: 'add',
    re: /(?:উভয়|দুই)\s*পাশে\s*(.{1,30}?)\s*যোগ(?=\s*(?:করো|করি|দাও|দে|।|$))|add\s+(.{1,30}?)\s+to both sides/iu,
  },
  {
    op: 'subtract',
    re: /(?:উভয়|দুই)\s*পাশে\s*(.{1,30}?)\s*বিয়োগ(?=\s*(?:করো|করি|দাও|দে|।|$))|subtract\s+(.{1,30}?)\s+from both sides/iu,
  },
  {
    op: 'divide',
    re: /(?:উভয়|দুই)\s*পাশে\s*(.{1,30}?)\s*(?:দিয়ে\s*)?ভাগ(?=\s*(?:করো|করি|দাও|দে|।|$))|divide both sides(?:\s+by)?\s+(.{1,30})/iu,
  },
  {
    op: 'square',
    re: /(?:উভয়|দুই)\s*পাশে\s*বর্গ(?=\s*(?:করো|করি|দাও|দে|।|$))|square both sides/iu,
  },
];

function bothSidesAction(text: string): Extract<Action, { kind: 'MATH' }> | null {
  for (const entry of BOTH_SIDES_PATTERNS) {
    const match = text.match(entry.re);
    if (!match) continue;
    if (entry.op === 'square') return { kind: 'MATH', op: 'square', input: null };
    const rawOperand = (match[1] ?? match[2] ?? '').trim();
    if (!rawOperand) return { kind: 'MATH', op: entry.op, input: null };
    const operand = spokenMath(rawOperand).text.trim();
    return { kind: 'MATH', op: entry.op, input: operand || null };
  }
  return null;
}

const MATH = {
  limit: /(সীমা|লিমিট|\blim(?:it)?\b)/iu,
  derivative: /(অন্তরীকরণ|অবকলন|differentiate|derivative|d\s*\/\s*dx)/iu,
  integral: /(সমাকলন|যোগজ|integrate|integral|antiderivative)/iu,
  solve: /(সমাধান|solve)/u,
  simplify: /(সরল|simplify)/u,
  factor: /(উৎপাদক|factorise|factorize|factor)/u,
  expand: /(বিস্তার|expand)/u,
  evaluate: /(মান বের|হিসাব কর|evaluate|calculate)/u,
  mean: /(গড়|mean|average)/u,
  median: /(মধ্যমা|median)/u,
  mode: /(প্রচুরক|mode)/u,
  gcd: /(গসাগু|গ\.সা\.গু|gcd|gcf|hcf)/iu,
  lcm: /(লসাগু|ল\.সা\.গু|lcm)/iu,
  percent: /(শতকরা|শতাংশ|percentage|percent|%)/u,
} as const;

const MATH_NOISE =
  /(অন্তরীকরণ|অবকলন|differentiate|derivative|d\s*\/\s*dx|সমাকলন|যোগজ|integrate|integral|antiderivative|সমাধান|সরল|উৎপাদক|বিস্তার|মান বের|হিসাব|solve|simplify|factorise|factorize|factor|expand|evaluate|calculate|করো|করি|কর|দাও|এবার|এই|টা|টি|সমীকরণ|equation|গড়|mean|average|মধ্যমা|median|প্রচুরক|mode|গসাগু|গ\.সা\.গু|লসাগু|ল\.সা\.গু|gcd|gcf|hcf|lcm|percentage|percent|লিখি|লিখে|নিই|লেখা|নির্ণয়)/giu;

/** Whole-number list after removing the verb ("১২ আর ১৮-এর গসাগু"). */
function extractPercent(text: string): string | null {
  // read from the raw sentence, because the normalised one has already lost the decimal point: "০.৫ এর ২০%"
  // became "0 5 er 20%" and was refused (ADR-154)
  const stripped = spokenNumbers(text).replace(MATH_NOISE, ' ').replace(/\s+/g, ' ').trim();
  return /[0-9০-৯]/.test(stripped) ? stripped : null;
}

function extractNumberList(text: string): string | null {
  const stripped = text.replace(MATH_NOISE, ' ').replace(/[^0-9০-৯.,/ ]/g, ' ').replace(/\s+/g, ' ').trim();
  return /[0-9০-৯]/.test(stripped) ? stripped : null;
}

/** Calculus may be a bare variable ("differentiate x"), which the generic extractor rejects. */
/**
 * `x sin x` is how a board writes x·sin x, so a variable followed by a function name is multiplied out. Without
 * this the parser reads the run together as one name (`xsinx`) and refuses the line.
 */
const FUNCTION_NAMES: Record<string, string> = {
  sine: 'sin',
  cosine: 'cos',
  tangent: 'tan',
  cotangent: 'cot',
  secant: 'sec',
  cosecant: 'csc',
  logarithm: 'log',
  exponential: 'exp',
};
const FUNCTION_WORD = /\b(sinh|cosh|tanh|arcsin|arccos|arctan|sin|cos|tan|cot|sec|csc|ln|log|exp|sqrt)\b/giu;

function closeFunctions(text: string): string {
  const named = text.replace(/\b(sine|cosine|tangent|cotangent|secant|cosecant|logarithm|exponential)\b/giu, (word) =>
    FUNCTION_NAMES[word.toLowerCase()] ?? word,
  );
  return (
    named
      // `x sin x` → `x*sin x`
      .replace(new RegExp(`\\b([a-z])\\s+(${FUNCTION_WORD.source.slice(3, -4)})`, 'giu'), '$1*$2')
      // `sin x` → `sin(x)` and `cos 2x` → `cos(2x)`, but never `sin x^2` (a lookahead stops at an exponent)
      .replace(new RegExp(`\\b(${FUNCTION_WORD.source.slice(3, -4)})\\s+([a-z0-9]{1,2})(?=$|\\s)`, 'giu'), '$1($2)')
  );
}

/** The verbs that name a calculus question; they are stripped so only the expression is left. */
const CALCULUS_VERB =
  /(অন্তরীকরণ|অবকলন|সমাকলন|যোগজ|differentiate|derivative|antiderivative|integrate|integral|d\s*\/\s*dx)/giu;

/** "with respect to x", "w.r.t. t" and "এর সাপেক্ষে" name the variable, not part of the expression (ADR-157). */
const RESPECT = /\b(?:with\s+respect\s+to|with\s+regard\s+to|w\.?\s?r\.?\s?t\.?|সাপেক্ষে)\s*([a-z])?/giu;

/** A word of three letters or more that is not a function name is prose, and prose is never part of an expression. */
const LONG_WORD = /[a-z]{3,}/giu;
const KEEP_WORD = new Set([
  'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'ln', 'log', 'exp', 'sqrt', 'pi', 'sine', 'cosine', 'tangent', 'cotangent', 'secant', 'cosecant',
  'logarithm', 'exponential',
]);

/**
 * The expression a calculus sentence names. It is read from the raw sentence, not from the normalised
 * text, because normalisation drops brackets and `ln(x^2+1)` is not `ln x^2+1`.
 */
function extractCalculusExpression(raw: string): string | null {
  // a Bengali teacher says "x sin x এর যোগজ": the genitive particle is not part of the expression. It is stripped
  // here rather than in MATH_NOISE, because "৮০ এর ২৫%" needs its `এর` to read as a percentage
  const withoutVerb = spokenPower(raw)
    .replace(CALCULUS_VERB, ' ')
    .replace(RESPECT, ' ')
    .replace(MATH_NOISE, ' ')
    .replace(/(^|\s)এর(\s|$)/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const spoken = spokenMath(withoutVerb);
  const text = closeFunctions(spoken.converted ? spoken.text : withoutVerb)
    // "differentiate ln(3x+1) with respect to x" left `with respect to x` in the expression, and the reader turned
    // those letters into a product of variables: a word that is not a function name is dropped here (ADR-157)
    .replace(LONG_WORD, (word) => (KEEP_WORD.has(word.toLowerCase()) ? word : ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return /[0-9x]/i.test(text) ? text : null;
}

/** Pulls an expression out of a sentence like "2x+3=7 সমাধান করি". */
export function extractExpression(text: string): string | null {
  const stripped = spokenPower(text).replace(MATH_NOISE, ' ').replace(/\s+/g, ' ').trim();
  if (!/[0-9x]/i.test(stripped)) return null;
  if (!/[=+\-*/^%]/.test(stripped)) return null;
  return stripped;
}

/** Returns the content the teacher explicitly asked to be written, marker removed. */
export function stripBoardMarker(raw: string): string | null {
  if (!BOARD_MARKER.test(normaliseUtterance(raw))) return null;
  const idx = raw.search(/(বোর্ডে লেখো|বোর্ডে লিখি|বোর্ডে লিখে রাখো|লিখে রাখো|write (?:this |that )?on the board|on the board\s*:)/iu);
  const rest = idx >= 0 ? raw.slice(idx).replace(/^[^:]*:?/u, '') : raw;
  const trimmed = rest.replace(/^[\s:,-]+/u, '').trim();
  return spokenMath(trimmed || raw.trim()).text;
}

/**
 * The expression behind "… এর গ্রাফ আঁকো". Spoken Bengali is normalised first ("এক্স স্কোয়ার বিয়োগ
 * চার" → x^2-4); if nothing converts, the words the sentence needs are removed and the rest is used
 * when it looks like notation. Returns null when the teacher named no expression at all, so the
 * classroom asks instead of drawing an empty axes pair.
 */
/**
 * The sizes a teacher spoke for a figure: "৩, ৪, ৫" and "3 4 5" are the same list. A counting word
 * ("একটা বৃত্ত", "৩টি বাহু") is not a measurement, so it is dropped before the numbers are read.
 */
export function figureSizes(raw: string): number[] {
  const text = spokenNumbers(raw).replace(/\d\s*(?:টা|টি|টো|খানা)/gu, ' ');
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0);
}

export function extractPlotExpression(raw: string): string | null {
  const spoken = spokenMath(raw);
  if (spoken.converted && !/[\u0980-\u09FF]/u.test(spoken.text) && /[0-9a-z]/i.test(spoken.text)) return spoken.text;
  const cleaned = normaliseUtterance(raw)
    .replace(PLOT_FILLER_BN, ' ')
    .replace(PLOT_FILLER_EN, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*([=+\-*/^])\s*/g, '$1')
    .trim();
  if (!cleaned || !/[0-9a-z]/i.test(cleaned)) return null;
  if (!/[0-9]|x|y|z/i.test(cleaned)) return null;
  // "গ্রাফটা আঁকো" leaves nothing but a stray suffix: not an expression
  if (!/[0-9]|[a-z]\s*[\^+\-*/]|[\^+\-*/]\s*[a-z0-9]/i.test(cleaned)) return null;
  return cleaned;
}

export function isConfirm(raw: string): boolean {
  return CONFIRM.test(normaliseUtterance(raw));
}

export function isCancel(raw: string): boolean {
  return CANCEL.test(normaliseUtterance(raw));
}

function extractQuotedLabel(text: string): string | null {
  const quoted = /["“'‘]([^"”'’]{1,40})["”'’]/u.exec(text);
  if (quoted) return quoted[1].trim();
  // "WB-000003" is a board id the teacher may read off the activity log; "ABC" is a figure name
  const latin = /\b([A-Z]{1,6}(?:-?\d{1,6})?)\b/.exec(text);
  if (latin) return latin[1];
  return null;
}

/**
 * The object a teacher named before saying "মুছে দাও" — "3x + 4y = 12 মুছে দাও". Returns null for
 * anything vague ("সব", "the selected one"), so a destructive word never turns into a guess.
 */
function spokenTarget(raw: string): string | null {
  const text = normaliseUtterance(raw);
  const at = text.search(ERASE_VERB);
  if (at <= 0) return null;
  let target = text.slice(0, at);
  target = target.replace(/(?:লাইনটা|লাইনটি|লাইন|line|lines)\s*$/u, '');
  target = target.replace(/^(?:এই|ঐ|ওই|এখন|দয়া করে|অনুগ্রহ করে|the|this|that|please|just)\s+/u, '');
  target = target.replace(/[।,.!?\s]+$/u, '').trim();
  if (target.length < 2) return null;
  if (/^(সব|সবকিছু|সমস্ত|everything|all|board|বোর্ড)$/u.test(target)) return null;
  if (/^(?:ওটা|ওইটা|এটা|সেটা|এটাই|ওইটাই|it|this|that|this one|that one)$/u.test(target)) return null;
  if (
    /^(?:(?:এই|ঐ|ওই|সেই|প্রথম|শেষ|আগের|the|first|last|that|previous)\s*)?(?:অংশ|পার্ট|জিনিস|বিষয়|লেখা|লাইন|line|lines|part|thing|stuff|content)(?:টা|টি)?$/u.test(
      target,
    )
  ) {
    return null;
  }
  if (/(selected|selection|নির্বাচিত|সিলেক্ট|highlight)$/u.test(target)) return null;
  return target;
}

/**
 * Turns one teacher utterance into structured actions. Context decides ambiguity:
 * the same phrase can mean "continue", "resume" or "start" depending on writing state.
 */
export function parseUtterance(raw: string, ctx: ParseContext): ParseResult {
  const text = normaliseUtterance(raw);
  const dictationMode = ctx.dictation !== false;
  if (!text) return unknown(raw, 'empty utterance');

  // 1. language and dictation-mode switches are unambiguous and cheap
  if (has(text, LANG_MIXED)) return done([{ kind: 'SET_LANG', lang: 'mixed' }], 0.95, 'language switch (mixed)', 'action');
  if (has(text, LANG_EN) && !has(text, LANG_BN)) return done([{ kind: 'SET_LANG', lang: 'en' }], 0.95, 'language switch (en)', 'action');
  if (has(text, LANG_BN)) return done([{ kind: 'SET_LANG', lang: 'bn' }], 0.95, 'language switch (bn)', 'action');
  if (has(text, DICTATION_ON)) return done([{ kind: 'SET_DICTATION', on: true }], 0.9, 'dictation mode on', 'action');
  if (has(text, DICTATION_OFF)) return done([{ kind: 'SET_DICTATION', on: false }], 0.9, 'dictation mode off', 'action');
  if (has(text, STEP_ON)) return done([{ kind: 'STEP_MODE', on: true }], 0.9, 'step-by-step mode on', 'action');
  if (has(text, STEP_OFF)) return done([{ kind: 'STEP_MODE', on: false }], 0.9, 'step-by-step mode off', 'action');
  if (has(text, NEXT_LINE)) return done([{ kind: 'NEXT_LINE' }], 0.9, 'next line', 'action');
  if (has(text, BLACKBOARD)) return done([{ kind: 'SET_BOARD_THEME', theme: 'black' }], 0.9, 'blackboard', 'action');
  if (has(text, WHITEBOARD)) return done([{ kind: 'SET_BOARD_THEME', theme: 'white' }], 0.9, 'whiteboard', 'action');
  if (/(ডাস্টার|duster|রাবার|rubber)/iu.test(text)) return done([{ kind: 'SET_TOOL', tool: 'duster' }], 0.9, 'duster tool', 'action');
  if (/(হাইলাইটার|highlighter|highlight)/iu.test(text)) return done([{ kind: 'SET_TOOL', tool: 'highlighter' }], 0.9, 'highlighter tool', 'action');
  if (/(লেজার|laser|pointer)/iu.test(text)) return done([{ kind: 'SET_TOOL', tool: 'laser' }], 0.9, 'laser pointer', 'action');
  if (/(চক|chalk|হাতে লিখি|free ?hand)/iu.test(text)) return done([{ kind: 'SET_TOOL', tool: 'chalk' }], 0.9, 'chalk tool', 'action');
  if (/(থিম|theme)/iu.test(text) && /(বদল|পরের|change|next|switch|cycle)/iu.test(text)) {
    return done([{ kind: 'CYCLE_BOARD_THEME' }], 0.9, 'next board theme', 'action');
  }
  if (/(ওয়ালপেপার|wallpaper|রুল|ruled|ডট|dots|গ্রিড|grid)/iu.test(text) && /(বদল|পরের|change|next|switch|cycle|দাও|করো)/iu.test(text)) {
    return done([{ kind: 'CYCLE_WALLPAPER' }], 0.88, 'next wallpaper', 'action');
  }
  // a full board on one page: "সব দেখাও", "পুরো বোর্ড", "fit the board", "show everything"
  if (
    /(সব|পুরো|গোটা|whole|all|everything|fit)/iu.test(text) &&
    /(দেখাও|দেখান|ফিট|বসাও|fit|show)/iu.test(text) &&
    /(বোর্ড|পৃষ্ঠা|board|page|everything|সব)/iu.test(text)
  ) {
    return done([{ kind: 'FIT_BOARD' }], 0.86, 'fit the whole board on one page', 'action');
  }
  // the teacher's own appearance: "শিক্ষকের রূপ বদলাও", "teacher look", "uniform change"
  if (
    /(শিক্ষকের?\s*(রূপ|পোশাক|লুক|ড্রেস)|teacher\s*(look|outfit|dress)|uniform)/iu.test(text) &&
    /(বদল|বদলে|পরিবর্তন|পরের|change|next|switch|cycle|দাও|করো|another)/iu.test(text)
  ) {
    return done([{ kind: 'CYCLE_LOOK' }], 0.87, 'next teacher look', 'action');
  }
  // a discussion is the opposite of dictation: writing stops, the class keeps talking
  if (/(আলোচনা|discussion|গল্প|প্রশ্নোত্তর)/iu.test(text) && /(শুরু|কর|start|mode|begin|চালু|হোক)/iu.test(text)) {
    return done([{ kind: 'DISCUSSION' }], 0.88, 'discussion mode: writing off', 'action');
  }
  if (/(লেখা|লিখা|writing|write|dictation)/iu.test(text) && /(চালু|শুরু|start|mode|begin|\bon\b)/iu.test(text) && !has(text, ERASE_VERB)) {
    return done([{ kind: 'WRITE_MODE' }], 0.85, 'write mode: dictation on', 'action');
  }
  // a side note is content, so it is matched before the dictation fallback
  const noteMatch = /^(?:সাইড\s*)?(?:নোট|note|side ?note)\s*(?:লেখো|লিখো|লেখ|দাও|করো|write|add|:|-)?\s*[:\-–]?\s*(.+)$/iu.exec(text);
  if (noteMatch) {
    // the spoken note lands in the free column between the lesson and the avatar
    return done([{ kind: 'NOTE', x: 560, y: 96, text: noteMatch[1].trim() }], 0.86, 'side note', 'action');
  }
  // wiping the whole board is destructive, so it always asks first
  if (/(বোর্ড|board|স্লেট)/iu.test(text) && /(পরিষ্কার|সাফ|মুছে ফেল|clear|wipe|clean)/iu.test(text)) {
    return ask([{ kind: 'CLEAR_BOARD' }], 'বোর্ডের সব মুছে ফেলব? হ্যাঁ / না · clear the whole board? yes / no', 'clear board needs confirmation');
  }

  // 2. finishing a writing task beats pausing it
  if (has(text, STOP)) return done([{ kind: 'WRITING_STOP' }], 0.95, 'teacher finished writing', 'action');

  // 3. "erase the last line" must win over the generic correction rule,
  //    otherwise "শেষের লাইনটা ভুল হয়েছে, বাদ দিলাম" turns into a rewrite.
  if (has(text, ERASE_VERB) && has(text, LAST_MARK)) return done([{ kind: 'ERASE_LAST_LINE' }], 0.95, 'erase last line', 'action');

  // 4. corrections and history
  if (has(text, CORRECT)) {
    if (!ctx.hasBoardContent) return ask([{ kind: 'CORRECT_LAST' }], 'nothing is on the board yet — what should I correct?', 'correction intent but the board is empty');
    return done([{ kind: 'CORRECT_LAST' }], 0.9, 'teacher wants to correct the last content', 'action');
  }
  if (has(text, REDO)) return done([{ kind: 'REDO' }], 0.9, 'redo', 'action');
  if (has(text, UNDO)) return done([{ kind: 'UNDO' }], 0.9, 'undo', 'action');

  // 5. pause before resume: "এখানে একটু থামি" must not resume anything
  if (has(text, PAUSE)) {
    const alsoExplaining = /(বুঝি|বুঝিয়ে|explain|দেখাই|দেখিয়ে)/u.test(text);
    return done([{ kind: 'WRITING_PAUSE' }], alsoExplaining ? 0.8 : 0.95, alsoExplaining ? 'pause then explain' : 'teacher paused', 'action');
  }

  // 6. resume is context sensitive
  if (has(text, RESUME) || (has(text, CONTINUE) && ctx.writingState === 'PAUSED')) {
    const action: Action = ctx.writingState === 'PAUSED' ? { kind: 'WRITING_RESUME' } : { kind: 'WRITING_CONTINUE' };
    return done([action], 0.92, `resume (state=${ctx.writingState})`, 'action');
  }

  // 6b. a pair of equations is a different solve from a single equation, so it is matched first
  // the pair may arrive already as notation ("x+y=5, x-y=1") or still as Bengali words
  const pairInput = extractSystem(spokenMath(raw).text) ?? extractSystem(raw);
  if (pairInput || SYSTEM.test(text)) {
    if (pairInput) return done([{ kind: 'MATH', op: 'solve', input: pairInput }], 0.95, `simultaneous: ${pairInput}`, 'action');
    if (ctx.hasBoardContent) return done([{ kind: 'MATH', op: 'solve', input: null }], 0.85, 'simultaneous solve of the last two equations', 'action');
    return ask([{ kind: 'MATH', op: 'solve', input: null }], 'কোন দুইটি সমীকরণ সমাধান করব? / which two equations should I solve?', 'simultaneous intent but nothing on the board');
  }

  // 7. both-sides algebra before the generic maths verbs: "উভয় পাশে ২ দিয়ে গুণ করো" names an operand
  const both = bothSidesAction(text);
  if (both) return done([both], both.input ? 0.95 : 0.9, `math:${both.op} both sides`, 'action');

  // 6y. a limit before the calculus verbs and the science pack: "x^2 এর লিমিট x = 2" names a limit, and
  //     "limit ... x tends to infinity" must not be read as an evaluate
  if (MATH.limit.test(text)) {
    const question = limitFromSentence(raw);
    // only a sentence that really names a point is claimed; "এর সীমা" in ordinary prose stays prose
    if (question) {
      return done([{ kind: 'MATH', op: 'limit', input: limitInput(question) }], 0.95, 'math:limit', 'action');
    }
  }

  // 6y2. a series before the calculus verbs: "e^x এর ধারা" is an expansion, and "বিস্তার" would otherwise be read as
  //      the plain expand verb, which writes four terms in no order the teacher asked for
  if (/(series|maclaurin|taylor|ধারা|শ্রেণি)/iu.test(text)) {
    const question = seriesFromSentence(raw);
    if (question) {
      return done(
        [{ kind: 'MATH', op: 'series', input: `${question.source} to ${question.terms} terms` }],
        0.94,
        'math:series',
        'action',
      );
    }
  }

  // 6z. calculus before the science pack: "differentiate sin(2x)" is a derivative, and the higher-maths
  //     table would otherwise read the "sin 2" inside it as a standard angle
  for (const op of ['derivative', 'integral'] as const) {
    if (MATH[op].test(text)) {
      const input = extractCalculusExpression(raw);
      return done(
        [{ kind: 'MATH', op, input }],
        input ? 0.95 : 0.85,
        `math:${op}${input ? '' : ' (uses the last expression)'}`,
        'action',
      );
    }
  }

  // 7a. deterministic science (physics formula, chemical balance, glossary) before generic maths,
  //     so "calculate force m=5 a=2" is not read as a plain arithmetic evaluate
  const science = detectScience(raw);
  if (science) return done([{ kind: 'SCIENCE', op: science.op, input: science.input }], 0.9, `science:${science.op}`, 'action');

  // 7b. mathematics verbs before generic writing verbs ("সমাধান শুরু করি" is a solve)
  for (const op of Object.keys(MATH) as (keyof typeof MATH)[]) {
    if (MATH[op].test(text)) {
      const input =
        op === 'gcd' || op === 'lcm'
          ? extractNumberList(text)
          : op === 'percent'
            ? extractPercent(raw)
            : op === 'solve'
              ? // the raw sentence keeps the brackets: `(x-1)/(x+1) = 2` must not become `x-1 / x+1 = 2`,
                // which quietly answered x = 1/5 instead of x = 7/3 for `1/(x-2) = 3` (ADR-158)
                (extractSystem(raw) ?? extractCalculusExpression(raw) ?? extractCalculusExpression(text) ?? extractExpression(text))
              : op === 'derivative' || op === 'integral'
              ? extractCalculusExpression(text)
              : // the raw sentence keeps the brackets: `sin(x)^2 + cos(x)^2` must not become `sin x ^2`
                (extractCalculusExpression(raw) ?? extractExpression(text)) ?? null;
      return done([{ kind: 'MATH', op, input }], input ? 0.95 : 0.85, `math:${op}${input ? '' : ' (uses last equation)'}`, 'action');
    }
  }

  // 7a. a graph: the expression decides it, so this must beat the shape list ("রেখা" is not a plot)
  // a draw verb is required, so explaining "this graph shows…" never opens a question
  if (PLOT_NOUN.test(text) && (DRAW_VERB.test(text) || /\bplot\b/u.test(text)) && !POINT_VERB.test(text)) {
    const input = extractPlotExpression(raw);
    if (input) return done([{ kind: 'PLOT', input }], 0.92, `plot: ${input}`, 'action');
    return ask(
      [{ kind: 'PLOT', input: '' }],
      'কোন রাশির গ্রাফ আঁকব? যেমন: "এক্স স্কোয়ার বিয়োগ চার এর গ্রাফ আঁকো" / which expression should I plot?',
      'plot intent without an expression',
    );
  }

  // 7a2. a measured figure: "ত্রিভুজ আঁকো ৩, ৪, ৫" is solved exactly before it is drawn
  if (DRAW_VERB.test(text)) {
    const figureKind: FigureKind | null = /(পরাবৃত্ত|parabola)/iu.test(text)
      ? 'parabola'
      : /(অধিবৃত্ত|hyperbola)/iu.test(text)
        ? 'hyperbola'
        : /(উপবৃত্ত|ellipse)/iu.test(text)
          ? 'ellipse'
          : /(বর্গক্ষেত্র|বর্গ|square)/iu.test(text)
            ? 'square'
            : /(ত্রিভুজ|triangle)/iu.test(text)
              ? 'triangle'
              : /(আয়তক্ষেত্র|rectangle)/iu.test(text)
                ? 'rectangle'
                : /(বৃত্ত|circle)/iu.test(text)
                  ? 'circle'
                  : null;
    if (figureKind) {
      const spoken = figureSizes(raw);
      const fallback: Record<FigureKind, number[]> = {
        triangle: [3, 4, 5],
        rectangle: [4, 3],
        square: [4],
        circle: [3],
        parabola: [1],
        hyperbola: [1, 1],
        ellipse: [3, 2],
      };
      const need: Record<FigureKind, number> = {
        triangle: 3,
        rectangle: 2,
        square: 1,
        circle: 1,
        parabola: 1,
        hyperbola: 2,
        ellipse: 2,
      };
      const measured = spoken.length >= need[figureKind];
      const conic = figureKind === 'parabola' || figureKind === 'hyperbola' || figureKind === 'ellipse';
      // A plain "draw a circle" keeps the plain shape; a conic has no plain-shape fallback.
      if (measured || conic) {
        const sizes = measured ? spoken.slice(0, need[figureKind]) : fallback[figureKind];
        const unit = /(সেমি|সেন্টিমিটার|\bcm\b)/iu.test(raw) ? 'cm' : /(মিটার|metre|meter|\bm\b)/iu.test(raw) ? 'm' : '';
        return done([{ kind: 'DRAW_FIGURE', figureKind, sizes, unit }], 0.9, `figure:${figureKind}`, 'action');
      }
    }
  }

  // 7a3. a table is one movable block, not a pile of lines
  if (DRAW_VERB.test(text) && /(টেবিল|table)/iu.test(text)) {
    const sizes = figureSizes(raw);
    const rows = sizes[0] ?? 3;
    const cols = sizes[1] ?? 3;
    return done([{ kind: 'DRAW_TABLE', rows, cols }], 0.9, 'draw:table', 'action');
  }

  // 7b. drawing a figure: "একটা বৃত্ত আঁকো" builds a board object the class can point at later
  if (DRAW_VERB.test(text)) {
    const shape = DRAW_SHAPES.find((entry) => entry.re.test(text));
    if (shape) {
      // "ত্রিভুজ ABC আঁকো" names the figure, so the teacher can point at or erase "ABC" afterwards
      const label = extractQuotedLabel(raw) ?? shape.label;
      return done([{ kind: 'DRAW', shape: shape.shape, label }], 0.92, `draw:${shape.shape}`, 'action');
    }
  }

  // 7c. pointing is non-destructive, so it may fall back to the newest object
  if (POINT_VERB.test(text)) {
    if (!ctx.hasBoardContent) {
      return ask([{ kind: 'POINT', query: '' }], 'বোর্ডে এখনো কিছু নেই — কী দেখাব? / nothing on the board yet — what should I point at?', 'pointing intent but the board is empty');
    }
    const label = extractQuotedLabel(raw) ?? nounOf(text)?.word ?? null;
    return done([{ kind: 'POINT', query: label ?? '' }], 0.9, label ? `point at "${label}"` : 'point at the newest object', 'action');
  }

  // 8. erasing — a destructive action needs a target the parser can identify
  if (has(text, ERASE_VERB)) {
    if (has(text, LAST_MARK)) return done([{ kind: 'ERASE_LAST_LINE' }], 0.95, 'erase last line', 'action');
    const label = extractQuotedLabel(raw);
    if (label) return done([{ kind: 'ERASE_REFERENCED', query: label }], 0.9, `erase "${label}"`, 'action');
    if (!ctx.hasBoardContent) return ask([{ kind: 'ERASE_LAST_LINE' }], 'the board is empty — nothing to erase', 'erase intent but the board is empty');
    const spoken = spokenTarget(raw);
    if (spoken) return done([{ kind: 'ERASE_REFERENCED', query: spoken }], 0.85, `erase "${spoken}"`, 'action');
    if (ctx.hasSelection) return done([{ kind: 'ERASE_REFERENCED', query: '' }], 0.85, 'erase selection', 'action');
    return ask(
      [{ kind: 'ERASE_LAST_LINE' }],
      'কোন লাইনটা মুছব — শেষের লাইনটা? / which line should I erase: the last one?',
      'erase intent without an identifiable target',
    );
  }

  // 9. movement and rotation
  const directionish = /(বাম|ডান|মাঝখানে|পাশে|দিকে|left|right|centre|center|middle)/u.test(text);
  if (has(text, MOVE_VERB) || (directionish && /(যাই|সরে|দাঁড়াই|আসি|ফিরি|তাকাই|move|stand|face)/u.test(text))) {
    const move = detectMove(text);
    if (move) return done([{ kind: 'MOVE', direction: move }], 0.9, `move:${move}`, 'action');
    if (/(ঘুরি|ঘোরো|rotate)/u.test(text)) {
      const dir = /(বাম|left)/u.test(text) ? 'left' : 'right';
      return done([{ kind: 'ROTATE', direction: dir }], 0.85, `rotate:${dir}`, 'action');
    }
  }

  // 10. writing start / continue
  if (has(text, START)) {
    const action: Action = ctx.writingState === 'PAUSED' ? { kind: 'WRITING_RESUME' } : { kind: 'WRITING_START' };
    return done([action], 0.9, `write (state=${ctx.writingState})`, 'action');
  }
  if (has(text, CONTINUE)) return done([{ kind: 'WRITING_CONTINUE' }], 0.9, 'continue writing', 'action');

  // 11. explicit board content wins over everything that is not an operation
  const boardContent = stripBoardMarker(raw);
  if (boardContent && (ctx.writingState === 'WRITING' || ctx.writingState === 'RESUMING' || ctx.writingState === 'PAUSED')) {
    return done([{ kind: 'DICTATE', text: boardContent }], 0.9, 'explicit board dictation', 'dictation');
  }

  // 12. the teacher talking to the class is never board content
  const writingActive = ctx.writingState === 'WRITING' || ctx.writingState === 'RESUMING';
  const askingClass = QUESTION_TO_CLASS.test(text);
  const talkingToClass =
    askingClass || ADDRESSING_CLASS.test(text) || (NARRATION.test(text) && countWords(text) > 6);
  if (talkingToClass && (askingClass || !writingActive || !dictationMode)) {
    return done(
      [{ kind: 'TEACH', text: raw.trim() }],
      askingClass ? 0.85 : 0.8,
      askingClass ? 'question to the class: not written' : 'explanation: acknowledged, not written',
      'explanation',
    );
  }

  // 13. dictation only while a writing task is active
  if (writingActive) {
    // "লিখো 2x+3" dictates the content, never the verb
    const written = spokenMath(raw.replace(/^\s*(?:লিখো|লেখো|লিখ|লিখে রাখো|লিখে দাও|write|note down)\s*[:,-]?\s*/iu, ''));
    return done(
      [{ kind: 'DICTATE', text: written.text }],
      0.8,
      written.converted ? 'dictation: spoken maths written as notation' : 'dictation into the active writing task',
      'dictation',
    );
  }

  // 14. an equation typed or spoken into a box with no writing task open is still board content:
  // a teacher who types "x^2 + 5x + 6 = 0" means "write this", not "explain it" (DICTATE opens the task)
  if (looksMathematical(raw) && /[=<>≤≥]/.test(raw)) {
    return done([{ kind: 'DICTATE', text: raw.trim() }], 0.7, 'an equation written with no writing task open', 'dictation');
  }

  return unknown(raw, 'no intent matched and no writing task is active');
}

function countWords(text: string): number {
  return text.split(' ').filter(Boolean).length;
}

function done(actions: Action[], confidence: number, reason: string, speech: SpeechKind): ParseResult {
  return { actions, confidence, needsConfirmation: false, reason, speech };
}

function ask(actions: Action[], question: string, reason: string): ParseResult {
  return { actions, confidence: 0.5, needsConfirmation: true, reason, speech: 'action', question };
}

function unknown(raw: string, reason: string): ParseResult {
  return { actions: [{ kind: 'UNKNOWN', text: raw }], confidence: 0.3, needsConfirmation: false, reason, speech: 'explanation' };
}

function detectMove(text: string): Extract<Action, { kind: 'MOVE' }>['direction'] | null {
  if (/(রিসেট|reset|আগের জায়গায়)/u.test(text)) return 'reset';
  if (/(বোর্ডের দিকে|বোর্ডের(?: \S+)? পাশে|face the board|towards the board)/u.test(text)) return 'board';
  if (/(তোমাদের দিকে|ছাত্রদের দিকে|শিক্ষার্থীদের দিকে|towards the students|face the students|to the class)/u.test(text)) return 'students';
  if (/(মাঝখানে|মাঝে|center|centre|middle)/u.test(text)) return 'center';
  if (/(পেছনে|পিছনে|back|further)/u.test(text)) return 'back';
  if (/(বাম|left)/u.test(text)) return 'left';
  if (/(ডান|right)/u.test(text)) return 'right';
  if (/(উপরে|ওপরে|up)/u.test(text)) return 'up';
  if (/(নিচে|down)/u.test(text)) return 'down';
  if (/(সামনে|এগিয়ে|forward|closer)/u.test(text)) return 'front';
  return null;
}
