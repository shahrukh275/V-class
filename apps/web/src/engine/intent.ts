import type { Action, Lang, WritingState } from './types';

export interface ParseContext {
  writingState: WritingState;
  lang: Lang;
  hasBoardContent: boolean;
  lastEquation: string | null;
  hasSelection: boolean;
}

export interface ParseResult {
  actions: Action[];
  confidence: number;
  needsConfirmation: boolean;
  reason: string;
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

const STOP = /(লেখা শেষ|লেখা শেষ করলাম|শেষ করলাম|এখানেই লেখা শেষ|এই পর্যন্তই লিখলাম|অংশটুকু শেষ করলাম|done writing|finished writing|i(?:'m| am) done writing|writing is done|that(?:'s| is) all for (?:today|now))/u;
const PAUSE = /(থামলাম|থামি|একটু থাম|বিরতি|একটু অপেক্ষা|আর লিখব না|এই পর্যন্ত থাক|let me pause|let me stop here|pause|hold on|stop here)/u;
const RESUME = /(আবার শুরু|যেখান থেকে থেমেছিলাম|চালিয়ে যাই|আবার লিখতে|resume|pick up where|continue from|where (?:i|we) stopped)/u;
const START = /(লিখছি|লিখে নিই|লিখি|লেখা শুরু|লিখতে থাকি|লেখা শুরু করি|let me write|i(?:'m| am) writing|let(?:'s| us) write|start writing|write this)/u;
const CONTINUE = /(পরের ধাপ|পরের লাইন|পরের অংশ|এখান থেকে চালিয়ে|next step|next line|carry on)/u;
const ERASE_VERB = /(মুছ|বাদ দিলাম|বাদ দি|কেটে দিলাম|কাটি|erase|remove|delete|wipe)/u;
const LAST_MARK = /(শেষের|শেষ লাইন|আগের লাইন|last line|latest line|previous line)/u;
const UNDO = /(আনডু|undo|ফিরিয়ে আন|ফিরিয়ে নিই|আগের অবস্থায়|revert)/u;
const REDO = /(redo|রিডু)/u;
const CORRECT = /(ভুল|ঠিক করে|সংশোধন|আবার লিখ|rewrite|correct (?:that|it|this)|mistake)/u;
const MOVE_VERB = /(যাই|সরে|দাঁড়াই|এসো|move|stand|go |come |face|turn towards|walk)/u;
const LANG_BN = /(বাংলায়|বাংলা ভাষায়|in bengali|in bangla|use bengali)/u;
const LANG_EN = /(ইংরেজিতে|in english|use english)/u;
const LANG_MIXED = /(মিশ্র|mixed language|both languages)/u;

const MATH = {
  solve: /(সমাধান|solve)/u,
  simplify: /(সরল|simplify)/u,
  factor: /(উৎপাদক|factorise|factorize|factor)/u,
  expand: /(বিস্তার|expand)/u,
  evaluate: /(মান বের|হিসাব কর|evaluate|calculate)/u,
  mean: /(গড়|mean|average)/u,
  median: /(মধ্যমা|median)/u,
  mode: /(প্রচুরক|mode)/u,
} as const;

const MATH_NOISE =
  /(সমাধান|সরল|উৎপাদক|বিস্তার|মান বের|হিসাব|solve|simplify|factorise|factorize|factor|expand|evaluate|calculate|করো|করি|কর|দাও|এবার|এই|টা|টি|সমীকরণ|equation|গড়|mean|average|মধ্যমা|median|প্রচুরক|mode|লিখি|লিখে|নিই|লেখা)/giu;

/** Pulls an expression out of a sentence like "2x+3=7 সমাধান করি". */
export function extractExpression(text: string): string | null {
  const stripped = text.replace(MATH_NOISE, ' ').replace(/\s+/g, ' ').trim();
  if (!/[0-9x]/i.test(stripped)) return null;
  if (!/[=+\-*/^]/.test(stripped)) return null;
  return stripped;
}

function extractQuotedLabel(text: string): string | null {
  const quoted = /["“'‘]([^"”'’]{1,40})["”'’]/u.exec(text);
  if (quoted) return quoted[1].trim();
  const latin = /\b([A-Z]{1,6}\d{0,3})\b/.exec(text);
  if (latin) return latin[1];
  return null;
}

/**
 * Turns one teacher utterance into structured actions. Context decides ambiguity:
 * the same phrase can mean "continue", "resume" or "start" depending on writing state.
 */
export function parseUtterance(raw: string, ctx: ParseContext): ParseResult {
  const text = normaliseUtterance(raw);
  if (!text) return { actions: [{ kind: 'UNKNOWN', text: raw }], confidence: 0, needsConfirmation: false, reason: 'empty utterance' };

  // 1. language switching is unambiguous and cheap
  if (has(text, LANG_MIXED)) return done([{ kind: 'SET_LANG', lang: 'mixed' }], 0.95, 'language switch (mixed)');
  if (has(text, LANG_EN) && !has(text, LANG_BN)) return done([{ kind: 'SET_LANG', lang: 'en' }], 0.95, 'language switch (en)');
  if (has(text, LANG_BN)) return done([{ kind: 'SET_LANG', lang: 'bn' }], 0.95, 'language switch (bn)');

  // 2. finishing a writing task beats pausing it
  if (has(text, STOP)) return done([{ kind: 'WRITING_STOP' }], 0.95, 'teacher finished writing');

  // 3. "erase the last line" must win over the generic correction rule,
  //    otherwise "শেষের লাইনটা ভুল হয়েছে, বাদ দিলাম" turns into a rewrite.
  if (has(text, ERASE_VERB) && has(text, LAST_MARK)) return done([{ kind: 'ERASE_LAST_LINE' }], 0.95, 'erase last line');

  // 4. corrections and history
  if (has(text, CORRECT)) {
    if (!ctx.hasBoardContent) {
      return {
        actions: [{ kind: 'CORRECT_LAST' }],
        confidence: 0.4,
        needsConfirmation: true,
        reason: 'correction intent but the board is empty',
      };
    }
    return done([{ kind: 'CORRECT_LAST' }], 0.9, 'teacher wants to correct the last content');
  }
  if (has(text, REDO)) return done([{ kind: 'REDO' }], 0.9, 'redo');
  if (has(text, UNDO)) return done([{ kind: 'UNDO' }], 0.9, 'undo');

  // 5. pause before resume: "এখানে একটু থামি" must not resume anything
  if (has(text, PAUSE)) {
    const alsoExplaining = /(বুঝি|বুঝিয়ে|explain|দেখাই|দেখিয়ে)/u.test(text);
    return done([{ kind: 'WRITING_PAUSE' }], alsoExplaining ? 0.8 : 0.95, alsoExplaining ? 'pause then explain' : 'teacher paused');
  }

  // 6. resume is context sensitive
  if (has(text, RESUME) || (has(text, CONTINUE) && ctx.writingState === 'PAUSED')) {
    const action: Action = ctx.writingState === 'PAUSED' ? { kind: 'WRITING_RESUME' } : { kind: 'WRITING_CONTINUE' };
    return done([action], 0.92, `resume (state=${ctx.writingState})`);
  }

  // 7. mathematics verbs before generic writing verbs ("সমাধান শুরু করি" is a solve)
  for (const op of Object.keys(MATH) as (keyof typeof MATH)[]) {
    if (MATH[op].test(text)) {
      const input = extractExpression(text) ?? null;
      return done([{ kind: 'MATH', op, input }], input ? 0.95 : 0.85, `math:${op}${input ? '' : ' (uses last equation)'}`);
    }
  }

  // 8. erasing
  if (has(text, ERASE_VERB)) {
    if (has(text, LAST_MARK)) return done([{ kind: 'ERASE_LAST_LINE' }], 0.95, 'erase last line');
    const label = extractQuotedLabel(raw);
    if (label) return done([{ kind: 'ERASE_REFERENCED', query: label }], 0.9, `erase "${label}"`);
    if (ctx.hasSelection) return done([{ kind: 'ERASE_REFERENCED', query: '' }], 0.85, 'erase selection');
    if (!ctx.hasBoardContent) {
      return {
        actions: [{ kind: 'ERASE_LAST_LINE' }],
        confidence: 0.4,
        needsConfirmation: true,
        reason: 'erase intent but the board is empty',
      };
    }
    return done([{ kind: 'ERASE_LAST_LINE' }], 0.75, 'erase judged to mean the last line');
  }

  // 9. movement and rotation
  if (has(text, MOVE_VERB) || /(বাম|ডান|মাঝখানে|তোমাদের দিকে|বোর্ডের দিকে|left|right|centre|center|forward|back)/u.test(text)) {
    const move = detectMove(text);
    if (move) return done([{ kind: 'MOVE', direction: move }], 0.9, `move:${move}`);
    if (/(ঘুরি|ঘোরো|rotate)/u.test(text)) {
      const dir = /(বাম|left)/u.test(text) ? 'left' : 'right';
      return done([{ kind: 'ROTATE', direction: dir }], 0.85, `rotate:${dir}`);
    }
  }

  // 10. writing start / continue
  if (has(text, START)) {
    const action: Action = ctx.writingState === 'PAUSED' ? { kind: 'WRITING_RESUME' } : { kind: 'WRITING_START' };
    return done([action], 0.9, `write (state=${ctx.writingState})`);
  }
  if (has(text, CONTINUE)) return done([{ kind: 'WRITING_CONTINUE' }], 0.9, 'continue writing');

  // 11. dictation only while a writing task is active
  if (ctx.writingState === 'WRITING' || ctx.writingState === 'RESUMING') {
    return done([{ kind: 'DICTATE', text: raw.trim() }], 0.8, 'dictation into the active writing task');
  }

  return { actions: [{ kind: 'UNKNOWN', text: raw }], confidence: 0.3, needsConfirmation: false, reason: 'no intent matched and no writing task is active' };
}

function done(actions: Action[], confidence: number, reason: string): ParseResult {
  return { actions, confidence, needsConfirmation: false, reason };
}

function detectMove(text: string): Extract<Action, { kind: 'MOVE' }>['direction'] | null {
  if (/(রিসেট|reset|আগের জায়গায়)/u.test(text)) return 'reset';
  if (/(বোর্ডের দিকে|বোর্ডের পাশে|face the board|towards the board)/u.test(text)) return 'board';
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
