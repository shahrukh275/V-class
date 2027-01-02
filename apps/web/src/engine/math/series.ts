/**
 * Maclaurin series for the offline engine (ADR-134). A school board asks for `e^x`, `sin x`, `cos x`, `ln(1+x)`
 * and `1/(1-x)` far more often than for anything exotic, and each of those has exact rational coefficients — so the
 * engine writes them with `Frac` and needs no Python. Anything outside the table throws, and `runMathActionWithAi`
 * still escalates it to the SymPy sidecar.
 */
import { Frac } from './fraction';
import { latex, linearForm, mul, num, parse, power, variable, type Expr } from './symbolic';
import type { MathOutcome } from './solver';

/** Five terms is what fits a board line; more is a textbook, not a lesson. */
export const DEFAULT_SERIES_TERMS = 5;
const MAX_SERIES_TERMS = 8;

export interface SeriesQuestion {
  /** the function as the teacher said it, e.g. `e^x`, `sin(2x)`, `1/(1-x)` */
  source: string;
  /** how many terms to write, counting the constant term */
  terms: number;
  v: string;
}

const SERIES_VERB = /(series|maclaurin|taylor|ধারা|বিস্তার|শ্রেণি)/iu;
// Latin words need word boundaries — without them "in" eats the middle of "sin" — and Bengali words do not have
// JS word boundaries at all, so the two lists are applied separately.
const SERIES_NOISE_LATIN = /\b(series|maclaurin|taylor|expansion|expand|of|the|as|in|powers?|terms?|write|find)\b/giu;
const SERIES_NOISE_BN = /(এর|ধারা|বিস্তার|শ্রেণি|পদ|পর্যন্ত|করে|করো|দেখাও|লেখো|লিখো|ম্যাকলরিন)/gu;

/** `cos x` written without brackets is what a teacher says, so it is closed up before the parser sees it. */
const LOOSE_FUNCTION = /^(sin|cos|tan|cot|sec|csc|ln|log|exp|sqrt)\s+(.+)$/iu;

/** Bengali digits are what a Bengali teacher writes, so `৪ পদ` counts as four. */
function asciiDigits(raw: string): string {
  return raw.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

/** `to 5 terms`, `৫ পদ পর্যন্ত`, `n=6`, `up to 4`. */
function termCount(raw: string): { terms: number; rest: string } {
  raw = asciiDigits(raw);
  const patterns = [
    /(?:^|\s)(?:to|upto|up\s+to|till|until)\s+(\d+)/iu,
    /(?:^|\s)(\d+)\s*(?:terms?|পদ)/iu,
    /(?:^|\s)n\s*=\s*(\d+)/iu,
  ];
  for (const pattern of patterns) {
    const found = pattern.exec(raw);
    if (found) {
      const count = Number(found[1]);
      if (Number.isFinite(count) && count >= 1) {
        return { terms: Math.min(MAX_SERIES_TERMS, count), rest: raw.replace(found[0], ' ') };
      }
    }
  }
  return { terms: DEFAULT_SERIES_TERMS, rest: raw };
}

/** Read a spoken or typed series request; null when the sentence is not about a series. */
export function seriesFromSentence(raw: string): SeriesQuestion | null {
  if (!SERIES_VERB.test(raw)) return null;
  const { terms, rest } = termCount(raw);
  let source = rest
    .replace(SERIES_NOISE_LATIN, ' ')
    .replace(SERIES_NOISE_BN, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:=,-]+|[\s:?।.]+$/g, '')
    .trim();
  const loose = LOOSE_FUNCTION.exec(source);
  if (loose) source = `${loose[1]}(${loose[2]})`;
  if (!source) return null;
  // "আজকের ধারা শেষ" is a sentence with the word ধারা in it, not an expansion: the part left has to be a written
  // expression the parser accepts, and a Bengali word never is
  if (!/^[\x20-\x7e]+$/.test(source)) return null;
  try {
    const parsed = parse(source);
    // only a function the table owns is claimed here: "বিস্তার করো x^2" stays with the plain expand verb, which is the
    // right owner for a polynomial
    if (!classify(parsed.expr, parsed.v)) return null;
  } catch {
    return null;
  }
  return { source, terms, v: 'x' };
}

type SeriesKind = 'exp' | 'sin' | 'cos' | 'ln1p' | 'geometric';

/** The `u` in `ln(1+u)` or `1/(1-u)`, when the argument is written as `1 + u`. */
function onePlus(terms: Expr[]): { one: Expr; rest: Expr } | null {
  const one = terms.find((term) => term.k === 'num' && term.v.equals(Frac.ONE));
  const rest = terms.find((term) => term !== one);
  return one && rest ? { one, rest } : null;
}

function classify(expr: Expr, v: string): { kind: SeriesKind; arg: Expr } | null {
  if (expr.k === 'fn' && expr.name === 'exp') return { kind: 'exp', arg: expr.arg };
  if (expr.k === 'fn' && (expr.name === 'sin' || expr.name === 'cos')) return { kind: expr.name, arg: expr.arg };
  if (expr.k === 'fn' && expr.name === 'ln' && expr.arg.k === 'add') {
    const split = onePlus(expr.arg.terms);
    return split ? { kind: 'ln1p', arg: split.rest } : null;
  }
  if (expr.k === 'pow' && expr.base.k === 'const' && expr.base.name === 'e') return { kind: 'exp', arg: expr.exp };
  if (expr.k === 'pow' && expr.exp.k === 'num' && expr.exp.v.equals(new Frac(-1)) && expr.base.k === 'add') {
    const split = onePlus(expr.base.terms);
    if (!split) return null;
    // 1/(1-u): the literal `-u` is `mul(-1, u)`, so the argument of the geometric series is `u`
    const negative = split.rest.k === 'mul' && split.rest.factors.some((f) => f.k === 'num' && f.v.isNegative());
    const u = negative ? mul(num(-1), split.rest) : split.rest;
    return linearForm(u, v) ? { kind: 'geometric', arg: u } : null;
  }
  return null;
}

