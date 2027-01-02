/**
 * Class 9 NCTB science helpers, deterministic and offline.
 *
 *  - physics: a small formula table with an explicit inverse for every target symbol, so a spoken
 *    "v বের করো, u=0, a=2, t=3" writes the formula, the substitution and the answer with its unit;
 *  - chemistry: a single-balance integer solver over the element counts, so "H2 + O2 = H2O সমান করো"
 *    writes the balanced equation;
 *  - glossary: a curated bilingual dictionary for definitions, so "কোষ কী" never invents a fact.
 *
 * Nothing here guesses. A formula the table does not own, a reaction with more than one balance, or a
 * word outside the glossary is refused with a question, never filled in by a model.
 */
import { Frac } from './math/fraction';
import type { MathOutcome, MathStep } from './math/solver';
import { grammarLookup } from './grammar';
import { transformLookup } from './transform';

export type ScienceOp = 'physics' | 'balance' | 'define' | 'molar' | 'higher' | 'chem';

export interface ScienceOutcome {
  ok: true;
  outcome: MathOutcome;
}
export interface ScienceFailure {
  ok: false;
  error: string;
  needsConfirmation?: boolean;
  question?: string;
}
export type ScienceResult = ScienceOutcome | ScienceFailure;

export interface ScienceIntent {
  op: ScienceOp;
  input: string;
}

/* ------------------------------------------------------------------ small helpers */

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Bengali digits to Latin, common operator glyphs to ASCII; case is preserved for physics symbols. */
export function scienceNormalise(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const idx = BN_DIGITS.indexOf(ch);
    out += idx >= 0 ? String(idx) : ch;
  }
  return out
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/[→⟶]/g, '=')
    .replace(/\s+/g, ' ')
    .trim();
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Number.isInteger(n)) return String(n);
  const fixed = n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return fixed === '-0' ? '0' : fixed;
}

const GREEK: Record<string, string> = { rho: '\\rho', lambda: '\\lambda', dt: '\\Delta t', pi: '\\pi' };

/** A tiny plain-text expression (v = u + a*t) to KaTeX; only the tokens this module uses. */
function plainToLatex(plain: string): string {
  let out = plain.replace(/\b(rho|lambda|dt|pi)\b/g, (_m, w: string) => GREEK[w]);
  out = out.replace(/\*/g, ' \\cdot ');
  out = out.replace(/\^(\d+)/g, '^{$1}');
  return out.replace(/\s+/g, ' ').trim();
}

/** Replace whole-word variable tokens with their values, longest key first (so `dt` beats `t`). */
function substitutePlain(plain: string, values: Record<string, string>): string {
  let out = plain;
  for (const key of Object.keys(values).sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`\\b${key}\\b`, 'g'), values[key]);
  }
  return out;
}

const have = (v: Record<string, number>, ...keys: string[]): boolean =>
  keys.every((k) => typeof v[k] === 'number' && Number.isFinite(v[k]));

const nums = (v: Record<string, number>, keys: string[]): number[] | null =>
  keys.every((k) => have(v, k)) ? keys.map((k) => v[k]) : null;

/* ------------------------------------------------------------------ physics */

interface PhysicsVar {
  key: string;
  unit: string;
  bn: string;
  en: string;
}

interface PhysicsFormula {
  id: string;
  bn: string;
  en: string;
  plain: string;
  vars: PhysicsVar[];
  keyword: RegExp;
  /** When set, the formula is only considered if the sentence matches (disambiguates shared symbols). */
  requires?: RegExp;
  solve: Record<string, (v: Record<string, number>) => number | null>;
}

const V = (key: string, unit: string, bn: string, en: string): PhysicsVar => ({ key, unit, bn, en });

export const PHYSICS_FORMULAS: PhysicsFormula[] = [
  {
    id: 'velocity',
    en: 'Velocity (v = u + at)',
    bn: 'বেগ (v = u + at)',
    plain: 'v = u + a*t',
    vars: [V('v', 'm/s', 'শেষ বেগ', 'final velocity'), V('u', 'm/s', 'আদি বেগ', 'initial velocity'), V('a', 'm/s^2', 'ত্বরণ', 'acceleration'), V('t', 's', 'সময়', 'time')],
    keyword: /(বেগ|velocity)/u,
    solve: {
      v: (x) => (nums(x, ['u', 'a', 't']) ? x.u + x.a * x.t : null),
      u: (x) => (nums(x, ['v', 'a', 't']) ? x.v - x.a * x.t : null),
      a: (x) => (nums(x, ['v', 'u', 't']) && x.t !== 0 ? (x.v - x.u) / x.t : null),
      t: (x) => (nums(x, ['v', 'u', 'a']) && x.a !== 0 ? (x.v - x.u) / x.a : null),
    },
  },
  {
    id: 'displacement',
    en: 'Displacement (s = ut + ½at²)',
    bn: 'সরণ (s = ut + ½at²)',
    plain: 's = u*t + 0.5*a*t^2',
    vars: [V('s', 'm', 'সরণ', 'displacement'), V('u', 'm/s', 'আদি বেগ', 'initial velocity'), V('a', 'm/s^2', 'ত্বরণ', 'acceleration'), V('t', 's', 'সময়', 'time')],
    keyword: /(সরণ|displacement)/u,
    solve: {
      s: (x) => (nums(x, ['u', 'a', 't']) ? x.u * x.t + 0.5 * x.a * x.t * x.t : null),
      u: (x) => (nums(x, ['s', 'a', 't']) && x.t !== 0 ? (x.s - 0.5 * x.a * x.t * x.t) / x.t : null),
      a: (x) => (nums(x, ['s', 'u', 't']) && x.t !== 0 ? (2 * (x.s - x.u * x.t)) / (x.t * x.t) : null),
      t: (x) => {
        if (!nums(x, ['s', 'u', 'a'])) return null;
        if (x.a === 0) return x.u !== 0 ? x.s / x.u : null;
        const disc = x.u * x.u + 2 * x.a * x.s;
        return disc < 0 ? null : (-x.u + Math.sqrt(disc)) / x.a;
      },
    },
  },
  {
    id: 'velocity-squared',
    en: 'Velocity relation (v² = u² + 2as)',
    bn: 'বেগ সম্পর্ক (v² = u² + 2as)',
    plain: 'v^2 = u^2 + 2*a*s',
    vars: [V('v', 'm/s', 'শেষ বেগ', 'final velocity'), V('u', 'm/s', 'আদি বেগ', 'initial velocity'), V('a', 'm/s^2', 'ত্বরণ', 'acceleration'), V('s', 'm', 'সরণ', 'displacement')],
    keyword: /(বেগ|velocity)/u,
    solve: {
      v: (x) => (nums(x, ['u', 'a', 's']) ? Math.sqrt(Math.max(0, x.u * x.u + 2 * x.a * x.s)) : null),
      u: (x) => (nums(x, ['v', 'a', 's']) ? Math.sqrt(Math.max(0, x.v * x.v - 2 * x.a * x.s)) : null),
      s: (x) => (nums(x, ['v', 'u', 'a']) && x.a !== 0 ? (x.v * x.v - x.u * x.u) / (2 * x.a) : null),
      a: (x) => (nums(x, ['v', 'u', 's']) && x.s !== 0 ? (x.v * x.v - x.u * x.u) / (2 * x.s) : null),
    },
  },
  {
    id: 'force',
    en: 'Force (F = ma)',
    bn: 'বল (F = ma)',
    plain: 'F = m*a',
    vars: [V('F', 'N', 'বল', 'force'), V('m', 'kg', 'ভর', 'mass'), V('a', 'm/s^2', 'ত্বরণ', 'acceleration')],
    keyword: /(বল|force)/u,
    solve: {
      F: (x) => (nums(x, ['m', 'a']) ? x.m * x.a : null),
      m: (x) => (nums(x, ['F', 'a']) && x.a !== 0 ? x.F / x.a : null),
      a: (x) => (nums(x, ['F', 'm']) && x.m !== 0 ? x.F / x.m : null),
    },
  },
];

PHYSICS_FORMULAS.push(
  {
    id: 'work',
    en: 'Work (W = Fs)',
    bn: 'কাজ (W = Fs)',
    plain: 'W = F*s',
    vars: [V('W', 'J', 'কাজ', 'work'), V('F', 'N', 'বল', 'force'), V('s', 'm', 'সরণ', 'displacement')],
    keyword: /(কাজ|work)/u,
    solve: {
      W: (x) => (nums(x, ['F', 's']) ? x.F * x.s : null),
      F: (x) => (nums(x, ['W', 's']) && x.s !== 0 ? x.W / x.s : null),
      s: (x) => (nums(x, ['W', 'F']) && x.F !== 0 ? x.W / x.F : null),
    },
  },
  {
    id: 'mech-power',
    en: 'Power (P = W/t)',
    bn: 'ক্ষমতা (P = W/t)',
    plain: 'P = W/t',
    vars: [V('P', 'W', 'ক্ষমতা', 'power'), V('W', 'J', 'কাজ', 'work'), V('t', 's', 'সময়', 'time')],
    keyword: /(ক্ষমতা|power)/u,
    solve: {
      P: (x) => (nums(x, ['W', 't']) && x.t !== 0 ? x.W / x.t : null),
      W: (x) => (nums(x, ['P', 't']) ? x.P * x.t : null),
      t: (x) => (nums(x, ['P', 'W']) && x.P !== 0 ? x.W / x.P : null),
    },
  },
  {
    id: 'kinetic',
    en: 'Kinetic energy (K = ½mv²)',
    bn: 'গতিশক্তি (K = ½mv²)',
    plain: 'K = 0.5*m*v^2',
    vars: [V('K', 'J', 'গতিশক্তি', 'kinetic energy'), V('m', 'kg', 'ভর', 'mass'), V('v', 'm/s', 'বেগ', 'velocity')],
    keyword: /(গতিশক্তি|kinetic)/u,
    solve: {
      K: (x) => (nums(x, ['m', 'v']) ? 0.5 * x.m * x.v * x.v : null),
      m: (x) => (nums(x, ['K', 'v']) && x.v !== 0 ? (2 * x.K) / (x.v * x.v) : null),
      v: (x) => (nums(x, ['K', 'm']) && x.m !== 0 ? Math.sqrt(Math.max(0, (2 * x.K) / x.m)) : null),
    },
  },
  {
    id: 'potential',
    en: 'Potential energy (U = mgh)',
    bn: 'বিভবশক্তি (U = mgh)',
    plain: 'U = m*g*h',
    vars: [V('U', 'J', 'বিভবশক্তি', 'potential energy'), V('m', 'kg', 'ভর', 'mass'), V('g', 'm/s^2', 'অভিকর্ষজ ত্বরণ', 'gravity'), V('h', 'm', 'উচ্চতা', 'height')],
    keyword: /(বিভবশক্তি|potential)/u,
    solve: {
      U: (x) => (nums(x, ['m', 'g', 'h']) ? x.m * x.g * x.h : null),
      m: (x) => (nums(x, ['U', 'g', 'h']) && x.g * x.h !== 0 ? x.U / (x.g * x.h) : null),
      g: (x) => (nums(x, ['U', 'm', 'h']) && x.m * x.h !== 0 ? x.U / (x.m * x.h) : null),
      h: (x) => (nums(x, ['U', 'm', 'g']) && x.m * x.g !== 0 ? x.U / (x.m * x.g) : null),
    },
  },
  {
    id: 'ohm',
    en: "Ohm's law (V = IR)",
    bn: 'ওহমের সূত্র (V = IR)',
    plain: 'V = I*R',
    vars: [V('V', 'V', 'বিভব পার্থক্য', 'potential difference'), V('I', 'A', 'তড়িৎ প্রবাহ', 'current'), V('R', 'ohm', 'রোধ', 'resistance')],
    keyword: /(ওহম|ohm|বিভব|voltage|রোধ|resistance)/u,
    solve: {
      V: (x) => (nums(x, ['I', 'R']) ? x.I * x.R : null),
      I: (x) => (nums(x, ['V', 'R']) && x.R !== 0 ? x.V / x.R : null),
      R: (x) => (nums(x, ['V', 'I']) && x.I !== 0 ? x.V / x.I : null),
    },
  },
  {
    id: 'electric-power',
    en: 'Electric power (P = VI)',
    bn: 'বৈদ্যুতিক ক্ষমতা (P = VI)',
    plain: 'P = V*I',
    vars: [V('P', 'W', 'ক্ষমতা', 'power'), V('V', 'V', 'বিভব পার্থক্য', 'potential difference'), V('I', 'A', 'তড়িৎ প্রবাহ', 'current')],
    keyword: /(বৈদ্যুতিক ক্ষমতা|electric power)/u,
    solve: {
      P: (x) => (nums(x, ['V', 'I']) ? x.V * x.I : null),
      V: (x) => (nums(x, ['P', 'I']) && x.I !== 0 ? x.P / x.I : null),
      I: (x) => (nums(x, ['P', 'V']) && x.V !== 0 ? x.P / x.V : null),
    },
  },
  {
    id: 'joule-heat',
    en: 'Joule heating (H = I²Rt)',
    bn: 'জুল তাপ (H = I²Rt)',
    plain: 'H = I^2*R*t',
    vars: [V('H', 'J', 'তাপ', 'heat'), V('I', 'A', 'তড়িৎ প্রবাহ', 'current'), V('R', 'ohm', 'রোধ', 'resistance'), V('t', 's', 'সময়', 'time')],
    keyword: /(জুল|তাপ|heat|joule)/u,
    solve: {
      H: (x) => (nums(x, ['I', 'R', 't']) ? x.I * x.I * x.R * x.t : null),
      I: (x) => (nums(x, ['H', 'R', 't']) && x.R * x.t > 0 ? Math.sqrt(x.H / (x.R * x.t)) : null),
      R: (x) => (nums(x, ['H', 'I', 't']) && x.I * x.I * x.t !== 0 ? x.H / (x.I * x.I * x.t) : null),
      t: (x) => (nums(x, ['H', 'I', 'R']) && x.I * x.I * x.R !== 0 ? x.H / (x.I * x.I * x.R) : null),
    },
  },
  {
    id: 'density',
    en: 'Density (ρ = m/V)',
    bn: 'ঘনত্ব (ρ = m/V)',
    plain: 'rho = m/V',
    vars: [V('rho', 'kg/m^3', 'ঘনত্ব', 'density'), V('m', 'kg', 'ভর', 'mass'), V('V', 'm^3', 'আয়তন', 'volume')],
    keyword: /(ঘনত্ব|density)/u,
    solve: {
      rho: (x) => (nums(x, ['m', 'V']) && x.V !== 0 ? x.m / x.V : null),
      m: (x) => (nums(x, ['rho', 'V']) ? x.rho * x.V : null),
      V: (x) => (nums(x, ['rho', 'm']) && x.rho !== 0 ? x.m / x.rho : null),
    },
  },
  {
    id: 'wave',
    en: 'Wave speed (v = fλ)',
    bn: 'তরঙ্গের বেগ (v = fλ)',
    plain: 'v = f*lambda',
    vars: [V('v', 'm/s', 'তরঙ্গের বেগ', 'wave speed'), V('f', 'Hz', 'কম্পাঙ্ক', 'frequency'), V('lambda', 'm', 'তরঙ্গদৈর্ঘ্য', 'wavelength')],
    keyword: /(তরঙ্গ|wave|কম্পাঙ্ক|frequency)/u,
    solve: {
      v: (x) => (nums(x, ['f', 'lambda']) ? x.f * x.lambda : null),
      f: (x) => (nums(x, ['v', 'lambda']) && x.lambda !== 0 ? x.v / x.lambda : null),
      lambda: (x) => (nums(x, ['v', 'f']) && x.f !== 0 ? x.v / x.f : null),
    },
  },
  {
    id: 'period',
    en: 'Period (T = 1/f)',
    bn: 'কম্পনকাল (T = 1/f)',
    plain: 'T = 1/f',
    vars: [V('T', 's', 'কম্পনকাল', 'period'), V('f', 'Hz', 'কম্পাঙ্ক', 'frequency')],
    keyword: /(কম্পনকাল|period)/u,
    solve: {
      T: (x) => (nums(x, ['f']) && x.f !== 0 ? 1 / x.f : null),
      f: (x) => (nums(x, ['T']) && x.T !== 0 ? 1 / x.T : null),
    },
  },
);

