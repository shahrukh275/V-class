/**
 * Exact limits for the offline engine. A limit at a point where the expression is defined is just a
 * substitution, and a limit at ±∞ of a polynomial or a rational is its dominant term — both are exact
 * with `Frac`, so the class needs no Python for them. A form that needs a real cancellation (0/0), a
 * transcendental value or a series is refused, and `runMathActionWithAi` escalates it to SymPy.
 */

import { Frac } from './fraction';
import { latex, num, parse, power, type Expr } from './symbolic';
import type { MathOutcome } from './solver';

export type LimitTarget = { kind: 'at'; value: Frac } | { kind: 'inf'; sign: 1 | -1 };

/** The question a limit sentence asks: the expression and the point it approaches. */
export type LimitQuestion = { expr: string; target: LimitTarget; v: string };

const POSITIVE_INFINITY = /^(?:∞|\+∞|\+infinity|infinity|inf|অসীম)$/iu;
const NEGATIVE_INFINITY = /^(?:-∞|−∞|-infinity|-inf|-অসীম)$/iu;

/** An exact number: `2`, `-3`, `1/2`, `-2.5`. No float arithmetic anywhere. */
function toFrac(text: string): Frac | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const negative = /^[-−]/.test(trimmed);
  const body = trimmed.replace(/^[-−]\s*/, '');
  const fraction = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+)$/.exec(body);
  if (fraction) {
    const top = toFrac(fraction[1]);
    if (!top) return null;
    const value = top.div(new Frac(BigInt(fraction[2])));
    return negative ? value.neg() : value;
  }
  const decimal = /^(\d+)(?:\.(\d+))?$/.exec(body);
  if (!decimal) return null;
  const digits = decimal[2] ?? '';
  const scale = 10n ** BigInt(digits.length);
  const whole = BigInt(decimal[1]) * scale + (digits ? BigInt(digits) : 0n);
  const value = new Frac(whole, scale);
  return negative ? value.neg() : value;
}

/** The target of `x → 2`, `x → -1/2`, `x → ∞`. */
export function parseLimitTarget(raw: string): LimitTarget | null {
  const text = raw
    .trim()
    .replace(/^[=(]\s*/, '')
    .replace(/\s*\)$/, '')
    .trim();
  if (POSITIVE_INFINITY.test(text)) return { kind: 'inf', sign: 1 };
  if (NEGATIVE_INFINITY.test(text)) return { kind: 'inf', sign: -1 };
  const value = toFrac(text);
  return value ? { kind: 'at', value } : null;
}

const LIMIT_VERB = /(সীমা|লিমিট|limit)/iu;
const LIMIT_AT = /(?:->|→|tends\s+to|এর\s+দিকে|যায়|x\s*=\s*)/iu;
const LIMIT_NOISE = /(সীমা|লিমিট|limit|এর|এক্স|of|as|when|যখন|নির্ণয়|করো|কর|খুঁজে|বের)/giu;