function factorial(k: number): Frac {
  let value = Frac.ONE;
  for (let i = 2; i <= k; i += 1) value = value.mul(new Frac(i));
  return value;
}

/** The exact coefficient of term k in the table entry — never a float. */
export function seriesCoefficient(kind: SeriesKind, k: number): Frac {
  switch (kind) {
    case 'exp':
      return Frac.ONE.div(factorial(k));
    case 'sin':
      if (k % 2 === 0) return Frac.ZERO;
      return new Frac(k % 4 === 1 ? 1 : -1).div(factorial(k));
    case 'cos':
      if (k % 2 === 1) return Frac.ZERO;
      return new Frac(k % 4 === 0 ? 1 : -1).div(factorial(k));
    case 'ln1p':
      if (k === 0) return Frac.ZERO;
      return new Frac(k % 2 === 1 ? 1 : -1, k);
    case 'geometric':
      return Frac.ONE;
  }
}

const FORMULA: Record<SeriesKind, string> = {
  exp: 'e^{u}=\\sum_{k=0}^{\\infty}\\frac{u^{k}}{k!}',
  sin: '\\sin u=\\sum_{k=0}^{\\infty}\\frac{(-1)^{k}u^{2k+1}}{(2k+1)!}',
  cos: '\\cos u=\\sum_{k=0}^{\\infty}\\frac{(-1)^{k}u^{2k}}{(2k)!}',
  ln1p: '\\ln(1+u)=\\sum_{k=1}^{\\infty}\\frac{(-1)^{k+1}u^{k}}{k}',
  geometric: '\\frac{1}{1-u}=\\sum_{k=0}^{\\infty}u^{k}',
};

/**
 * Write the first `terms` terms of a Maclaurin series. Throws for anything outside the table so the caller can
 * escalate to SymPy instead of printing a wrong expansion.
 */
export function series(question: SeriesQuestion, bn = true): MathOutcome {
  const parsed = parse(question.source);
  const found = classify(parsed.expr, parsed.v);
  if (!found) throw new Error('this expansion needs the maths service');
  const line = linearForm(found.arg, parsed.v);
  // the k-th power of `a v + b` needs a binomial expansion, which is a different table: a shifted argument is
  // escalated rather than printed with coefficients the board cannot follow
  if (!line || !line.b.isZero()) throw new Error('this expansion needs the maths service');

  // `terms` counts the terms the board actually writes: `sin x to 5 terms` is x, x³/3!, x⁵/5! and not five slots
  // with two of them zero. The loop bound is a guard, not a limit.
  const written: { sign: 1 | -1; body: string }[] = [];
  for (let k = 0; k < question.terms * 3 + 3 && written.length < question.terms; k += 1) {
    const coefficient = seriesCoefficient(found.kind, k);
    if (coefficient.isZero()) continue;
    // the inner argument may be `2x`, so the k-th power carries a^k as well
    const value = coefficient.mul(line.a.pow(k));
    const magnitude = value.isNegative() ? value.neg() : value;
    written.push({ sign: value.isNegative() ? -1 : 1, body: latex(mul(num(magnitude), power(variable(parsed.v), num(k)))) });
  }
  if (written.length === 0) throw new Error('this expansion needs the maths service');

  // ascending order, as a textbook prints it: 1 + x + x²/2 — `add()` would sort the constant to the end
  const [first, ...others] = written;
  const resultLatex =
    (first.sign === 1 ? first.body : `-${first.body}`) +
    others.map((term) => ` ${term.sign === 1 ? '+' : '-'} ${term.body}`).join('') +
    ' + \\cdots';
  return {
    op: 'series',
    title: bn ? `ধারা · series (${question.terms} পদ)` : `series (${question.terms} terms)`,
    steps: [
      {
        latex: `f(${parsed.v}) = ${latex(parsed.expr)}`,
        note: bn ? 'যে অপেক্ষককে বিস্তার করতে হবে' : 'the function to expand',
      },
      { latex: FORMULA[found.kind], note: bn ? 'ম্যাকলরিন ধারা' : 'Maclaurin series' },
      {
        latex: resultLatex,
        note: bn ? `প্রথম ${question.terms} পদ` : `the first ${question.terms} term${question.terms === 1 ? '' : 's'}`,
      },
    ],
    resultLatex,
  };
}

/** A convenience for a caller that holds a sentence rather than a parsed question. */
export function seriesFromText(raw: string, bn = true): MathOutcome {
  const question = seriesFromSentence(raw) ?? seriesFromExpression(raw);
  if (!question) throw new Error('this expansion needs the maths service');
  return series(question, bn);
}

/**
 * The `series` op arrives as `"<expression> to <n> terms"` from the intent layer, which has already decided that the
 * sentence is about a series — so the verb word is not required here.
 */
function seriesFromExpression(raw: string): SeriesQuestion | null {
  const { terms, rest } = termCount(raw);
  let source = rest
    .replace(/\b(terms?|পদ)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const loose = LOOSE_FUNCTION.exec(source);
  if (loose) source = `${loose[1]}(${loose[2]})`;
  if (!source) return null;
  try {
    const parsed = parse(source);
    // only a function the table owns is claimed here: "বিস্তার করো x^2" stays with the plain expand verb, which is the
    // right owner for a polynomial
    if (!classify(parsed.expr, parsed.v)) return null;
  } catch {
    return null;
  }
  return { source, terms, v: 'x' };
}