function countAssignments(raw: string): number {
  const re = /([A-Za-zρλ]+)\s*=\s*-?\d+(?:\.\d+)?/g;
  return (scienceNormalise(raw).match(re) ?? []).length;
}

const FIND_VERB = /(বের|নির্ণয়|find|calculate|compute|determine|\bকত\b)/u;
const hasPhysicsKeyword = (text: string): boolean => PHYSICS_FORMULAS.some((f) => f.keyword.test(text));

/** True only when there is a real physics intent; plain algebra is left to the maths engine. */
export function detectPhysics(text: string, raw: string): boolean {
  const squashed = text.replace(/\s+/g, '');
  const explicit = PHYSICS_FORMULAS.some((f) => squashed.includes(f.plain.replace(/\s+/g, '')));
  const given = countAssignments(raw) > 0 || countNamedValues(raw) > 0;
  const keyword = hasPhysicsKeyword(text);
  // a formula written out is a question on its own, and so is a keyword beside the values it needs — a class says
  // "বর্গের ক্ষেত্রফল বাহু ৫" with no find verb at all (ADR-157)
  if (explicit || (keyword && given)) return true;
  return FIND_VERB.test(text) && (given || keyword);
}

/**
 * A value spoken as a name and a number — "বাহু ৫", "radius 7", "side 5" — counts as a value the sentence gave, so
 * a keyword sentence with no `=` is still a question the pack can answer (ADR-157). Only the words a formula
 * already carries are counted, so an unrelated number in the sentence changes nothing.
 */
function countNamedValues(raw: string): number {
  const src = scienceNormalise(raw);
  let total = 0;
  for (const f of PHYSICS_FORMULAS) total += Object.keys(namedValues(src, f)).length;
  return total;
}

/**
 * The quantity the teacher asked for, among the vars still unassigned. `explicit` (tie-break) demands
 * a symbol or a name; the final lookup may fall back to the single unassigned variable.
 */
function scanTarget(f: PhysicsFormula, src: string, values: Record<string, number>, explicit: boolean): string | null {
  const candidates = f.vars.filter((v) => !(v.key in values));
  const lower = src.toLowerCase();
  const findWord = /(?:find|calculate|compute|determine)\s+([A-Za-zρλ]+)/i.exec(src);
  if (findWord) {
    const w = findWord[1].toLowerCase();
    const hit = candidates.find((v) => v.key.toLowerCase() === w || v.en.toLowerCase().includes(w) || v.bn === findWord[1]);
    if (hit) return hit.key;
  }
  for (const v of candidates) {
    if (new RegExp(`\\b${v.key}\\s*(?:বের|নির্ণয়|=|\\?|find|calculate)`, 'u').test(src)) return v.key;
  }
  const named = candidates.filter((v) => src.includes(v.bn) || lower.includes(v.en.toLowerCase()));
  if (named.length === 1) return named[0].key;
  if (explicit) return null;
  return candidates.length === 1 ? candidates[0].key : null;
}

/**
 * A quantity spoken as a name and a number is a value for the formula's own variable: "বাহু ৫", "side 5",
 * "ব্যাসার্ধ ৭", "length 4". Only the words the formula itself carries are read, so a stray number in a sentence
 * cannot become an input the formula never had, and `=` stays the primary form (ADR-157).
 */
function namedValues(raw: string, formula: PhysicsFormula): Record<string, number> {
  const src = raw.toLowerCase();
  const out: Record<string, number> = {};
  for (const v of formula.vars) {
    for (const word of [v.bn, v.en]) {
      if (!word) continue;
      const at = src.indexOf(word.toLowerCase());
      if (at === -1) continue;
      const after = /^\s*(?:=|:)?\s*(-?\d+(?:\.\d+)?)/u.exec(src.slice(at + word.length));
      if (after) {
        out[v.key] = Number(after[1]);
        break;
      }
    }
  }
  return out;
}

export function solvePhysics(raw: string): ScienceResult {
  const src = scienceNormalise(raw);
  const text = src.toLowerCase();
  const assignments: Record<string, number> = {};
  const re = /([A-Za-zρλ]+)\s*=\s*(-?\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const value = Number(m[2]);
    if (Number.isFinite(value)) assignments[m[1]] = value;
  }

  const squashed = text.replace(/\s+/g, '');
  let best: PhysicsFormula | null = null;
  let bestScore = 0;
  let tied: PhysicsFormula[] = [];
  for (const f of PHYSICS_FORMULAS) {
    if (f.requires && !f.requires.test(text)) continue;
    const named = namedValues(src, f);
    const covered = f.vars.filter((v) => v.key in assignments || v.key in named).length;
    let score = covered * 10;
    if (covered === f.vars.length - 1) score += 15;
    if (squashed.includes(f.plain.replace(/\s+/g, ''))) score += 200;
    if (f.keyword.test(text)) score += 25;
    if (score > bestScore) {
      bestScore = score;
      best = f;
      tied = [f];
    } else if (score === bestScore && score > 0) {
      tied.push(f);
    }
  }
  if (!best || bestScore === 0) {
    return { ok: false, error: 'this sentence names no formula the offline engine owns', needsConfirmation: true, question: 'কোন সূত্রটি ব্যবহার করব, এবং কোন রাশিটি বের করব? / which formula, and which quantity?' };
  }
  if (tied.length > 1) {
    const named = tied.filter((f) => scanTarget(f, src, assignments, true) !== null);
    if (named.length === 1) best = named[0];
    else {
      return { ok: false, error: `"${raw.trim()}" fits more than one formula`, needsConfirmation: true, question: 'কোন রাশিটি বের করব? / which quantity should I find?' };
    }
  }

  const formula = best;
  const values: Record<string, number> = {};
  const spoken = namedValues(src, formula);
  // `=` is what the teacher wrote; a name beside a number is what she said, and it never overrides the written form
  for (const v of formula.vars) if (v.key in assignments) values[v.key] = assignments[v.key];
  for (const v of formula.vars) if (!(v.key in values) && v.key in spoken) values[v.key] = spoken[v.key];

  // `d` for a displacement is how a class writes it; the work formula calls it `s`
  const aliased = new Set<string>(['d']);
  if (formula.vars.some((v) => v.key === 's') && !('s' in values) && 'd' in assignments) values.s = assignments.d;

  // A value the teacher gave that the matched formula does not use means the wrong formula was matched — answer
  // nothing. `find v u=30 f=10` used to answer T = 0.1 s by ignoring u entirely (ADR-154).
  const unused = Object.keys(assignments).filter(
    (key) => !formula.vars.some((v) => v.key === key) && !aliased.has(key),
  );
  const findWord = /(?:find|calculate|compute|determine)\s+([A-Za-zρλ]+)/i.exec(src);
  const asked = findWord ? findWord[1].toLowerCase() : null;
  const askedMissing =
    asked !== null &&
    !formula.vars.some((v) => v.key.toLowerCase() === asked || v.en.toLowerCase().includes(asked));
  if (unused.length > 0 || askedMissing) {
    const named = [...unused, ...(askedMissing && asked ? [asked] : [])].join(', ');
    return {
      ok: false,
      error: `the matched formula ${formula.plain} does not use ${named}`,
      needsConfirmation: true,
      question:
        `${named} এই সূত্রে নেই (${formula.plain}) — কোন সূত্র, আর কোন রাশি বের করব? / ` +
        `${named} is not in ${formula.plain}; which formula, and which quantity?`,
    };
  }

  const target = scanTarget(formula, src, values, true) ?? scanTarget(formula, src, values, false);
  if (!target) {
    return { ok: false, error: 'no single quantity to find', needsConfirmation: true, question: 'কোন রাশিটি বের করব? / which quantity should I find?' };
  }

  const steps: MathStep[] = [{ latex: plainToLatex(formula.plain), note: 'formula' }];
  if (formula.vars.some((v) => v.key === 'g') && target !== 'g' && !('g' in values)) {
    values.g = 9.8;
    steps.push({ latex: 'g = 9.8\\;\\text{m/s}^{2}', note: 'take g' });
  }

  const missing = formula.vars.map((v) => v.key).filter((k) => k !== target && !(k in values));
  if (missing.length > 0) {
    const names = missing.map((k) => `${k} (${formula.vars.find((v) => v.key === k)?.en ?? k})`).join(', ');
    return { ok: false, error: `missing values: ${names}`, needsConfirmation: true, question: `এর মান জানা দরকার: ${names} / I still need ${names}` };
  }

  const value = formula.solve[target](values);
  if (value === null || !Number.isFinite(value)) {
    return { ok: false, error: 'the given values do not determine this quantity' };
  }

  const solved = SOLVED[formula.id]?.[target];
  if (solved) steps.push({ latex: solved, note: 'rearranged' });
  const known: Record<string, string> = {};
  for (const k of Object.keys(values)) known[k] = fmt(values[k]);
  const solvedPlain = SOLVED_PLAIN[formula.id]?.[target];
  if (solvedPlain) {
    const substituted = substitutePlain(solvedPlain, known);
    steps.push({ latex: `${plainToLatex(target)} = ${plainToLatex(substituted)}`, note: 'substitution' });
    for (const line of reduceArithmetic(substituted).slice(1, -1)) {
      steps.push({ latex: `= ${plainToLatex(line)}`, note: 'step' });
    }
  } else {
    steps.push({ latex: plainToLatex(substitutePlain(formula.plain, known)), note: 'given values' });
  }
  const v = formula.vars.find((x) => x.key === target)!;
  const unit = v.unit ? `\\;\\text{${v.unit}}` : '';
  const resultLatex = `${plainToLatex(target)} = ${fmt(value)}${unit}`;
  return { ok: true, outcome: { op: 'physics', title: formula.en, steps, resultLatex } };
}

/* ------------------------------------------------------------------ chemistry */

/** Element counts of a formula such as H2O, Ca(OH)2 or Al2(SO4)3; null when it is not a formula. */
export function parseFormula(raw: string): Map<string, number> | null {
  const s = scienceNormalise(raw).replace(/^\d+(?:\.\d+)?\s*/, '').replace(/\s+/g, '');
  if (!s) return null;
  let i = 0;
  const readNumber = (): number => {
    let str = '';
    while (i < s.length && /[0-9]/.test(s[i])) str += s[i++];
    return str ? Number(str) : 1;
  };
  const parseSeq = (): Map<string, number> | null => {
    const out = new Map<string, number>();
    while (i < s.length && s[i] !== ')') {
      if (s[i] === '(') {
        i++;
        const inner = parseSeq();
        if (!inner || s[i] !== ')') return null;
        i++;
        const mult = readNumber();
        for (const [el, n] of inner) out.set(el, (out.get(el) ?? 0) + n * mult);
      } else {
        const el = /^([A-Z][a-z]?)/.exec(s.slice(i));
        if (!el) return null;
        i += el[0].length;
        const mult = readNumber();
        out.set(el[1], (out.get(el[1]) ?? 0) + mult);
      }
    }
    return out;
  };
  const result = parseSeq();
  if (!result || i !== s.length || result.size === 0) return null;
  return result;
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}
const lcmBig = (a: bigint, b: bigint): bigint => (a / gcdBig(a, b)) * b;

function rref(mat: Frac[][], rows: number, cols: number): { rref: Frac[][]; pivots: number[] } {
  const m = mat.map((r) => r.slice());
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < cols && row < rows; col++) {
    let sel = -1;
    for (let r = row; r < rows; r++) {
      if (!m[r][col].isZero()) {
        sel = r;
        break;
      }
    }
    if (sel === -1) continue;
    [m[row], m[sel]] = [m[sel], m[row]];
    const pivot = m[row][col];
    for (let c = 0; c < cols; c++) m[row][c] = m[row][c].div(pivot);
    for (let r = 0; r < rows; r++) {
      if (r === row) continue;
      const factor = m[r][col];
      if (factor.isZero()) continue;
      for (let c = 0; c < cols; c++) m[r][c] = m[r][c].sub(factor.mul(m[row][c]));
    }
    pivots.push(col);
    row++;
  }
  return { rref: m, pivots };
}

function integerCoefficients(vec: Frac[]): number[] | null {
  let l = 1n;
  for (const f of vec) l = lcmBig(l, f.d);
  const ints = vec.map((f) => f.n * (l / f.d));
  let g = 0n;
  for (const n of ints) g = gcdBig(g, n);
  if (g === 0n) return null;
  const out = ints.map((n) => Number(n / g));
  if (out.every((n) => n < 0)) return out.map((n) => -n);
  return out.every((n) => n > 0) ? out : null;
}

const speciesLatex = (s: string): string => `\\mathrm{${s.replace(/(\d+)/g, '_{$1}')}}`;