/** A spoken limit: "x^2 + 1 এর লিমিট x = 2", "limit of x^2/x as x tends to infinity". */
export function limitFromSentence(raw: string): LimitQuestion | null {
  if (!LIMIT_VERB.test(raw)) return null;
  const marker = LIMIT_AT.exec(raw);
  if (!marker) return null;
  const left = raw
    .slice(0, marker.index)
    .replace(LIMIT_NOISE, ' ')
    .replace(/[,;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // "as x tends to" and "x এর দিকে" leave the variable behind: it names the approach, not the expression
    .replace(/\s+[A-Za-z]$/, '')
    .trim();
  const right = raw.slice(marker.index + marker[0].length);
  const target = parseLimitTarget(/^[^,;]*/.exec(right)?.[0] ?? '');
  if (!left || !target) return null;
  try {
    const { v } = parse(left);
    return { expr: left, target, v };
  } catch {
    return null;
  }
}

/**
 * The question an engine input asks. It is either the teacher's sentence or the form the intent builds
 * (`"x^2 + 1 @ 2"`), so the same question always reads the same way.
 */
export function parseLimitQuestion(input: string): LimitQuestion | null {
  const raw = input.trim();
  if (!raw) return null;
  const at = raw.lastIndexOf('@');
  if (at > 0) {
    const expr = raw.slice(0, at).trim();
    const target = parseLimitTarget(raw.slice(at + 1));
    if (!expr || !target) return null;
    try {
      const { v } = parse(expr);
      return { expr, target, v };
    } catch {
      return null;
    }
  }
  return limitFromSentence(raw);
}

function parseExpression(src: string): Expr {
  try {
    return parse(src).expr;
  } catch (error) {
    throw new Error(`this expression is outside the offline table · এই রাশিটি অফলাইনে করা যায় না, SymPy লাগবে (${error instanceof Error ? error.message : 'parse'})`);
  }
}

const needsSympy = (why: string): never => {
  throw new Error(`${why} · এই সীমাটির জন্য SymPy লাগবে`);
};

/** The exact value of an expression at `v = value`. Anything inexact here is refused, not approximated. */
function substitute(expr: Expr, v: string, value: Frac): Frac {
  switch (expr.k) {
    case 'num':
      return expr.v;
    case 'const':
      return needsSympy('a limit with π or e in it');
    case 'var':
      if (expr.name === v) return value;
      return needsSympy(`this limit depends on ${expr.name}, not only on ${v}`);
    case 'add': {
      let total = Frac.ZERO;
      for (const term of expr.terms) total = total.add(substitute(term, v, value));
      return total;
    }
    case 'mul': {
      let total = Frac.ONE;
      for (const factor of expr.factors) {
        const part = substitute(factor, v, value);
        if (part.isZero()) return needsSympy(`${v} = ${value.toString()} keeps the divisor at zero`);
        total = total.mul(part);
      }
      return total;
    }
    case 'pow': {
      const base = substitute(expr.base, v, value);
      const exponent = substitute(expr.exp, v, value);
      if (!exponent.isInteger()) return needsSympy('a fractional power');
      const k = Number(exponent.n);
      if (k < 0) {
        if (base.isZero()) return needsSympy(`${v} = ${value.toString()} keeps the divisor at zero`);
        return Frac.ONE.div(base.pow(-k));
      }
      return base.pow(k);
    }
    default:
      return needsSympy(`a limit of ${expr.k}`);
  }
}

type Shape = { deg: number; lead: Frac };

/** The degree and leading coefficient of a polynomial, or null when the expression is not one. */
export function polyShape(expr: Expr, v: string): Shape | null {
  switch (expr.k) {
    case 'num':
      return expr.v.isZero() ? null : { deg: 0, lead: expr.v };
    case 'var':
      return expr.name === v ? { deg: 1, lead: Frac.ONE } : null;
    case 'add': {
      let best: Shape | null = null;
      let atBest = Frac.ZERO;
      for (const term of expr.terms) {
        const shape = polyShape(term, v);
        if (!shape) return null;
        if (!best || shape.deg > best.deg) {
          best = shape;
          atBest = shape.lead;
        } else if (shape.deg === best.deg) {
          atBest = atBest.add(shape.lead);
        }
      }
      if (!best || atBest.isZero()) return null;
      return { deg: best.deg, lead: atBest };
    }
    case 'mul': {
      let deg = 0;
      let lead = Frac.ONE;
      for (const factor of expr.factors) {
        const shape = polyShape(factor, v);
        if (!shape) return null;
        deg += shape.deg;
        lead = lead.mul(shape.lead);
      }
      return lead.isZero() ? null : { deg, lead };
    }
    case 'pow': {
      if (expr.exp.k !== 'num' || !expr.exp.v.isInteger()) return null;
      const k = Number(expr.exp.v.n);
      if (k < 0) return null;
      const base = polyShape(expr.base, v);
      if (!base) return null;
      const lead = base.lead.pow(k);
      return lead.isZero() ? null : { deg: base.deg * k, lead };
    }
    default:
      return null;
  }
}

/** `1/x` is `x^-1`: the base and the exponent when a factor is a negative integer power, else null. */
function negativePower(factor: Expr): { base: Expr; k: number } | null {
  if (factor.k !== 'pow' || factor.exp.k !== 'num') return null;
  if (!factor.exp.v.isInteger()) return null;
  const k = Number(factor.exp.v.n);
  return k < 0 ? { base: factor.base, k } : null;
}

/** A product split into its top and bottom, so `p(x)/q(x)` can be compared by degree. */
function rationalShape(expr: Expr, v: string): { top: Shape; bottom: Shape } | null {
  const factors = expr.k === 'mul' ? expr.factors : [expr];
  let top: Shape = { deg: 0, lead: Frac.ONE };
  let bottom: Shape = { deg: 0, lead: Frac.ONE };
  for (const factor of factors) {
    const inverted = negativePower(factor);
    const shape =
      inverted !== null ? polyShape(power(inverted.base, num(-inverted.k)), v) : polyShape(factor, v);
    if (!shape) return null;
    if (inverted) {
      bottom = { deg: bottom.deg + shape.deg, lead: bottom.lead.mul(shape.lead) };
    } else {
      top = { deg: top.deg + shape.deg, lead: top.lead.mul(shape.lead) };
    }
  }
  return { top, bottom };
}

const signOf = (value: Frac): 1 | -1 | 0 => (value.isZero() ? 0 : value.isNegative() ? -1 : 1);

function targetLatex(target: LimitTarget): string {
  if (target.kind === 'inf') return target.sign === 1 ? '\\infty' : '-\\infty';
  return target.value.toString();
}

/**
 * The limit the class sees, as an answer script: the question, the substitution or the degree comparison,
 * then the value. It throws rather than guessing when the expression is outside the table.
 */
export function limit(src: string): MathOutcome {
  const question = parseLimitQuestion(src);
  if (!question) throw new Error('the limit needs an expression and a point · রাশি আর বিন্দু দুটোই দরকার');
  const { v } = question;
  const expr = parseExpression(question.expr);
  const pretty = latex(expr);
  const steps: MathOutcome['steps'] = [
    { latex: `\\lim_{${v} \\to ${targetLatex(question.target)}} ${pretty}`, note: 'given' },
  ];

  if (question.target.kind === 'at') {
    const value = substitute(expr, v, question.target.value);
    steps.push({ latex: `${pretty} = ${value.toString()}`, note: `${v} = ${question.target.value.toString()} বসালে` });
    steps.push({ latex: value.toString(), note: 'limit' });
    return {
      op: 'limit',
      title: `সীমা · limit (${v} → ${question.target.value.toString()})`,
      steps,
      resultLatex: value.toString(),
    };
  }

  const shape = rationalShape(expr, v);
  if (!shape) throw needsSympy('a limit at infinity of this form');
  if (shape.top.deg < shape.bottom.deg) {
    steps.push({
      latex: `\\text{top degree } ${shape.top.deg} < \\text{bottom } ${shape.bottom.deg}`,
      note: 'ডিগ্রি তুলনা',
    });
    steps.push({ latex: '0', note: 'limit' });
    return { op: 'limit', title: `সীমা · limit (${v} → ∞)`, steps, resultLatex: '0' };
  }
  if (shape.top.deg === shape.bottom.deg) {
    const value = shape.top.lead.div(shape.bottom.lead);
    steps.push({
      latex: `\\frac{${shape.top.lead.toString()}}{${shape.bottom.lead.toString()}}`,
      note: 'শীর্ষ সহগের অনুপাত',
    });
    steps.push({ latex: value.toString(), note: 'limit' });
    return { op: 'limit', title: `সীমা · limit (${v} → ∞)`, steps, resultLatex: value.toString() };
  }
  const odd = (shape.top.deg - shape.bottom.deg) % 2 === 1;
  const leadSign = signOf(shape.top.lead.mul(shape.bottom.lead));
  const finalSign = odd && question.target.sign === -1 ? -leadSign : leadSign;
  const answer = finalSign >= 0 ? '\\infty' : '-\\infty';
  steps.push({
    latex: `\\text{top degree } ${shape.top.deg} > \\text{bottom } ${shape.bottom.deg}`,
    note: 'ডিগ্রি তুলনা',
  });
  steps.push({ latex: answer, note: 'limit' });
  return {
    op: 'limit',
    title: `সীমা · limit (${v} → ${question.target.sign === 1 ? '∞' : '-∞'})`,
    steps,
    resultLatex: answer,
  };
}

/** The engine form of a parsed question, so a sentence and its re-say produce the same input string. */
export function limitInput(question: LimitQuestion): string {
  const target =
    question.target.kind === 'at' ? question.target.value.toString() : question.target.sign === 1 ? 'inf' : '-inf';
  return `${question.expr} @ ${target}`;
}