export function balanceEquation(raw: string): ScienceResult {
  const cleaned = scienceNormalise(raw);
  const match = cleaned.match(/[A-Za-z0-9()]+\s*(?:\+\s*[A-Za-z0-9()]+)*\s*=\s*[A-Za-z0-9()]+\s*(?:\+\s*[A-Za-z0-9()]+)*/);
  if (!match) return { ok: false, error: 'no chemical equation found (use "A + B = C")' };
  const equation = match[0];
  if (!/[A-Z]/.test(equation)) return { ok: false, error: 'no element symbols found in the equation' };

  const [left, right] = equation.split('=');
  if (!left || !right) return { ok: false, error: 'a chemical equation needs both sides of "="' };
  const leftSpecies = left.split('+').map((s) => s.trim()).filter(Boolean);
  const rightSpecies = right.split('+').map((s) => s.trim()).filter(Boolean);

  const species = [...leftSpecies, ...rightSpecies];
  const counts: Array<Map<string, number>> = [];
  for (const sp of species) {
    const parsed = parseFormula(sp);
    if (!parsed) return { ok: false, error: `"${sp}" is not a chemical formula` };
    counts.push(parsed);
  }

  const elements = Array.from(new Set(counts.flatMap((c) => Array.from(c.keys()))));
  const rows = elements.length;
  const cols = species.length;
  const matrix: Frac[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => Frac.ZERO));
  for (let s = 0; s < cols; s++) {
    const sign = s < leftSpecies.length ? 1 : -1;
    for (const [el, n] of counts[s]) {
      matrix[elements.indexOf(el)][s] = new Frac(sign * n);
    }
  }

  const { rref: reduced, pivots } = rref(matrix, rows, cols);
  const freeCols = Array.from({ length: cols }, (_, c) => c).filter((c) => !pivots.includes(c));
  if (freeCols.length === 0) return { ok: false, error: 'this equation has no non-zero balance' };
  if (freeCols.length > 1) return { ok: false, error: 'this reaction has more than one independent balance; choose the products first' };

  const free = freeCols[0];
  const vec = Array.from({ length: cols }, () => Frac.ZERO);
  vec[free] = Frac.ONE;
  pivots.forEach((pc, r) => {
    let sum = Frac.ZERO;
    for (let c = 0; c < cols; c++) {
      if (c === pc) continue;
      if (!reduced[r][c].isZero()) sum = sum.add(reduced[r][c].mul(vec[c]));
    }
    vec[pc] = sum.neg();
  });

  const coefficients = integerCoefficients(vec);
  if (!coefficients) return { ok: false, error: 'could not find all-positive integer coefficients for this reaction' };

  const side = (list: string[], offset: number): string =>
    list
      .map((sp, i) => {
        const k = coefficients[offset + i];
        return `${k === 1 ? '' : k}${speciesLatex(sp)}`;
      })
      .join(' + ');

  const balanced = `${side(leftSpecies, 0)} \\rightarrow ${side(rightSpecies, leftSpecies.length)}`;
  const original = `${leftSpecies.map(speciesLatex).join(' + ')} \\rightarrow ${rightSpecies.map(speciesLatex).join(' + ')}`;
  const steps: MathStep[] = [
    { latex: original, note: 'given reaction' },
    { latex: balanced, note: 'balanced equation' },
  ];
  return { ok: true, outcome: { op: 'balance', title: 'Chemical equation', steps, resultLatex: balanced } };
}

/* ------------------------------------------------------------------ glossary */

interface GlossaryEntry {
  key: string;
  aliases: string[];
  bn: string;
  en: string;
}

export const GLOSSARY: GlossaryEntry[] = [
  { key: 'cell', aliases: ['cell', 'কোষ'], bn: 'কোষ জীবদেহের ক্ষুদ্রতম গঠনগত ও কার্যকরী একক।', en: 'The cell is the basic structural and functional unit of life.' },
  { key: 'tissue', aliases: ['tissue', 'টিস্যু', 'কলা'], bn: 'একই ধরনের কোষের সমষ্টিকে টিস্যু বা কলা বলে।', en: 'A tissue is a group of similar cells performing a common function.' },
  { key: 'photosynthesis', aliases: ['photosynthesis', 'সালোকসংশ্লেষণ', 'সালোকসংশ্লেষ'], bn: 'সবুজ উদ্ভিদ সূর্যালোক ও ক্লোরোফিলের সাহায্যে CO₂ ও পানি থেকে শর্করা তৈরি করে; এ প্রক্রিয়াকে সালোকসংশ্লেষণ বলে।', en: 'Photosynthesis is how green plants use sunlight and chlorophyll to make glucose from carbon dioxide and water.' },
  { key: 'respiration', aliases: ['respiration', 'শ্বসন'], bn: 'কোষে খাদ্য জারিত হয়ে শক্তি উৎপন্ন করার প্রক্রিয়াকে শ্বসন বলে।', en: 'Respiration is the process by which cells oxidise food to release energy.' },
  { key: 'osmosis', aliases: ['osmosis', 'অভিস্রবণ'], bn: 'অর্ধভেদ্য পর্দার মাধ্যমে দ্রাবকের উচ্চ ঘনত্ব থেকে নিম্ন ঘনত্বের দিকে প্রবাহকে অভিস্রবণ বলে।', en: 'Osmosis is the movement of solvent through a semi-permeable membrane from higher to lower solvent concentration.' },
  { key: 'diffusion', aliases: ['diffusion', 'ব্যাপন'], bn: 'উচ্চ ঘনত্ব থেকে নিম্ন ঘনত্বের দিকে অণুর ছড়িয়ে পড়াকে ব্যাপন বলে।', en: 'Diffusion is the spreading of particles from a region of higher to lower concentration.' },
  { key: 'mitosis', aliases: ['mitosis', 'মাইটোসিস'], bn: 'একটি কোষ ভাগ হয়ে দুটি সমগুণ ক্রোমোজোমবিশিষ্ট কোষ সৃষ্টি করলে তাকে মাইটোসিস বলে।', en: 'Mitosis is cell division producing two daughter cells with the same chromosome number as the parent.' },
  { key: 'meiosis', aliases: ['meiosis', 'মায়োসিস'], bn: 'যে বিভাজনে ক্রোমোজোমের সংখ্যা অর্ধেক হয় তাকে মায়োসিস বলে।', en: 'Meiosis is cell division that halves the chromosome number to form gametes.' },
  { key: 'dna', aliases: ['dna', 'ডিএনএ'], bn: 'DNA হলো বংশগতির বাহক, ডিঅক্সিরাইবোনিউক্লিক অ্যাসিড।', en: 'DNA (deoxyribonucleic acid) carries genetic information.' },
  { key: 'enzyme', aliases: ['enzyme', 'এনজাইম'], bn: 'জৈব অনুঘটক যা জীবদেহে রাসায়নিক বিক্রিয়ার গতি বাড়ায়।', en: 'An enzyme is a biological catalyst that speeds up reactions in living cells.' },
  { key: 'acid', aliases: ['acid', 'অ্যাসিড', 'অম্ল'], bn: 'যে পদার্থ জলীয় দ্রবণে H⁺ আয়ন দেয় এবং নীল লিটমাসকে লাল করে।', en: 'An acid releases hydrogen ions (H+) in water and turns blue litmus red.' },
  { key: 'base', aliases: ['base', 'বেস', 'ক্ষার'], bn: 'যে পদার্থ জলীয় দ্রবণে OH⁻ আয়ন দেয় এবং লাল লিটমাসকে নীল করে।', en: 'A base releases hydroxide ions (OH-) in water and turns red litmus blue.' },
  { key: 'salt', aliases: ['salt', 'লবণ'], bn: 'অ্যাসিড ও ক্ষারের প্রশমনে সৃষ্ট যৌগকে লবণ বলে।', en: 'A salt is the compound formed when an acid is neutralised by a base.' },
  { key: 'ph', aliases: ['ph', 'পিএইচ'], bn: 'কোনো দ্রবণের অম্লতা বা ক্ষারত্ব পরিমাপক মাত্রা (০–১৪)।', en: 'pH is a scale (0–14) measuring how acidic or basic a solution is.' },
  { key: 'valency', aliases: ['valency', 'যোজনী'], bn: 'কোনো মৌলের একটি পরমাণু যতগুলো হাইড্রোজেন পরমাণুর সঙ্গে যুক্ত হতে পারে, তাকে তার যোজনী বলে।', en: 'Valency is the combining power of an element, i.e. how many hydrogen atoms one atom of it can bond with.' },
  { key: 'oxidation', aliases: ['oxidation', 'জারণ'], bn: 'যে বিক্রিয়ায় কোনো পদার্থ ইলেকট্রন হারায় বা অক্সিজেন যুক্ত হয়, তাকে জারণ বলে।', en: 'Oxidation is the loss of electrons, or the addition of oxygen, in a reaction.' },
  { key: 'reduction', aliases: ['reduction', 'বিজারণ'], bn: 'যে বিক্রিয়ায় কোনো পদার্থ ইলেকট্রন পায় বা হাইড্রোজেন যুক্ত হয়, তাকে বিজারণ বলে।', en: 'Reduction is the gain of electrons, or the addition of hydrogen, in a reaction.' },
  { key: 'catalyst', aliases: ['catalyst', 'অনুঘটক'], bn: 'যে পদার্থ বিক্রিয়ার গতি পরিবর্তন করে কিন্তু বিক্রিয়ায় ক্ষয় হয় না, তাকে অনুঘটক বলে।', en: 'A catalyst changes the rate of a reaction without being consumed.' },
  { key: 'mole', aliases: ['mole', 'মোল'], bn: '৬.০২২×১০²³ সংখ্যক কণার পরিমাণকে এক মোল বলে (অ্যাভোগাড্রো সংখ্যা)।', en: "One mole contains 6.022×10²³ particles (Avogadro's number)." },
  { key: 'inertia', aliases: ['inertia', 'জড়তা'], bn: 'বাহ্যিক বল প্রয়োগ না করলে বস্তু নিজের অবস্থা পরিবর্তন করতে না চাওয়ার প্রবণতাকে জড়তা বলে।', en: 'Inertia is the tendency of an object to resist a change in its state of motion unless a force acts.' },
  { key: 'force', aliases: ['force', 'বল'], bn: 'যে বাহ্যিক কারণ বস্তুর স্থিতি বা গতির পরিবর্তন ঘটায় তাকে বল বলে; একক নিউটন (N)।', en: "A force changes or tends to change an object's state of rest or motion; the SI unit is the newton (N)." },
  { key: 'velocity', aliases: ['velocity', 'বেগ'], bn: 'নির্দিষ্ট দিকে একক সময়ে সরণকে বেগ বলে; একক m/s।', en: 'Velocity is displacement per unit time in a given direction; the SI unit is m/s.' },
  { key: 'acceleration', aliases: ['acceleration', 'ত্বরণ'], bn: 'একক সময়ে বেগের পরিবর্তনের হারকে ত্বরণ বলে; একক m/s²।', en: 'Acceleration is the rate of change of velocity; the SI unit is m/s².' },
  { key: 'work', aliases: ['work', 'কাজ'], bn: 'বল প্রয়োগে বলের দিকে বস্তুর সরণ ঘটলে সম্পন্ন কাজ = বল × সরণ; একক জুল (J)।', en: 'Work is done when a force moves an object along its direction; work = force × displacement, in joules (J).' },
  { key: 'energy', aliases: ['energy', 'শক্তি'], bn: 'কাজ করার সামর্থ্যকে শক্তি বলে; একক জুল (J)।', en: 'Energy is the capacity to do work; the SI unit is the joule (J).' },
  { key: 'power', aliases: ['power', 'ক্ষমতা'], bn: 'একক সময়ে সম্পন্ন কাজের হারকে ক্ষমতা বলে; একক ওয়াট (W)।', en: 'Power is the rate of doing work; the SI unit is the watt (W).' },
  { key: 'density', aliases: ['density', 'ঘনত্ব'], bn: 'একক আয়তনের ভরকে ঘনত্ব বলে; একক kg/m³।', en: 'Density is mass per unit volume; the SI unit is kg/m³.' },
  { key: 'ohms-law', aliases: ["ohm's law", 'ohms law', 'ওহমের সূত্র', 'ওহম সূত্র'], bn: 'স্থির তাপমাত্রায় পরিবাহীর মধ্য দিয়ে প্রবাহ তার প্রান্তীয় বিভব পার্থক্যের সমানুপাতিক (V = IR)।', en: 'At constant temperature, current through a conductor is proportional to the potential difference across it (V = IR).' },
  { key: 'wave', aliases: ['wave', 'তরঙ্গ'], bn: 'যে আন্দোলন মাধ্যমের কণার মাধ্যমে শক্তি এক স্থান থেকে অন্য স্থানে নিয়ে যায় তাকে তরঙ্গ বলে।', en: 'A wave is a disturbance that transfers energy from one place to another through a medium.' },
  { key: 'frequency', aliases: ['frequency', 'কম্পাঙ্ক'], bn: 'একক সময়ে সম্পূর্ণ কম্পনের সংখ্যাকে কম্পাঙ্ক বলে; একক হার্জ (Hz)।', en: 'Frequency is the number of complete oscillations per second; the SI unit is the hertz (Hz).' },
  { key: 'refraction', aliases: ['refraction', 'প্রতিসরণ'], bn: 'আলো এক মাধ্যম থেকে অন্য মাধ্যমে তির্যকভাবে গেলে দিক পরিবর্তন করে; এ ঘটনাকে প্রতিসরণ বলে।', en: 'Refraction is the bending of light as it passes obliquely from one medium into another.' },
  { key: 'ratio', aliases: ['ratio', 'অনুপাত'], bn: 'দুটি সমজাতীয় রাশির তুলনাকে অনুপাত বলে।', en: 'A ratio compares two quantities of the same kind.' },
  { key: 'proportion', aliases: ['proportion', 'সমানুপাত'], bn: 'দুটি অনুপাত সমান হলে তাকে সমানুপাত বলে।', en: 'A proportion is an equality of two ratios.' },
  { key: 'percentage', aliases: ['percentage', 'শতকরা'], bn: 'কোনো রাশিকে ১০০-এর ভগ্নাংশ হিসেবে প্রকাশ করাকে শতকরা বলে।', en: 'Percentage expresses a quantity as a fraction of 100.' },
  { key: 'polynomial', aliases: ['polynomial', 'বহুপদী', 'বহুপদ'], bn: 'এক বা একাধিক পদবিশিষ্ট বীজগাণিতিক রাশি, যেখানে চলকের ঘাত অঋণাত্মক পূর্ণসংখ্যা।', en: 'A polynomial is an algebraic expression with non-negative integer powers of the variable.' },
  { key: 'quadratic', aliases: ['quadratic equation', 'দ্বিঘাত সমীকরণ'], bn: 'ax²+bx+c=0 (a≠0) আকারের সমীকরণকে দ্বিঘাত সমীকরণ বলে।', en: 'A quadratic equation has the form ax²+bx+c=0 with a≠0.' },
  { key: 'discriminant', aliases: ['discriminant', 'নিশ্চায়ক'], bn: 'দ্বিঘাত সমীকরণ ax²+bx+c=0-এ Δ=b²−4ac-কে নিশ্চায়ক বলে; এর চিহ্নে মূলের প্রকৃতি বোঝা যায়।', en: 'In ax²+bx+c=0, the discriminant Δ=b²−4ac tells the nature of the roots.' },
  { key: 'logarithm', aliases: ['logarithm', 'লগারিদম'], bn: 'যদি aˣ=b হয়, তবে x=logₐb; এখানে x-কে b-এর a-ভিত্তিক লগারিদম বলে।', en: 'If aˣ=b then x=logₐb, the logarithm of b to base a.' },
  { key: 'arithmetic-progression', aliases: ['arithmetic progression', 'সমান্তর ধারা', 'ap'], bn: 'যে ধারায় পরপর পদগুলোর পার্থক্য ধ্রুবক থাকে তাকে সমান্তর ধারা বলে।', en: 'An arithmetic progression is a sequence with a constant difference between consecutive terms.' },
  { key: 'set', aliases: ['set', 'সেট'], bn: 'সুনির্দিষ্ট ও সুচিহ্নিত বস্তুর সমাবেশকে সেট বলে।', en: 'A set is a well-defined collection of distinct objects.' },
  { key: 'function', aliases: ['function', 'ফাংশন'], bn: 'এক সেটের প্রতিটি উপাদানকে অন্য সেটের ঠিক একটি উপাদানের সঙ্গে যুক্ত করার নিয়মকে ফাংশন বলে।', en: 'A function assigns each element of one set exactly one element of another.' },
  { key: 'trigonometry', aliases: ['trigonometry', 'ত্রিকোণমিতি'], bn: 'ত্রিভুজের বাহু ও কোণের সম্পর্ক নিয়ে যে শাখা আলোচনা করে।', en: 'Trigonometry studies the relationships between the sides and angles of triangles.' },
  { key: 'noun', aliases: ['noun', 'বিশেষ্য'], bn: 'কোনো ব্যক্তি, বস্তু, স্থান বা ভাবের নাম বোঝায় যে শব্দ।', en: 'A noun names a person, place, thing or idea.' },
  { key: 'verb', aliases: ['verb', 'ক্রিয়া'], bn: 'কোনো কাজ, অবস্থা বা ঘটনা বোঝায় যে শব্দ।', en: 'A verb expresses an action, occurrence or state of being.' },
  { key: 'adjective', aliases: ['adjective', 'বিশেষণ'], bn: 'বিশেষ্য বা সর্বনামের দোষ, গুণ বা অবস্থা বর্ণনা করে যে শব্দ।', en: 'An adjective describes or modifies a noun or pronoun.' },
  { key: 'adverb', aliases: ['adverb', 'ক্রিয়া বিশেষণ'], bn: 'ক্রিয়া, বিশেষণ বা অন্য ক্রিয়া-বিশেষণের ধরন বর্ণনা করে যে শব্দ।', en: 'An adverb modifies a verb, an adjective or another adverb.' },
  { key: 'simile', aliases: ['simile', 'উপমা'], bn: 'like/as দিয়ে দুই ভিন্ন জিনিসের সরাসরি তুলনা।', en: "A simile compares two different things directly using 'like' or 'as'." },
  { key: 'metaphor', aliases: ['metaphor', 'রূপক'], bn: 'like/as ছাড়া এক জিনিসকে অন্য জিনিস বলে দেখানো।', en: "A metaphor states one thing is another without using 'like' or 'as'." },
  { key: 'personification', aliases: ['personification', 'ব্যক্তি-আরোপ'], bn: 'নির্জীব বস্তু বা ভাবকে মানুষের গুণ দিয়ে বর্ণনা করা।', en: 'Personification gives human qualities to non-human things or ideas.' },
  { key: 'active-voice', aliases: ['active voice', 'কর্তৃবাচ্য'], bn: 'যেখানে subject নিজেই কাজটি করে।', en: 'In the active voice, the subject performs the action.' },
  { key: 'passive-voice', aliases: ['passive voice', 'কর্মবাচ্য'], bn: 'যেখানে subject-এর ওপর কাজটি করা হয়।', en: 'In the passive voice, the subject receives the action.' },
  { key: 'tense', aliases: ['tense', 'কাল'], bn: 'ক্রিয়া কখন ঘটেছে তা যে রূপভেদে বোঝায়।', en: 'Tense shows the time of an action.' },
  { key: 'bakya', aliases: ['বাক্য', 'sentence'], bn: 'পরস্পর সম্পর্কযুক্ত শব্দসমষ্টি যা সম্পূর্ণ অর্থ প্রকাশ করে।', en: 'A sentence is a group of related words expressing a complete thought.' },
  { key: 'karok', aliases: ['কারক'], bn: 'বাক্যে ক্রিয়ার সঙ্গে বিশেষ্যের সম্পর্ককে কারক বলে।', en: 'Karaka is the relation of a noun to the verb in a sentence.' },
  { key: 'samas', aliases: ['সমাস'], bn: 'একাধিক পদের এক পদে মিলনের প্রক্রিয়াকে সমাস বলে।', en: 'Samas is the process of combining several words into one compound word.' },
  { key: 'sandhi', aliases: ['সন্ধি'], bn: 'দুটি ধ্বনি বা পদের মিলনকে সন্ধি বলে।', en: 'Sandhi is the joining of two sounds or words.' },
  { key: 'uposorgo', aliases: ['উপসর্গ'], bn: 'যে অব্যয় শব্দের আগে যুক্ত হয়ে অর্থ পরিবর্তন করে।', en: 'An upasarga (prefix) is a particle added before a word that changes its meaning.' },
  { key: 'prottoy', aliases: ['প্রত্যয়'], bn: 'যে অংশ শব্দের পরে যুক্ত হয়ে নতুন শব্দ গঠন করে।', en: 'A pratyaya (suffix) is a part added after a word to form a new word.' },
  { key: 'alongkar', aliases: ['অলংকার'], bn: 'ভাষাকে সুন্দর ও হৃদয়স্পর্শী করার উপকরণকে অলংকার বলে।', en: 'Alamkara is a rhetorical device that beautifies language.' },
  { key: 'chhondo', aliases: ['ছন্দ'], bn: 'কবিতার শব্দগুচ্ছের নিয়মিত ও সুরম্য বিন্যাসকে ছন্দ বলে।', en: 'Chhanda is the rhythmic, patterned arrangement of words in poetry.' },
  { key: 'pronoun', aliases: ['pronoun', 'সর্বনাম'], bn: 'বিশেষ্যের পরিবর্তে ব্যবহৃত পদ (he, she, they, এটি)।', en: 'A pronoun stands in place of a noun (he, she, they, it).' },
  { key: 'preposition', aliases: ['preposition', 'পদান্বয়ী অব্যয়'], bn: 'বিশেষ্য বা সর্বনামের আগে বসে স্থান, কাল বা সম্পর্ক বোঝায় (in, on, at)।', en: 'A preposition links a noun or pronoun to show place, time or relation (in, on, at).' },
  { key: 'conjunction', aliases: ['conjunction', 'সংযোজক'], bn: 'দুটি শব্দ, বাক্যাংশ বা বাক্য যুক্ত করে (and, but, because)।', en: 'A conjunction joins words, phrases or clauses (and, but, because).' },
  { key: 'interjection', aliases: ['interjection', 'আবেগসূচক অব্যয়'], bn: 'হঠাৎ আবেগ প্রকাশ করে (oh, alas, hurrah)।', en: 'An interjection expresses sudden feeling (oh, alas, hurrah).' },
  { key: 'subject', aliases: ['subject', 'কর্তা'], bn: 'বাক্যে যে কাজ করে বা যার সম্পর্কে বলা হয়।', en: 'The subject is the person or thing that performs the action or is described.' },
  { key: 'predicate', aliases: ['predicate', 'বিধেয়'], bn: 'কর্তা ছাড়া বাক্যের বাকি অংশ, যা কর্তা সম্পর্কে বলে।', en: 'The predicate is the part of a sentence that says something about the subject.' },
  { key: 'phrase', aliases: ['phrase', 'বাক্যাংশ'], bn: 'অর্থবোধক শব্দগুচ্ছ যাতে কর্তা ও ক্রিয়া উভয় থাকে না।', en: 'A phrase is a group of words with meaning but without both subject and verb.' },
  { key: 'clause', aliases: ['clause', 'খণ্ডবাক্য'], bn: 'নিজস্ব কর্তা ও ক্রিয়াযুক্ত বাক্যাংশ।', en: 'A clause is a group of words with its own subject and verb.' },
  { key: 'narration', aliases: ['narration', 'উক্তি', 'direct indirect'], bn: 'কারও কথাকে সরাসরি (direct) বা পরোক্ষভাবে (indirect) প্রকাশের নিয়ম।', en: 'Narration changes direct speech into indirect speech (and back).' },
  { key: 'degree', aliases: ['degree', 'ক্রমবাচক রূপ'], bn: 'বিশেষণের তিন রূপ: positive, comparative, superlative (good–better–best)।', en: 'Degree is the three forms of an adjective: positive, comparative and superlative (good–better–best).' },
  { key: 'article', aliases: ['article', 'নির্দেশক'], bn: 'a, an, the — বিশেষ্যের নির্দিষ্টতা বোঝায়।', en: 'Articles (a, an, the) show whether a noun is specific or general.' },
  { key: 'punctuation', aliases: ['punctuation', 'যতিচিহ্ন'], bn: 'বাক্যের অর্থ স্পষ্ট করতে ব্যবহৃত চিহ্ন (।, ,, ;, ?, !)।', en: 'Punctuation marks (full stop, comma, semicolon, question mark, exclamation) clarify a sentence.' },
  { key: 'synonym', aliases: ['synonym', 'সমার্থক শব্দ'], bn: 'একই বা প্রায় একই অর্থের শব্দ (big–large)।', en: 'A synonym is a word with the same or nearly the same meaning (big–large).' },
  { key: 'antonym', aliases: ['antonym', 'বিপরীত শব্দ'], bn: 'বিপরীত অর্থের শব্দ (hot–cold)।', en: 'An antonym is a word with the opposite meaning (hot–cold).' },
  { key: 'alliteration', aliases: ['alliteration', 'অনুপ্রাস'], bn: 'একই ব্যঞ্জনধ্বনির পুনরাবৃত্তিজনিত অলংকার।', en: 'Alliteration is the repetition of the same initial consonant sound.' },
  { key: 'hyperbole', aliases: ['hyperbole', 'অতিশয়োক্তি'], bn: 'অতিরঞ্জিত বর্ণনার অলংকার।', en: 'Hyperbole is deliberate exaggeration for effect.' },
  { key: 'irony', aliases: ['irony', 'ব্যঙ্গ'], bn: 'বক্তব্যের প্রকৃত অর্থ ও আক্ষরিক অর্থের বিপরীত হওয়ার অলংকার।', en: 'Irony is when the intended meaning is the opposite of the literal words.' },
  { key: 'theme', aliases: ['theme', 'মূল ভাব'], bn: 'কোনো রচনার কেন্দ্রীয় ভাব বা বার্তা।', en: 'The theme is the central idea or message of a text.' },
  { key: 'protagonist', aliases: ['protagonist', 'নায়ক'], bn: 'কাহিনির প্রধান চরিত্র।', en: 'The protagonist is the main character of a story.' },
  { key: 'bachon', aliases: ['বচন', 'number'], bn: 'একবচন ও বহুবচন — সংখ্যার ভেদ।', en: 'Number distinguishes singular from plural.' },
  { key: 'lingo', aliases: ['লিঙ্গ', 'gender'], bn: 'পুংলিঙ্গ, স্ত্রীলিঙ্গ, উভয়লিঙ্গ ও ক্লীবলিঙ্গ — লিঙ্গভেদ।', en: 'Gender classifies nouns as masculine, feminine, common or neuter.' },
  { key: 'purush', aliases: ['পুরুষ', 'person'], bn: 'উত্তম, মধ্যম ও প্রথম পুরুষ — বক্তা, শ্রোতা ও অন্যদের ভেদ।', en: 'Person distinguishes first, second and third person.' },
  { key: 'kriyar-kal', aliases: ['ক্রিয়ার কাল', 'ক্রিয়াকাল'], bn: 'বর্তমান, অতীত ও ভবিষ্যৎ — কাজের সময়।', en: 'Tense marks present, past and future time of an action.' },
  { key: 'baccho', aliases: ['বাচ্য', 'voice'], bn: 'কর্তৃবাচ্য ও কর্মবাচ্য — কর্তা না কর্ম প্রধান তা নির্ধারণ করে।', en: 'Voice (active/passive) shows whether the subject acts or is acted upon.' },
  { key: 'bagdhara', aliases: ['বাগধারা', 'idiom'], bn: 'আক্ষরিক অর্থ ছাড়িয়ে বিশেষ অর্থ প্রকাশ করা শব্দগুচ্ছ।', en: 'An idiom is a phrase whose meaning is not literal.' },
  { key: 'probad', aliases: ['প্রবাদ', 'proverb'], bn: 'লোকজ্ঞানভিত্তিক সংক্ষিপ্ত বাক্য যা উপদেশ দেয়।', en: 'A proverb is a short traditional saying that gives advice.' },
  { key: 'somarthok', aliases: ['সমার্থক'], bn: 'একই অর্থের একাধিক শব্দ (জল–পানি)।', en: 'Synonyms are words with the same meaning (জল–পানি).' },
  { key: 'biporit', aliases: ['বিপরীত'], bn: 'বিপরীত অর্থের শব্দ (ভালো–মন্দ)।', en: 'Antonyms are words with opposite meaning (ভালো–মন্দ).' },
  { key: 'upoma', aliases: ['উপমা'], bn: 'সাদৃশ্য দেখিয়ে এক বস্তুকে অন্য বস্তুর সঙ্গে তুলনা করার অলংকার।', en: 'Upama (simile) compares two things by their similarity.' },
  { key: 'rupok', aliases: ['রূপক'], bn: 'এক বস্তুকে সরাসরি অন্য বস্তু বলে চিত্রিত করার অলংকার।', en: 'Rupaka (metaphor) identifies one thing with another.' },
  { key: 'kobita', aliases: ['কবিতা', 'poem'], bn: 'ছন্দ ও ভাবের সমন্বয়ে রচিত সাহিত্যকর্ম।', en: 'A poem is a literary work built on rhythm and imagery.' },
  { key: 'golpo', aliases: ['গল্প', 'story'], bn: 'একটি কেন্দ্রীয় ভাবকে ঘিরে লেখা ছোট আখ্যান।', en: 'A short story is a brief narrative built around one central idea.' },
  { key: 'natok', aliases: ['নাটক', 'drama'], bn: 'সংলাপ ও অভিনয়ের মাধ্যমে উপস্থাপিত সাহিত্যকর্ম।', en: 'A drama is a work presented through dialogue and acting.' },
  { key: 'probondho', aliases: ['প্রবন্ধ', 'essay'], bn: 'কোনো বিষয়ে সুসংগঠিত ভাব প্রকাশ।', en: 'An essay is an organised discussion of a topic.' },
  { key: 'jiboni', aliases: ['জীবনী', 'biography'], bn: 'কোনো ব্যক্তির জীবনের বিবরণ।', en: 'A biography is the life story of a person.' },
  { key: 'blood', aliases: ['blood', 'রক্ত'], bn: 'রক্ত একটি তরল যোজক টিস্যু; প্লাজমা, লোহিত ও শ্বেত রক্তকণিকা ও অণুচক্রিকা নিয়ে গঠিত।', en: 'Blood is a fluid connective tissue of plasma, red and white cells and platelets.' },
  { key: 'heart', aliases: ['heart', 'হৃদপিণ্ড'], bn: 'চার প্রকোষ্ঠবিশিষ্ট পাম্প যা সারা দেহে রক্ত সঞ্চালন করে।', en: 'The heart is a four-chambered pump that circulates blood around the body.' },
  { key: 'neuron', aliases: ['neuron', 'নিউরন', 'স্নায়ুকোষ'], bn: 'স্নায়ুতন্ত্রের গঠনগত ও কার্যকরী একক।', en: 'A neuron is the structural and functional unit of the nervous system.' },
  { key: 'ecosystem', aliases: ['ecosystem', 'বাস্তুতন্ত্র'], bn: 'জীবসম্প্রদায় ও তার ভৌত পরিবেশের পারস্পরিক ক্রিয়ার ব্যবস্থা।', en: 'An ecosystem is a community of organisms interacting with their physical environment.' },
  { key: 'food-chain', aliases: ['food chain', 'খাদ্য শৃঙ্খল'], bn: 'খাদ্য ও শক্তির একমুখী প্রবাহের ক্রম।', en: 'A food chain is the one-way flow of food and energy between organisms.' },
  { key: 'chromosome', aliases: ['chromosome', 'ক্রোমোজোম'], bn: 'DNA ও প্রোটিন দিয়ে গঠিত বংশগতির বাহক গঠন।', en: 'A chromosome is a DNA-and-protein structure that carries genes.' },
  { key: 'gene', aliases: ['gene', 'জিন'], bn: 'ক্রোমোজোমের নির্দিষ্ট অংশ যা একটি বৈশিষ্ট্য নিয়ন্ত্রণ করে।', en: 'A gene is a section of a chromosome that controls a trait.' },
  { key: 'hormone', aliases: ['hormone', 'হরমোন'], bn: 'অন্তঃক্ষরা গ্রন্থি নিঃসৃত রাসায়নিক বার্তাবাহক।', en: 'A hormone is a chemical messenger secreted by an endocrine gland.' },
  { key: 'vitamin', aliases: ['vitamin', 'ভিটামিন'], bn: 'অল্প পরিমাণে প্রয়োজনীয় জৈব পুষ্টি যা রোগ প্রতিরোধ করে।', en: 'A vitamin is an organic nutrient needed in small amounts to prevent deficiency disease.' },
  { key: 'digestion', aliases: ['digestion', 'পরিপাক'], bn: 'খাদ্যকে শোষণযোগ্য সরল পদার্থে ভাঙার প্রক্রিয়া।', en: 'Digestion breaks food into simple absorbable substances.' },
  { key: 'excretion', aliases: ['excretion', 'রেচন'], bn: 'বিপাকীয় বর্জ্য দেহ থেকে অপসারণের প্রক্রিয়া।', en: 'Excretion removes metabolic waste from the body.' },
  { key: 'ionic-bond', aliases: ['ionic bond', 'আয়নিক বন্ধন'], bn: 'ধনাত্মক ও ঋণাত্মক আয়নের স্থিরতাড়িত আকর্ষণে গঠিত বন্ধন।', en: 'An ionic bond is the electrostatic attraction between oppositely charged ions.' },
  { key: 'covalent-bond', aliases: ['covalent bond', 'সমযোজী বন্ধন'], bn: 'ইলেকট্রন ভাগাভাগির মাধ্যমে গঠিত বন্ধন।', en: 'A covalent bond forms when atoms share electrons.' },
  { key: 'periodic-table', aliases: ['periodic table', 'পর্যায় সারণি'], bn: 'মৌলগুলোকে পারমাণবিক সংখ্যার ক্রমে সাজানো সারণি।', en: 'The periodic table arranges elements by increasing atomic number.' },
  { key: 'atomic-number', aliases: ['atomic number', 'পারমাণবিক সংখ্যা'], bn: 'নিউক্লিয়াসে প্রোটনের সংখ্যা।', en: 'The atomic number is the number of protons in a nucleus.' },
  { key: 'isotope', aliases: ['isotope', 'আইসোটোপ'], bn: 'একই প্রোটন কিন্তু ভিন্ন নিউট্রনসংখ্যাযুক্ত পরমাণু।', en: 'Isotopes are atoms with the same protons but different neutrons.' },
  { key: 'mixture', aliases: ['mixture', 'মিশ্রণ'], bn: 'দুই বা বেশি পদার্থের ভৌত মিশ্রণ, যা রাসায়নিকভাবে যুক্ত নয়।', en: 'A mixture combines substances physically, not chemically.' },
  { key: 'compound', aliases: ['compound', 'যৌগ'], bn: 'নির্দিষ্ট অনুপাতে রাসায়নিকভাবে যুক্ত দুই বা বেশি মৌলের পদার্থ।', en: 'A compound is two or more elements chemically combined in a fixed ratio.' },
  { key: 'solution', aliases: ['solution', 'দ্রবণ'], bn: 'দ্রাবক ও দ্রবের সমসত্ব মিশ্রণ।', en: 'A solution is a homogeneous mixture of solute and solvent.' },
  { key: 'neutralisation', aliases: ['neutralisation', 'neutralization', 'প্রশমন'], bn: 'অ্যাসিড ও ক্ষার মিলে লবণ ও পানি তৈরির বিক্রিয়া।', en: 'Neutralisation is the reaction of an acid and a base to form salt and water.' },
  { key: 'electrolyte', aliases: ['electrolyte', 'তড়িৎবিশ্লেষ্য'], bn: 'যে পদার্থ দ্রবণ বা গলিত অবস্থায় বিদ্যুৎ পরিবহন করে।', en: 'An electrolyte conducts electricity when dissolved or molten.' },
  { key: 'geometric-progression', aliases: ['geometric progression', 'গুণোত্তর ধারা'], bn: 'গুণোত্তর ধারা: পরপর পদগুলোর অনুপাত স্থির থাকে; n-তম পদ ar^(n-1)।', en: 'A geometric progression has a constant ratio between terms; nth term ar^(n-1).' },
  { key: 'matrix', aliases: ['matrix', 'ম্যাট্রিক্স'], bn: 'সারি ও কলামে সাজানো সংখ্যার আয়তাকার বিন্যাস।', en: 'A matrix is a rectangular array of numbers in rows and columns.' },
  { key: 'determinant', aliases: ['determinant', 'নির্ণায়ক'], bn: 'বর্গ ম্যাট্রিক্সের সঙ্গে সম্পর্কিত একটি স্কেলার মান।', en: 'A determinant is a scalar value associated with a square matrix.' },
  { key: 'permutation', aliases: ['permutation', 'বিন্যাস'], bn: 'নির্দিষ্ট ক্রমে নির্বাচিত উপাদানের সাজানো; nPr = n!/(n-r)!।', en: 'A permutation is an ordered selection; nPr = n!/(n-r)!.' },
  { key: 'combination', aliases: ['combination', 'সমাবেশ'], bn: 'ক্রম না ধরে নির্বাচন; nCr = n!/(r!(n-r)!).', en: 'A combination is an unordered selection; nCr = n!/(r!(n-r)!).' },
  { key: 'probability', aliases: ['probability', 'সম্ভাবনা'], bn: 'কোনো ঘটনা ঘটার সম্ভাবনা = অনুকূল ফলাফল / মোট ফলাফল।', en: 'Probability = favourable outcomes / total outcomes.' },
  { key: 'limit', aliases: ['limit', 'লিমিট'], bn: 'চলক একটি মানের দিকে অগ্রসর হলে ফাংশনের যে মানের দিকে যায়।', en: 'A limit is the value a function approaches as its input approaches a point.' },
  { key: 'average', aliases: ['average', 'গড়'], bn: 'কয়েকটি রাশির যোগফলকে রাশির সংখ্যা দিয়ে ভাগ করলে গড় পাওয়া যায়।', en: 'The average is the sum of values divided by how many values there are.' },
  { key: 'profit-loss', aliases: ['profit and loss', 'লাভ-ক্ষতি'], bn: 'বিক্রয়মূল্য ক্রয়মূল্যের বেশি হলে লাভ, কম হলে ক্ষতি।', en: 'Profit is selling price above cost price; loss is selling price below cost price.' },
  { key: 'simple-interest', aliases: ['simple interest', 'সরল মুনাফা'], bn: 'মূলধন স্থির রেখে I = Prt/100 সূত্রে হিসাব করা মুনাফা।', en: 'Simple interest is I = Prt/100, with the principal unchanged.' },
  { key: 'unitary-method', aliases: ['unitary method', 'ঐকিক নিয়ম'], bn: 'প্রথমে এককের মান বের করে তারপর প্রয়োজনে গুণ বা ভাগ করার পদ্ধতি।', en: 'The unitary method finds the value of one unit first, then multiplies or divides.' },
];

function cleanTerm(raw: string): string {
  return raw
    .replace(/[?।.!]+$/g, '')
    .replace(/^(?:what is|what's|define|the|a|an)\s+/i, '')
    .replace(/\s+(?:এর|er)$/i, '')
    .trim();
}

export function lookupDefinition(term: string): GlossaryEntry | null {
  const t = cleanTerm(term).toLowerCase();
  if (!t) return null;
  const grammar = grammarLookup(t);
  if (grammar) return grammar;
  const transform = transformLookup(t);
  if (transform) return transform;
  return GLOSSARY.find((g) => g.aliases.some((a) => a.toLowerCase() === t)) ?? null;
}

/** "change the voice: He writes a letter." / "আমি ভাত খাই। এর বাচ্য পরিবর্তন" -> a composite term. */
function detectTransformTerm(raw: string): string | null {
  const text = raw.trim();
  let m = /^(?:change\s+the\s+voice(?:\s+of)?|voice\s+change)\s*[:\-]?\s*(.+)$/i.exec(text);
  if (m) return `voice:${m[1].trim()}`;
  m = /^(?:change\s+the\s+narration(?:\s+of)?|narration\s+change)\s*[:\-]?\s*(.+)$/i.exec(text);
  if (m) return `narration:${m[1].trim()}`;
  m = /^(.+?)\s*(?:এর\s*)?(?:বাচ্য|voice)\s*(?:পরিবর্তন|change)\s*(?:করো|কর)?$/iu.exec(text);
  if (m) return `voice:${m[1].trim()}`;
  m = /^(.+?)\s*(?:এর\s*)?(?:উক্তি|narration)\s*(?:পরিবর্তন|change)\s*(?:করো|কর)?$/iu.exec(text);
  if (m) return `narration:${m[1].trim()}`;
  return null;
}

function stripPossessive(word: string): string {
  return word.replace(/\s*(?:এর|ের)$/u, '').trim();
}

/** "synonym of happy", "happy এর সমার্থক শব্দ", "বিদ্যালয়ের সন্ধি বিচ্ছেদ", ... -> a composite term. */
function detectGrammarTerm(raw: string): string | null {
  let m = /^(?:synonym|synonyms)\s+of\s+(.+)$/i.exec(raw);
  if (m) return `synonym:${m[1].trim()}`;
  m = /^(?:antonym|antonyms)\s+of\s+(.+)$/i.exec(raw);
  if (m) return `antonym:${m[1].trim()}`;
  m = /^(?:change\s+the\s+)?degree\s+of\s+(.+)$/i.exec(raw);
  if (m) return `degree:${m[1].trim()}`;
  m = /^(.+?)\s*(?:এর\s*)?synonym\s*(?:কী|কি)?$/i.exec(raw);
  if (m) return `synonym:${m[1].trim()}`;
  m = /^(.+?)\s*(?:এর\s*)?antonym\s*(?:কী|কি)?$/i.exec(raw);
  if (m) return `antonym:${m[1].trim()}`;
  m = /^(.+?)\s*(?:এর\s*)?(?:সমার্থক(?:\s*শব্দ)?)\s*(?:কী|কি)?$/u.exec(raw);
  if (m) return `synonym:${m[1].trim()}`;
  m = /^(.+?)\s*(?:এর\s*)?(?:বিপরীত(?:\s*শব্দ)?)\s*(?:কী|কি)?$/u.exec(raw);
  if (m) return `antonym:${m[1].trim()}`;
  m = /^(.+?)\s*(?:এর\s*)?(?:degree|ক্রমবাচক\s*রূপ)\s*(?:কী|কি)?$/iu.exec(raw);
  if (m) return `degree:${m[1].trim()}`;
  m = /^সন্ধি\s*বিচ্ছেদ\s*(?:করো|কর)?\s*[:ঃ]?\s*(.+)$/u.exec(raw);
  if (m) return `sandhi:${stripPossessive(m[1])}`;
  m = /^(.+?)\s*(?:এর\s*)?সন্ধি\s*বিচ্ছেদ$/u.exec(raw);
  if (m) return `sandhi:${stripPossessive(m[1])}`;
  m = /^সমাস\s*(?:নির্ণয়\s*)?(?:করো|কর)?\s*[:ঃ]?\s*(.+)$/u.exec(raw);
  if (m) return `samas:${stripPossessive(m[1])}`;
  m = /^(.+?)\s*(?:এর\s*)?সমাস$/u.exec(raw);
  if (m) return `samas:${stripPossessive(m[1])}`;
  return null;
}

/* ------------------------------------------------------------------ intent detection */

const BALANCE_VERB = /(সমান|সমতা|ভারসাম্য|balance|সমন্বয়)/u;
const DEFINE_WORD = /(সংজ্ঞা|কাকে বলে|define|definition of)/u;

function detectChemistry(text: string, raw: string): ScienceIntent | null {
  const normal = scienceNormalise(raw);
  const arrow = /(->|→|⟶)/.test(raw);
  const eq = normal.match(/[A-Za-z0-9()]+\s*(?:\+\s*[A-Za-z0-9()]+)*\s*=\s*[A-Za-z0-9()]+\s*(?:\+\s*[A-Za-z0-9()]+)*/);
  if (!eq) return null;
  if (!BALANCE_VERB.test(text) && !arrow) return null;
  if (!eq[0].includes('+') || !/[A-Z]/.test(eq[0])) return null;
  return { op: 'balance', input: raw };
}

function detectDefine(raw: string): ScienceIntent | null {
  const transform = detectTransformTerm(raw.trim());
  if (transform && lookupDefinition(transform)) return { op: 'define', input: transform };
  const grammar = detectGrammarTerm(raw.trim());
  if (grammar && lookupDefinition(grammar)) return { op: 'define', input: grammar };
  let term: string | null = null;
  let explicit = false;
  let m = /define\s+(.+)$/i.exec(raw.trim());
  if (m) {
    term = m[1];
    explicit = true;
  }
  if (!term) {
    m = /definition of\s+(.+)$/i.exec(raw.trim());
    if (m) {
      term = m[1];
      explicit = true;
    }
  }
  if (!term) {
    m = /(?:what is|what's)\s+(.+)$/i.exec(raw.trim());
    if (m) term = m[1];
  }
  if (!term) {
    m = /(.+?)\s*(?:এর\s*)?(?:সংজ্ঞা|কাকে বলে)/u.exec(raw.trim());
    if (m) {
      term = m[1];
      explicit = true;
    }
  }
  if (!term) {
    m = /(.+?)\s*(?:কী|কি)\s*$/u.exec(raw.trim());
    if (m) term = m[1];
  }
  if (!term) return null;
  const cleaned = cleanTerm(term);
  if (!cleaned) return null;
  if (!explicit && !DEFINE_WORD.test(raw) && !lookupDefinition(cleaned)) return null;
  return { op: 'define', input: cleaned };
}

/** `a=2`, `r=1/2`, `d=-3`; a fraction is read as the number it names, because a ratio is written as one. */
function parseFields(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  const re = /([a-z])\s*=\s*(-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const [top, bottom] = m[2].split('/');
    out[m[1].toLowerCase()] = bottom ? Number(top) / Number(bottom) : Number(top);
  }
  return out;
}

/**
 * The numbers a sentence lists — `2, 5, 8, ...` or `3 6 12` — so an AP or a GP can be read from the sequence itself
 * instead of only from `a=…, d=…` fields (ADR-161). A run of two or more comma-separated numbers wins.
 */
function listedNumbers(text: string): number[] {
  // normalisation drops the commas, so a run may be `2, 5, 8` or `2 5 8`
  const run = /(\d+(?:\.\d+)?(?:(?:\s*,\s*|\s+)\d+(?:\.\d+)?){2,})/u.exec(text);
  if (!run) return [];
  return (run[1].match(/\d+(?:\.\d+)?/gu) ?? []).map(Number).filter((value) => Number.isFinite(value));
}

/** The first term and the common difference of a listed AP, or null when the gaps are not equal. */
function apFromList(numbers: number[]): { a: number; d: number } | null {
  if (numbers.length < 3) return null;
  const d = numbers[1] - numbers[0];
  for (let i = 2; i < numbers.length; i += 1) {
    if (Math.abs(numbers[i] - numbers[i - 1] - d) > 1e-9) return null;
  }
  return d === 0 ? null : { a: numbers[0], d };
}

/** The first term and the common ratio of a listed GP, or null when the ratios are not equal. */
function gpFromList(numbers: number[]): { a: number; r: number } | null {
  if (numbers.length < 3 || numbers[0] === 0) return null;
  const r = numbers[1] / numbers[0];
  for (let i = 2; i < numbers.length; i += 1) {
    if (numbers[i - 1] === 0 || Math.abs(numbers[i] / numbers[i - 1] - r) > 1e-9) return null;
  }
  return r === 1 || r === 0 ? null : { a: numbers[0], r };
}

/** Three sides (`6, 8, 10`) or two sides and an angle (`5, 60°, 4`) of a triangle whose area is asked for. */
function detectTriangleArea(raw: string): ScienceIntent | null {
  const text = raw.toLowerCase();
  if (!/(ক্ষেত্রফল|area|আয়তন)/u.test(text)) return null;
  if (!/(ত্রিভুজ|triangle)/u.test(text)) return null;
  const numbers = Array.from(text.matchAll(/(\d+(?:\.\d+)?)/gu), (match) => Number(match[1])).filter(
    (value) => Number.isFinite(value) && value > 0,
  );
  if (numbers.length !== 3) return null;
  // an angle can be written `60°`, `60 degrees`, `angle of 60` or `কোণ 60`; with one named, the other two numbers are
  // the sides around it (`5, 60, 4` and `sides 5 and 4 with an angle of 60` name the same triangle)
  const angle =
    /(\d+(?:\.\d+)?)\s*(?:°|ডিগ্রি|degree|degrees)/iu.exec(text) ??
    /(?:angle|কোণ)\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)/iu.exec(text);
  if (angle) {
    const value = Number(angle[1]);
    const sides = numbers.filter((number) => number !== value);
    if (sides.length >= 2) return { op: 'higher', input: `tri2:${sides[0]}:${value}:${sides[1]}` };
    return null;
  }
  // `triangle SAS 5, 60, 4`: the angle sits between the two sides
  if (/\bsas\b|side[- ]angle[- ]side/iu.test(text) && numbers[1] < 180) {
    return { op: 'higher', input: `tri2:${numbers[0]}:${numbers[1]}:${numbers[2]}` };
  }
  return { op: 'higher', input: `tri3:${numbers.join(':')}` };
}

/** Higher/General Maths: trig, log, AP/GP, nPr/nCr, probability. `text` is digit-normalised. */
function detectHigher(text: string, raw: string): ScienceIntent | null {
  // a triangle whose area is asked for is Heron's formula or ½ab sin C, and neither is in the physics table (ADR-161)
  const triangleArea = detectTriangleArea(raw);
  if (triangleArea) return triangleArea;

  let m = /\b(sin|cos|tan)\s*\(?\s*(-?\d+(?:\.\d+)?)\s*°?\s*\)?/i.exec(text);
  if (m) return { op: 'higher', input: `trig:${m[1].toLowerCase()}:${m[2]}` };

  m = /(?:log|লগ)\s+base\s*(\d+)\s*(?:of\s+)?(\d+(?:\.\d+)?)/i.exec(text);
  if (m) return { op: 'higher', input: `log:${m[1]}:${m[2]}` };
  m = /(?:log|লগ)\s*(\d+)\s+(\d+(?:\.\d+)?)\s*$/i.exec(text);
  if (m) return { op: 'higher', input: `log:${m[1]}:${m[2]}` };
  m = /(?:log|লগ)\s*(\d+(?:\.\d+)?)\s*$/i.exec(text);
  if (m) return { op: 'higher', input: `log:10:${m[1]}` };

  const f = parseFields(text);
  const term = /(\d+)\s*(?:তম|টি|টা|th)?\s*(?:পদ|term)/i.exec(text);
  const n = f.n ?? (term ? Number(term[1]) : undefined);
  const sum = /(যোগফল|\bsum\b|total)/i.test(text);
  const listed = listedNumbers(text);
  const general = /(সাধারণ\s*পদ|general\s*term|n\s*-?\s*(?:th|তম)\s*পদ|শেষ\s*পদ)/iu.test(text);
  const apSignal =
    /(সমান্তর\s*ধারা|\bap\b|arithmetic\s*(?:progression|sequence))/iu.test(text) || (general && listed.length >= 3);
  if (apSignal) {
    // `2, 5, 8, … এর 10তম পদ` names the sequence itself: a and d are read from it, and an uneven gap refuses
    const fromList = apFromList(listed);
    const a = f.a ?? fromList?.a;
    const d = f.d ?? fromList?.d;
    if (a === undefined || d === undefined) return null;
    // "the general term" asks for the formula, so no n is needed
    if (general && n === undefined) return { op: 'higher', input: `ap-general:a=${a},d=${d}` };
    if (n === undefined) return null;
    return { op: 'higher', input: `${sum ? 'ap-sum' : 'ap-term'}:a=${a},d=${d},n=${n}` };
  }
  if (/(গুণোত্তর\s*ধারা|\bgp\b|geometric\s*(?:progression|series|sequence))/i.test(text)) {
    const fromList = gpFromList(listed);
    const a = f.a ?? fromList?.a;
    const r = f.r ?? fromList?.r;
    // an infinite sum needs no n, and only its a and r decide whether it has a value at all
    if (/(অসীম|infinite)/i.test(text) && n === undefined) {
      if (a === undefined || r === undefined) return null;
      return { op: 'higher', input: `gp-inf:a=${a},r=${r}` };
    }
    if (a === undefined || r === undefined || n === undefined) return null;
    return { op: 'higher', input: `${sum ? 'gp-sum' : 'gp-term'}:a=${a},r=${r},n=${n}` };
  }

  m = /\b(?:npr|permutation)\s*[: ]?\s*(\d+)\s*[, ]\s*(\d+)/i.exec(text);
  if (m) return { op: 'higher', input: `npr:${m[1]}:${m[2]}` };
  m = /\b(?:ncr|combination)\s*[: ]?\s*(\d+)\s*[, ]\s*(\d+)/i.exec(text);
  if (m) return { op: 'higher', input: `ncr:${m[1]}:${m[2]}` };
  // the notation a textbook writes: `5C2`, and `5P2` for a permutation. The digit after the letter is what keeps
  // `6 cm` out of this rule.
  m = /\b(\d{1,2})\s*c\s*(\d{1,2})\b/i.exec(text);
  if (m) return { op: 'higher', input: `ncr:${m[1]}:${m[2]}` };
  m = /\b(\d{1,2})\s*p\s*(\d{1,2})\b/i.exec(text);
  if (m) return { op: 'higher', input: `npr:${m[1]}:${m[2]}` };
  m = /(?:probability|সম্ভাবনা)\s*[: ]?\s*(\d+)\s*[, ]\s*(\d+)/i.exec(text);
  if (m) return { op: 'higher', input: `prob:${m[1]}:${m[2]}` };
  return null;
}

/** One entry point the intent parser calls; null when the sentence is not a science command. */
export function detectScience(raw: string): ScienceIntent | null {
  const text = scienceNormalise(raw).toLowerCase();
  return (
    detectHigher(text, raw) ??
    detectChemistry(text, raw) ??
    detectChemNumeric(text, raw) ??
    detectMolar(text, raw) ??
    detectDefine(raw) ??
    (detectPhysics(text, raw) ? { op: 'physics', input: raw } : null)
  );
}

/** General and Higher Mathematics formula entries share the physics solver: same shape, no unit. */
PHYSICS_FORMULAS.push(
  {
    id: 'pressure',
    en: 'Pressure (p = F/A)',
    bn: 'চাপ (p = F/A)',
    plain: 'p = F/A',
    vars: [V('p', 'Pa', 'চাপ', 'pressure'), V('F', 'N', 'বল', 'force'), V('A', 'm^2', 'ক্ষেত্রফল', 'area')],
    keyword: /(চাপ|pressure)/u,
    solve: {
      p: (x) => (nums(x, ['F', 'A']) && x.A !== 0 ? x.F / x.A : null),
      F: (x) => (nums(x, ['p', 'A']) ? x.p * x.A : null),
      A: (x) => (nums(x, ['p', 'F']) && x.p !== 0 ? x.F / x.p : null),
    },
  },
  {
    id: 'circle-area',
    en: 'Area of a circle (A = πr²)',
    bn: 'বৃত্তের ক্ষেত্রফল (A = πr²)',
    plain: 'A = pi*r^2',
    vars: [V('A', 'm^2', 'ক্ষেত্রফল', 'area'), V('r', 'm', 'ব্যাসার্ধ', 'radius')],
    keyword: /(বৃত্তের ক্ষেত্রফল|area of (?:a )?circle|circle area)/u,
    solve: {
      A: (x) => (nums(x, ['r']) ? Math.PI * x.r * x.r : null),
      r: (x) => (nums(x, ['A']) ? Math.sqrt(Math.max(0, x.A / Math.PI)) : null),
    },
  },
  {
    id: 'circumference',
    en: 'Circumference (C = 2πr)',
    bn: 'পরিধি (C = 2πr)',
    plain: 'C = 2*pi*r',
    vars: [V('C', 'm', 'পরিধি', 'circumference'), V('r', 'm', 'ব্যাসার্ধ', 'radius')],
    keyword: /(পরিধি|circumference)/u,
    solve: {
      C: (x) => (nums(x, ['r']) ? 2 * Math.PI * x.r : null),
      r: (x) => (nums(x, ['C']) ? x.C / (2 * Math.PI) : null),
    },
  },
  {
    id: 'square-area',
    en: 'Area of a square (A = a²)',
    bn: 'বর্গের ক্ষেত্রফল (A = a²)',
    plain: 'A = a*a',
    vars: [V('A', 'm^2', 'ক্ষেত্রফল', 'area'), V('a', 'm', 'বাহু', 'side')],
    keyword: /(বর্গের ক্ষেত্রফল|বর্গক্ষেত্রের ক্ষেত্রফল|area of (?:a )?square|square area)/u,
    solve: {
      A: (x) => (nums(x, ['a']) ? x.a * x.a : null),
      a: (x) => (nums(x, ['A']) ? Math.sqrt(Math.max(0, x.A)) : null),
    },
  },
  {
    id: 'rect-area',
    en: 'Area of a rectangle (A = lw)',
    bn: 'আয়তক্ষেত্রের ক্ষেত্রফল (A = lw)',
    plain: 'A = l*w',
    vars: [V('A', 'm^2', 'ক্ষেত্রফল', 'area'), V('l', 'm', 'দৈর্ঘ্য', 'length'), V('w', 'm', 'প্রস্থ', 'width')],
    keyword: /(আয়তক্ষেত্রের ক্ষেত্রফল|area of (?:a )?rectangle|rectangle area)/u,
    solve: {
      A: (x) => (nums(x, ['l', 'w']) ? x.l * x.w : null),
      l: (x) => (nums(x, ['A', 'w']) && x.w !== 0 ? x.A / x.w : null),
      w: (x) => (nums(x, ['A', 'l']) && x.l !== 0 ? x.A / x.l : null),
    },
  },
  {
    id: 'triangle-area',
    en: 'Area of a triangle (A = ½bh)',
    bn: 'ত্রিভুজের ক্ষেত্রফল (A = ½bh)',
    plain: 'A = 0.5*b*h',
    vars: [V('A', 'm^2', 'ক্ষেত্রফল', 'area'), V('b', 'm', 'ভূমি', 'base'), V('h', 'm', 'উচ্চতা', 'height')],
    keyword: /(ত্রিভুজের ক্ষেত্রফল|area of (?:a )?triangle|triangle area)/u,
    solve: {
      A: (x) => (nums(x, ['b', 'h']) ? 0.5 * x.b * x.h : null),
      b: (x) => (nums(x, ['A', 'h']) && x.h !== 0 ? (2 * x.A) / x.h : null),
      h: (x) => (nums(x, ['A', 'b']) && x.b !== 0 ? (2 * x.A) / x.b : null),
    },
  },
  {
    id: 'pythagoras',
    en: 'Pythagoras (c² = a² + b²)',
    bn: 'পিথাগোরাস (c² = a² + b²)',
    plain: 'c^2 = a^2 + b^2',
    vars: [V('c', 'm', 'অতিভুজ', 'hypotenuse'), V('a', 'm', 'বাহু', 'side a'), V('b', 'm', 'বাহু', 'side b')],
    keyword: /(পিথাগোরাস|pythagoras|অতিভুজ|hypotenuse)/u,
    solve: {
      c: (x) => (nums(x, ['a', 'b']) ? Math.sqrt(x.a * x.a + x.b * x.b) : null),
      a: (x) => (nums(x, ['c', 'b']) ? Math.sqrt(Math.max(0, x.c * x.c - x.b * x.b)) : null),
      b: (x) => (nums(x, ['c', 'a']) ? Math.sqrt(Math.max(0, x.c * x.c - x.a * x.a)) : null),
    },
  },
  {
    id: 'cylinder-volume',
    en: 'Volume of a cylinder (V = πr²h)',
    bn: 'সিলিন্ডারের আয়তন (V = πr²h)',
    plain: 'V = pi*r^2*h',
    vars: [V('V', 'm^3', 'আয়তন', 'volume'), V('r', 'm', 'ব্যাসার্ধ', 'radius'), V('h', 'm', 'উচ্চতা', 'height')],
    keyword: /(সিলিন্ডারের আয়তন|cylinder volume|volume of (?:a )?cylinder)/u,
    solve: {
      V: (x) => (nums(x, ['r', 'h']) ? Math.PI * x.r * x.r * x.h : null),
      r: (x) => (nums(x, ['V', 'h']) && x.h > 0 ? Math.sqrt(x.V / (Math.PI * x.h)) : null),
      h: (x) => (nums(x, ['V', 'r']) && x.r !== 0 ? x.V / (Math.PI * x.r * x.r) : null),
    },
  },
  {
    id: 'sphere-volume',
    en: 'Volume of a sphere (V = 4/3πr³)',
    bn: 'গোলকের আয়তন (V = 4/3πr³)',
    plain: 'V = 4/3*pi*r^3',
    vars: [V('V', 'm^3', 'আয়তন', 'volume'), V('r', 'm', 'ব্যাসার্ধ', 'radius')],
    keyword: /(গোলকের আয়তন|sphere volume|volume of (?:a )?sphere)/u,
    solve: {
      V: (x) => (nums(x, ['r']) ? (4 / 3) * Math.PI * x.r * x.r * x.r : null),
      r: (x) => (nums(x, ['V']) ? Math.cbrt((3 * x.V) / (4 * Math.PI)) : null),
    },
  },
  {
    id: 'simple-interest',
    en: 'Simple interest (I = Prt/100)',
    bn: 'সরল মুনাফা (I = Prt/100)',
    plain: 'I = P*r*t/100',
    vars: [V('I', '', 'সুদ', 'interest'), V('P', '', 'মূলধন', 'principal'), V('r', '%', 'মুনাফার হার', 'rate'), V('t', 'yr', 'সময়', 'time')],
    keyword: /(সরল মুনাফা|simple interest)/u,
    solve: {
      I: (x) => (nums(x, ['P', 'r', 't']) ? (x.P * x.r * x.t) / 100 : null),
      P: (x) => (nums(x, ['I', 'r', 't']) && x.r * x.t !== 0 ? (100 * x.I) / (x.r * x.t) : null),
      r: (x) => (nums(x, ['I', 'P', 't']) && x.P * x.t !== 0 ? (100 * x.I) / (x.P * x.t) : null),
      t: (x) => (nums(x, ['I', 'P', 'r']) && x.P * x.r !== 0 ? (100 * x.I) / (x.P * x.r) : null),
    },
  },
);

/* ------------------------------------------------------------------ momentum and chemistry numerics */
PHYSICS_FORMULAS.push(
  {
    id: 'momentum',
    en: 'Momentum (p = mv)',
    bn: 'ভরবেগ (p = mv)',
    plain: 'p = m*v',
    vars: [V('p', 'kg m/s', 'ভরবেগ', 'momentum'), V('m', 'kg', 'ভর', 'mass'), V('v', 'm/s', 'বেগ', 'velocity')],
    keyword: /(ভরবেগ|momentum)/u,
    solve: {
      p: (x) => (nums(x, ['m', 'v']) ? x.m * x.v : null),
      m: (x) => (nums(x, ['p', 'v']) && x.v !== 0 ? x.p / x.v : null),
      v: (x) => (nums(x, ['p', 'm']) && x.m !== 0 ? x.p / x.m : null),
    },
  },
  {
    id: 'moles',
    en: 'Moles (n = m/M)',
    bn: 'মোল (n = m/M)',
    plain: 'n = m/M',
    vars: [V('n', 'mol', 'মোল', 'moles'), V('m', 'g', 'ভর', 'mass'), V('M', 'g/mol', 'মোলার ভর', 'molar mass')],
    keyword: /(মোল|mole|moles)/u,
    solve: {
      n: (x) => (nums(x, ['m', 'M']) && x.M !== 0 ? x.m / x.M : null),
      m: (x) => (nums(x, ['n', 'M']) ? x.n * x.M : null),
      M: (x) => (nums(x, ['m', 'n']) && x.n !== 0 ? x.m / x.n : null),
    },
  },
  {
    id: 'molarity',
    en: 'Molarity (C = n/V)',
    bn: 'মোলারিটি (C = n/V)',
    plain: 'C = n/V',
    vars: [V('C', 'mol/L', 'মোলারিটি', 'molarity'), V('n', 'mol', 'মোল', 'moles'), V('V', 'L', 'আয়তন', 'volume')],
    keyword: /(মোলারিটি|molarity|ঘনমাত্রা)/u,
    solve: {
      C: (x) => (nums(x, ['n', 'V']) && x.V !== 0 ? x.n / x.V : null),
      n: (x) => (nums(x, ['C', 'V']) ? x.C * x.V : null),
      V: (x) => (nums(x, ['C', 'n']) && x.C !== 0 ? x.n / x.C : null),
    },
  },
  {
    id: 'heat',
    en: 'Heat (Q = mcΔT)',
    bn: 'তাপ (Q = mcΔT)',
    plain: 'Q = m*c*dT',
    vars: [
      V('Q', 'J', 'তাপ', 'heat'),
      V('m', 'kg', 'ভর', 'mass'),
      V('c', 'J/(kg K)', 'আপেক্ষিক তাপ', 'specific heat'),
      V('dT', 'K', 'তাপমাত্রার পরিবর্তন', 'temperature change'),
    ],
    keyword: /(তাপ|heat)/u,
    solve: {
      Q: (x) => (nums(x, ['m', 'c', 'dT']) ? x.m * x.c * x.dT : null),
      m: (x) => (nums(x, ['Q', 'c', 'dT']) && x.c * x.dT !== 0 ? x.Q / (x.c * x.dT) : null),
      c: (x) => (nums(x, ['Q', 'm', 'dT']) && x.m * x.dT !== 0 ? x.Q / (x.m * x.dT) : null),
      dT: (x) => (nums(x, ['Q', 'm', 'c']) && x.m * x.c !== 0 ? x.Q / (x.m * x.c) : null),
    },
  },
  {
    id: 'lens',
    en: 'Lens formula (1/f = 1/v + 1/u)',
    bn: 'লেন্স সূত্র (1/f = 1/v + 1/u)',
    plain: '1/f = 1/v + 1/u',
    vars: [
      V('f', 'cm', 'ফোকাস দূরত্ব', 'focal length'),
      V('v', 'cm', 'বিম্বের দূরত্ব', 'image distance'),
      V('u', 'cm', 'বস্তুর দূরত্ব', 'object distance'),
    ],
    keyword: /(লেন্স|lens)/u,
    // u and v also name velocity symbols; only pick the lens when the sentence says so.
    requires: /(লেন্স|lens|1\s*\/\s*f)/u,
    solve: {
      f: (x) => (nums(x, ['u', 'v']) && x.u + x.v !== 0 ? (x.u * x.v) / (x.u + x.v) : null),
      u: (x) => (nums(x, ['f', 'v']) && x.v - x.f !== 0 ? (x.f * x.v) / (x.v - x.f) : null),
      v: (x) => (nums(x, ['f', 'u']) && x.u - x.f !== 0 ? (x.f * x.u) / (x.u - x.f) : null),
    },
  },
);

/** Rearranged form of each formula for the symbol being solved, written before the substitution. */
const SOLVED: Record<string, Record<string, string>> = {
  velocity: {
    v: 'v = u + at',
    u: 'u = v - at',
    a: 'a = \\frac{v-u}{t}',
    t: 't = \\frac{v-u}{a}',
  },
  force: { F: 'F = ma', m: 'm = \\frac{F}{a}', a: 'a = \\frac{F}{m}' },
  work: { W: 'W = Fs', F: 'F = \\frac{W}{s}', s: 's = \\frac{W}{F}' },
  momentum: { p: 'p = mv', m: 'm = \\frac{p}{v}', v: 'v = \\frac{p}{m}' },
  heat: {
    Q: 'Q = mc\\Delta T',
    m: 'm = \\frac{Q}{c\\Delta T}',
    c: 'c = \\frac{Q}{m\\Delta T}',
    dT: '\\Delta T = \\frac{Q}{mc}',
  },
  lens: {
    f: 'f = \\frac{uv}{u+v}',
    u: 'u = \\frac{fv}{v-f}',
    v: 'v = \\frac{fu}{u-f}',
  },
  ohm: { V: 'V = IR', I: 'I = \\frac{V}{R}', R: 'R = \\frac{V}{I}' },
  'electric-power': { P: 'P = VI', V: 'V = \\frac{P}{I}', I: 'I = \\frac{P}{V}' },
  kinetic: {
    K: 'K = \\frac{1}{2}mv^{2}',
    m: 'm = \\frac{2K}{v^{2}}',
    v: 'v = \\sqrt{\\frac{2K}{m}}',
  },
  potential: {
    U: 'U = mgh',
    m: 'm = \\frac{U}{gh}',
    g: 'g = \\frac{U}{mh}',
    h: 'h = \\frac{U}{mg}',
  },
  density: { 'ρ': '\\rho = \\frac{m}{V}', m: 'm = \\rho V', V: 'V = \\frac{m}{\\rho}' },
  wave: { v: 'v = f\\lambda', f: 'f = \\frac{v}{\\lambda}', 'λ': '\\lambda = \\frac{v}{f}' },
  period: { T: 'T = \\frac{1}{f}', f: 'f = \\frac{1}{T}' },
  'mech-power': { P: 'P = \\frac{W}{t}', W: 'W = Pt', t: 't = \\frac{W}{P}' },
  'square-area': { A: 'A = a^{2}', a: 'a = \\sqrt{A}' },
  moles: { n: 'n = \\frac{m}{M}', m: 'm = nM', M: 'M = \\frac{m}{n}' },
  molarity: { C: 'C = \\frac{n}{V}', n: 'n = CV', V: 'V = \\frac{n}{C}' },
};

/** The solved form as a plain arithmetic expression, so the substitution can be evaluated step by step. */
const SOLVED_PLAIN: Record<string, Record<string, string>> = {
  velocity: { v: 'u + a*t', u: 'v - a*t', a: '(v-u)/t', t: '(v-u)/a' },
  force: { F: 'm*a', m: 'F/a', a: 'F/m' },
  work: { W: 'F*s', F: 'W/s', s: 'W/F' },
  momentum: { p: 'm*v', m: 'p/v', v: 'p/m' },
  heat: { Q: 'm*c*dT', m: 'Q/(c*dT)', c: 'Q/(m*dT)', dT: 'Q/(m*c)' },
  lens: { f: '(u*v)/(u+v)', u: '(f*v)/(v-f)', v: '(f*u)/(u-f)' },
  ohm: { V: 'I*R', I: 'V/R', R: 'V/I' },
  'electric-power': { P: 'V*I', V: 'P/I', I: 'P/V' },
  kinetic: { K: '0.5*m*v^2', m: '(2*K)/(v^2)', v: '(2*K/m)^0.5' },
  potential: { U: 'm*g*h', m: 'U/(g*h)', g: 'U/(m*h)', h: 'U/(m*g)' },
  period: { T: '1/f', f: '1/T' },
  'mech-power': { P: 'W/t', W: 'P*t', t: 'W/P' },
  'square-area': { A: 'a*a', a: 'A^0.5' },
  moles: { n: 'm/M', m: 'n*M', M: 'm/n' },
  molarity: { C: 'n/V', n: 'C*V', V: 'n/C' },
};

type ArithNode =
  | { t: 'num'; v: number }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; l: ArithNode; r: ArithNode }
  | { t: 'neg'; e: ArithNode };

function parseArith(src: string): ArithNode | null {
  const s = src.replace(/\s+/g, '');
  let i = 0;
  const peek = (): string => s[i];

  function expr(): ArithNode | null {
    let left = term();
    if (!left) return null;
    while (peek() === '+' || peek() === '-') {
      const op = s[i++] as '+' | '-';
      const right = term();
      if (!right) return null;
      left = { t: 'bin', op, l: left, r: right };
    }
    return left;
  }

  function term(): ArithNode | null {
    let left = factor();
    if (!left) return null;
    while (peek() === '*' || peek() === '/') {
      const op = s[i++] as '*' | '/';
      const right = factor();
      if (!right) return null;
      left = { t: 'bin', op, l: left, r: right };
    }
    return left;
  }

  function factor(): ArithNode | null {
    const base = unary();
    if (!base) return null;
    if (peek() === '^') {
      i += 1;
      const exp = factor();
      return exp ? { t: 'bin', op: '^', l: base, r: exp } : null;
    }
    return base;
  }

  function unary(): ArithNode | null {
    if (peek() === '-') {
      i += 1;
      const e = unary();
      return e ? { t: 'neg', e } : null;
    }
    if (peek() === '+') {
      i += 1;
      return unary();
    }
    return primary();
  }

  function primary(): ArithNode | null {
    if (peek() === '(') {
      i += 1;
      const e = expr();
      if (!e || peek() !== ')') return null;
      i += 1;
      return e;
    }
    const start = i;
    while (i < s.length && /[0-9.]/.test(s[i])) i += 1;
    if (i === start) return null;
    const v = Number(s.slice(start, i));
    return Number.isFinite(v) ? { t: 'num', v } : null;
  }

  const node = expr();
  return node && i === s.length ? node : null;
}

function arithText(n: ArithNode): string {
  if (n.t === 'num') return fmt(n.v);
  if (n.t === 'neg') return `-${arithText(n.e)}`;
  const l = n.l.t === 'bin' ? `(${arithText(n.l)})` : arithText(n.l);
  const r = n.r.t === 'bin' ? `(${arithText(n.r)})` : arithText(n.r);
  return `${l}${n.op}${r}`;
}

function arithReduceOnce(n: ArithNode): { node: ArithNode; changed: boolean } {
  if (n.t === 'num') return { node: n, changed: false };
  if (n.t === 'neg') {
    if (n.e.t === 'num') return { node: { t: 'num', v: -n.e.v }, changed: true };
    const e = arithReduceOnce(n.e);
    return e.changed ? { node: { t: 'neg', e: e.node }, changed: true } : { node: n, changed: false };
  }
  const l = arithReduceOnce(n.l);
  if (l.changed) return { node: { ...n, l: l.node }, changed: true };
  const r = arithReduceOnce(n.r);
  if (r.changed) return { node: { ...n, r: r.node }, changed: true };
  if (n.l.t === 'num' && n.r.t === 'num') {
    const a = n.l.v;
    const b = n.r.v;
    let v: number;
    if (n.op === '+') v = a + b;
    else if (n.op === '-') v = a - b;
    else if (n.op === '*') v = a * b;
    else if (n.op === '/') {
      if (b === 0) return { node: n, changed: false };
      v = a / b;
    } else {
      v = Math.pow(a, b);
    }
    return Number.isFinite(v) ? { node: { t: 'num', v }, changed: true } : { node: n, changed: false };
  }
  return { node: n, changed: false };
}

/** Every intermediate line of an arithmetic expression, leftmost innermost operation first. */
function reduceArithmetic(expr: string, max = 10): string[] {
  let node = parseArith(expr);
  if (!node) return [];
  const out: string[] = [];
  for (let k = 0; k < max; k += 1) {
    out.push(arithText(node));
    if (node.t === 'num') break;
    const next = arithReduceOnce(node);
    if (!next.changed) break;
    node = next.node;
  }
  return out;
}

/* ------------------------------------------------------------------ molar mass */

/** Standard atomic weights (g/mol) for the elements a Class 9 textbook uses. */
export const ATOMIC_MASS: Record<string, number> = {
  H: 1.008, He: 4.003, Li: 6.94, Be: 9.012, B: 10.81, C: 12.011, N: 14.007, O: 15.999,
  F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06,
  Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078, Ti: 47.867, Cr: 51.996, Mn: 54.938, Fe: 55.845,
  Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Br: 79.904, Ag: 107.868, I: 126.904,
  Ba: 137.327, Pb: 207.2,
};

const MOLAR_NOISE = /(molar mass|molecular mass|molecular weight|মোলার ভর|আণবিক ভর|calculate|compute|find|the|of|বের করো|বের|করো)/giu;

/** M = Σ(count × atomic weight) for one chemical formula. Refuses an unknown element. */
export function molarMass(raw: string): ScienceResult {
  const cleaned = scienceNormalise(raw).replace(MOLAR_NOISE, ' ');
  const token = /[A-Z][A-Za-z0-9()]*/.exec(cleaned);
  if (!token) return { ok: false, error: 'no chemical formula found for the molar mass' };
  const formula = token[0];
  const counts = parseFormula(formula);
  if (!counts) return { ok: false, error: `"${formula}" is not a chemical formula` };
  const steps: MathStep[] = [{ latex: `\\mathrm{${formula.replace(/(\d+)/g, '_{$1}')}}`, note: 'formula' }];
  let total = 0;
  for (const [element, count] of counts) {
    const weight = ATOMIC_MASS[element];
    if (weight === undefined) return { ok: false, error: `unknown element "${element}" for molar mass` };
    total += weight * count;
    steps.push({ latex: `${element}: ${count} \\times ${weight} = ${fmt(weight * count)}`, note: `${element} contribution` });
  }
  const resultLatex = `M = ${fmt(total)}\\;\\text{g/mol}`;
  return { ok: true, outcome: { op: 'molar', title: 'Molar mass', steps, resultLatex } };
}

function detectMolar(text: string, raw: string): ScienceIntent | null {
  if (!/(মোলার ভর|আণবিক ভর|molar mass|molecular mass|molecular weight)/u.test(text)) return null;
  return { op: 'molar', input: raw };
}

/* ------------------------------------------------------------------ chemistry numerics */

const SI_UNIT: Record<string, string> = { P: 'Pa', V: 'm^3', n: 'mol', T: 'K' };

function toSI(key: string, field: { value: number; unit: string }): number | null {
  const { value, unit } = field;
  // A missing unit is never guessed for P, V or T: "P=1 V=2 T=27" read as pascal and cubic metres answered
  // 0.0089 mol instead of refusing, which is a wrong number a class would copy (ADR-153).
  if (key === 'P') {
    if (unit === 'pa') return value;
    if (unit === 'kpa') return value * 1000;
    if (unit === 'atm') return value * 101325;
    if (unit === 'mmhg') return value * 133.322;
    return null;
  }
  if (key === 'V') {
    if (unit === 'm3' || unit === 'm^3' || unit === 'm³') return value;
    if (unit === 'l') return value / 1000;
    if (unit === 'ml') return value / 1e6;
    return null;
  }
  if (key === 'T') {
    if (unit === 'k') return value;
    if (unit === 'c' || unit === '°c') return value + 273.15;
    return null;
  }
  if (!unit || unit === 'mol') return value;
  return null;
}

function gasLaw(rest: string): ScienceResult {
  const raw: Record<string, { value: number; unit: string }> = {};
  for (const part of rest.split(',')) {
    const m = /^([PVnT])\s*=\s*(-?\d+(?:\.\d+)?)\s*([A-Za-z°³^0-9]+)?$/.exec(part.trim());
    if (m) raw[m[1]] = { value: Number(m[2]), unit: (m[3] ?? '').toLowerCase() };
  }
  const keys = ['P', 'V', 'n', 'T'];
  const missing = keys.filter((k) => !(k in raw));
  if (missing.length !== 1) {
    return {
      ok: false,
      error: 'give exactly three of P, V, n and T, e.g. P=1atm V=24.9L n=1',
      needsConfirmation: true,
      question: 'P, V, n, T-এর তিনটি মান দিন (এককসহ) / give three of P, V, n, T with units',
    };
  }
  const values: Record<string, number> = {};
  const conversionSteps: MathStep[] = [];
  const unitless = Object.entries(raw)
    .filter(([k, f]) => k !== 'n' && !f.unit)
    .map(([k]) => k);
  if (unitless.length > 0) {
    // refusing is the answer: Pa, m³ and K are not what a class means by a bare "P=1"
    return {
      ok: false,
      error: `give a unit for ${unitless.join(', ')} — e.g. P=1atm V=2L T=27°C`,
      needsConfirmation: true,
      question:
        `${unitless.join(', ')}-এর একক দিন (atm/Pa, L/m³, °C/K) — একক ছাড়া মান ধরে নেওয়া হয় না / ` +
        `give a unit for ${unitless.join(', ')}; a bare number is not guessed`,
    };
  }
  for (const [k, f] of Object.entries(raw)) {
    const si = toSI(k, f);
    if (si === null) return { ok: false, error: `unknown unit "${f.unit}" for ${k}` };
    values[k] = si;
    if (f.unit && si !== f.value) {
      conversionSteps.push({
        latex: `${k} = ${fmt(f.value)}\\;\\text{${f.unit}} = ${fmt(si)}\\;\\text{${SI_UNIT[k]}}`,
        note: 'to SI',
      });
    }
  }
  const target = missing[0];
  const R = 8.314;
  const P = values.P as number;
  const V = values.V as number;
  const n = values.n as number;
  const T = values.T as number;
  let value: number;
  let rearranged: string;
  switch (target) {
    case 'P':
      value = (n * R * T) / V;
      rearranged = 'P = \\frac{nRT}{V}';
      break;
    case 'V':
      value = (n * R * T) / P;
      rearranged = 'V = \\frac{nRT}{P}';
      break;
    case 'n':
      value = (P * V) / (R * T);
      rearranged = 'n = \\frac{PV}{RT}';
      break;
    default:
      value = (P * V) / (n * R);
      rearranged = 'T = \\frac{PV}{nR}';
      break;
  }
  if (!Number.isFinite(value)) {
    return { ok: false, error: 'the given values do not determine this quantity' };
  }
  let resultLatex = `${target} = ${fmt(value)}\\;\\text{${SI_UNIT[target]}}`;
  if (target === 'P') resultLatex += ` = ${fmt(value / 101325)}\\;\\text{atm}`;
  else if (target === 'V') resultLatex += ` = ${fmt(value * 1000)}\\;\\text{L}`;
  else if (target === 'T') resultLatex += ` = ${fmt(value - 273.15)}\\;^{\\circ}\\text{C}`;
  return {
    ok: true,
    outcome: {
      op: 'chem',
      title: 'Gas law',
      steps: [
        { latex: 'PV = nRT', note: 'formula' },
        { latex: rearranged, note: 'rearranged' },
        { latex: 'R = 8.314\\;\\text{J mol}^{-1}\\text{K}^{-1}', note: 'gas constant' },
        ...conversionSteps,
      ],
      resultLatex,
    },
  };
}

/** A formula a class names in words. Ordered longest-first so `কার্বন ডাই অক্সাইড` is not read as carbon. */
const CHEM_NAMES: Array<[RegExp, string]> = [
  [/(?:carbon\s+dioxide|কার্বন\s*ডাই\s*অক্সাইড)/iu, 'CO2'],
  [/(?:sulphuric\s+acid|sulfuric\s+acid|সালফিউরিক\s*অ্যাসিড)/iu, 'H2SO4'],
  [/(?:calcium\s+carbonate|ক্যালসিয়াম\s*কার্বনেট)/iu, 'CaCO3'],
  [/(?:sodium\s+chloride|সোডিয়াম\s*ক্লোরাইড|খাবার\s*লবণ)/iu, 'NaCl'],
  [/(?:glucose|গ্লুকোজ)/iu, 'C6H12O6'],
  [/(?:ammonia|অ্যামোনিয়া)/iu, 'NH3'],
  [/(?:methane|মিথেন)/iu, 'CH4'],
  [/(?:oxygen|অক্সিজেন)/iu, 'O2'],
  [/(?:nitrogen|নাইট্রোজেন)/iu, 'N2'],
  [/(?:hydrogen|হাইড্রোজেন)/iu, 'H2'],
  [/(?:water|জল|পানি)/iu, 'H2O'],
];

/** `water` → `H2O`, so "percentage composition of water" is a chemistry question and not a ratio of nothing. */
export function chemFormula(raw: string): string {
  for (const [pattern, formula] of CHEM_NAMES) if (pattern.test(raw)) return formula;
  return raw.trim();
}

function percentComposition(rest: string): ScienceResult {
  const [formulaRaw, elementRaw] = rest.split(':');
  const formula = chemFormula(formulaRaw ?? '');
  const element = (elementRaw ?? '').trim();
  if (!formula) return { ok: false, error: 'give a formula, e.g. H2O' };
  const counts = parseFormula(formula);
  if (!counts) return { ok: false, error: `"${formula}" is not a chemical formula` };
  let total = 0;
  for (const [el, c] of counts) {
    const weight = ATOMIC_MASS[el];
    if (weight === undefined) return { ok: false, error: `unknown element "${el}"` };
    total += weight * c;
  }
  // no element named: the question is the composition, so every element is reported in formula order
  const elements = element ? [element] : [...counts.keys()];
  const parts: Array<{ element: string; count: number; part: number; percent: number }> = [];
  for (const el of elements) {
    const count = counts.get(el);
    const weight = ATOMIC_MASS[el];
    if (!count) return { ok: false, error: `${el} is not in ${formula}` };
    if (weight === undefined) return { ok: false, error: `unknown element "${el}"` };
    const part = weight * count;
    parts.push({ element: el, count, part, percent: Math.round((part / total) * 10000) / 100 });
  }
  return {
    ok: true,
    outcome: {
      op: 'chem',
      title: element ? `Percentage of ${element} in ${formula}` : `Percentage composition of ${formula}`,
      steps: [
        { latex: `M = ${fmt(total)}\\;\\text{g/mol}`, note: 'molar mass' },
        ...parts.map((row) => ({
          latex: `${row.element}: ${row.count} \\times ${fmt(ATOMIC_MASS[row.element] as number)} = ${fmt(row.part)}`,
          note: `${row.element} contribution`,
        })),
      ],
      resultLatex: parts.map((row) => `\\text{${row.element}} = ${fmt(row.percent)}\\%`).join(',\\quad '),
    },
  };
}

/** `gas:P=...,V=...,n=...` or `percent:H2O:H`. */
export function chemNumeric(spec: string): ScienceResult {
  const idx = spec.indexOf(':');
  if (idx < 0) return { ok: false, error: 'the chemistry command is missing its arguments' };
  const kind = spec.slice(0, idx);
  const rest = spec.slice(idx + 1);
  if (kind === 'gas') return gasLaw(rest);
  if (kind === 'percent') return percentComposition(rest);
  return { ok: false, error: `unknown chemistry operation: ${kind}` };
}

function detectChemNumeric(text: string, raw: string): ScienceIntent | null {
  let m = /percentage\s+of\s+([A-Z][a-z]?)\s+in\s+([A-Z][A-Za-z0-9()]*)/i.exec(raw);
  if (m) return { op: 'chem', input: `percent:${m[2]}:${m[1]}` };
  // "percentage composition of water" names no element: the whole composition is the answer (ADR-153)
  m = /(?:percentage\s+composition\s+of|percent\s+composition\s+of|composition\s+of)\s+([A-Za-z\u0980-\u09FF][A-Za-z0-9()\u0980-\u09FF]*)/iu.exec(raw);
  if (m) return { op: 'chem', input: `percent:${m[1]}:` };
  m = /([A-Z][A-Za-z0-9()]*)\s*(?:তে|এ|ে)\s*([A-Z][a-z]?)\s*এর\s*(?:শতকরা|শতাংশ)/u.exec(raw);
  if (m) return { op: 'chem', input: `percent:${m[1]}:${m[2]}` };
  // Bengali genitive: "H2O এর শতকরা সংযুক্তি", "জলের শতকরা গঠন". A Latin name needs two characters, so a lone `H`
  // before `এর` stays a one-element question for the pattern above, and the Bengali part needs two letters so `এর`
  // itself is never read as a formula
  m = /([A-Za-z][A-Za-z0-9()]+|[\u0980-\u09FF]{2,})\s*(?:এর|ের|র)\s*(?:শতকরা|শতাংশ)/u.exec(raw);
  if (m) return { op: 'chem', input: `percent:${m[1]}:` };
  if (/(gas\s*law|গ্যাস\s*সমীকরণ|pv\s*=\s*nrt)/i.test(text)) {
    const fields: string[] = [];
    const re = /([PVnT])\s*=\s*(-?\d+(?:\.\d+)?)\s*(kpa|mmhg|atm|m\^3|m³|m3|ml|l|pa|k|°c|c)?/gi;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(scienceNormalise(raw))) !== null) {
      const key = mm[1].toLowerCase() === 'n' ? 'n' : mm[1].toUpperCase();
      fields.push(`${key}=${mm[2]}${(mm[3] ?? '').toLowerCase()}`);
    }
    if (fields.length === 3) return { op: 'chem', input: `gas:${fields.join(',')}` };
    return null;
  }
  return null;
}
