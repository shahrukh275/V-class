/**
 * Exact limits for the offline engine. A limit at a point where the expression is defined is just a
 * substitution, and a limit at ±∞ of a polynomial or a rational is its dominant term — both are exact
 * with `Frac`, so the class needs no Python for them. A form that needs a real cancellation (0/0), a
 * transcendental value or a series is refused, and `runMathActionWithAi` escalates it to SymPy.
 */

import { Frac } from './fraction';
import { limitBySeries, seriesLatex } from './limit-series';
import { add, latex, mul, num, parse, power, variable, type Expr } from './symbolic';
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

// `lim` is how a teacher writes it on the board, so it counts as the verb too
const LIMIT_VERB = /(সীমা|লিমিট|\blim(?:it)?\b)/iu;
const LIMIT_AT = /(?:->|→|tends\s+to|এর\s+দিকে|যায়|x\s*=\s*)/iu;
const LIMIT_NOISE = /(সীমা|লিমিট|\blim(?:it)?\b|এর|এক্স|of|as|when|যখন|নির্ণয়|করো|কর|খুঁজে|বের)/giu;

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

  const wholeTarget = parseLimitTarget(/^[^,;]*/.exec(right)?.[0] ?? '');
  // `lim x→0 …` leaves the variable being approached in `left`, and then the remainder is not a bare target
  if (left && !(/^[A-Za-z]$/.test(left) && !wholeTarget)) {
    const target = wholeTarget;
    if (!target) return null;
    try {
      const { v } = parse(left);
      return { expr: left, target, v };
    } catch {
      return null;
    }
  }

  // `lim x→0 sin(x)/x` puts the arrow first and the expression after it, which is how a board writes it. The
  // target is the leading number (or ∞) and the expression is what follows it.
  const tokens = right.trim().split(/\s+/);
  let target: LimitTarget | null = null;
  let used = 0;
  for (let count = 1; count <= Math.min(tokens.length, 2) && !target; count++) {
    const parsed = parseLimitTarget(tokens.slice(0, count).join(' '));
    if (parsed) {
      target = parsed;
      used = count;
    }
  }
  if (!target) return null;
  const expression = tokens.slice(used).join(' ').trim();
  if (!expression) return null;
  try {
    const { v } = parse(expression);
    return { expr: expression, target, v };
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

/** A polynomial in one variable as coefficients by degree; `[a, b, c]` is `a + bx + cx²`. */
type Poly = Frac[];

/** Above this the cancellation is refused: a class writes cubics on a board, not a degree-9 factorisation. */
const MAX_LIMIT_DEGREE = 8;

function trimPoly(p: Poly): Poly {
  const out = [...p];
  while (out.length > 1 && out[out.length - 1].isZero()) out.pop();
  return out;
}

function polyAdd(a: Poly, b: Poly): Poly {
  const out: Poly = [];
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    out.push((a[i] ?? Frac.ZERO).add(b[i] ?? Frac.ZERO));
  }
  return trimPoly(out);
}

function polyMul(a: Poly, b: Poly): Poly {
  const out: Poly = Array.from({ length: a.length + b.length - 1 }, () => Frac.ZERO);
  a.forEach((x, i) => {
    b.forEach((y, j) => {
      out[i + j] = out[i + j].add(x.mul(y));
    });
  });
  return trimPoly(out);
}

function polyOf(expr: Expr, v: string): Poly | null {
  switch (expr.k) {
    case 'num':
      return [expr.v];
    case 'var':
      return expr.name === v ? [Frac.ZERO, Frac.ONE] : null;
    case 'add': {
      let total: Poly = [Frac.ZERO];
      for (const term of expr.terms) {
        const p = polyOf(term, v);
        if (!p) return null;
        total = polyAdd(total, p);
        if (total.length > MAX_LIMIT_DEGREE + 1) return null;
      }
      return total;
    }
    case 'mul': {
      let total: Poly = [Frac.ONE];
      for (const factor of expr.factors) {
        const p = polyOf(factor, v);
        if (!p) return null;
        total = polyMul(total, p);
        if (total.length > MAX_LIMIT_DEGREE + 1) return null;
      }
      return total;
    }
    case 'pow': {
      if (expr.exp.k !== 'num' || !expr.exp.v.isInteger()) return null;
      const k = Number(expr.exp.v.n);
      if (k > MAX_LIMIT_DEGREE || k < -MAX_LIMIT_DEGREE) return null;
      const base = polyOf(expr.base, v);
      if (!base) return null;
      // a reciprocal of a constant is a coefficient (`1/4`), not a factor to cancel
      if (k < 0) return base.length === 1 && !base[0].isZero() ? [Frac.ONE.div(base[0].pow(-k))] : null;
      let total: Poly = [Frac.ONE];
      for (let i = 0; i < k; i += 1) {
        total = polyMul(total, base);
        if (total.length > MAX_LIMIT_DEGREE + 1) return null;
      }
      return total;
    }
    default:
      return null;
  }
}

function polyEval(p: Poly, x: Frac): Frac {
  let total = Frac.ZERO;
  for (let i = p.length - 1; i >= 0; i -= 1) total = total.mul(x).add(p[i]);
  return total;
}

/** Synthetic division by `x − root`; null when the factor does not come out even. */
function divideByRoot(p: Poly, root: Frac): Poly | null {
  const n = p.length - 1;
  if (n < 1) return null;
  const quotient: Poly = Array.from({ length: n }, () => Frac.ZERO);
  let carry = Frac.ZERO;
  for (let i = n; i >= 1; i -= 1) {
    carry = p[i].add(carry.mul(root));
    quotient[i - 1] = carry;
  }
  return p[0].add(carry.mul(root)).isZero() ? trimPoly(quotient) : null;
}

function polyExpr(p: Poly, v: string): Expr {
  const terms: Expr[] = [];
  for (let i = p.length - 1; i >= 0; i -= 1) {
    const c = p[i];
    if (c.isZero()) continue;
    if (i === 0) terms.push(num(c));
    else if (i === 1) terms.push(mul(num(c), variable(v)));
    else terms.push(mul(num(c), power(variable(v), num(i))));
  }
  return terms.length ? add(...terms) : num(Frac.ZERO);
}

/** The numerator and denominator of a product as polynomials, so a common factor can be divided out. */
function splitPolys(expr: Expr, v: string): { top: Poly; bottom: Poly } | null {
  const factors = expr.k === 'mul' ? expr.factors : [expr];
  let top: Poly = [Frac.ONE];
  let bottom: Poly = [Frac.ONE];
  for (const factor of factors) {
    const inverted = negativePower(factor);
    const p = inverted !== null ? polyOf(power(inverted.base, num(-inverted.k)), v) : polyOf(factor, v);
    if (!p) return null;
    if (inverted) bottom = polyMul(bottom, p);
    else top = polyMul(top, p);
    if (top.length > MAX_LIMIT_DEGREE + 1 || bottom.length > MAX_LIMIT_DEGREE + 1) return null;
  }
  return { top, bottom };
}

/**
 * The 0/0 form, cancelled by the factor both sides share at the point: `(x²−1)/(x−1)` → `x+1`. Both sides
 * vanishing at `a` means `x − a` divides each one, which is exactly the cancellation a class does by hand, and
 * it is done with synthetic division on exact coefficients so nothing is approximated. A form that is still
 * 0/0 afterwards, or that is not a pair of polynomials, is refused.
 */
function cancelAt(expr: Expr, v: string, at: Frac): { top: Poly; bottom: Poly; cuts: number } | null {
  const split = splitPolys(expr, v);
  if (!split) return null;
  let { top, bottom } = split;
  let cuts = 0;
  while (cuts < 6 && polyEval(bottom, at).isZero() && polyEval(top, at).isZero()) {
    const nextTop = divideByRoot(top, at);
    const nextBottom = divideByRoot(bottom, at);
    if (!nextTop || !nextBottom) return null;
    top = nextTop;
    bottom = nextBottom;
    cuts += 1;
  }
  if (cuts === 0 || polyEval(bottom, at).isZero()) return null;
  return { top, bottom, cuts };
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
    const at = question.target.value;
    const title = `সীমা · limit (${v} → ${at.toString()})`;
    let value: Frac;
    try {
      value = substitute(expr, v, at);
    } catch (error) {
      // a 0/0 form has two exact answers offline: cancel the shared factor (a polynomial), or expand around the
      // point and read the constant term (a transcendental such as sin x / x)
      const cancelled = cancelAt(expr, v, at);
      if (!cancelled) {
        const bySeries = limitBySeries(expr, v, at);
        if (!bySeries) throw error;
        const value = bySeries.value;
        steps.push({ latex: `${pretty} = \\frac{0}{0}`, note: `${v} = ${at.toString()} বসালে ০/০ · the 0/0 form` });
        steps.push({
          latex: `${pretty} = ${seriesLatex(bySeries.series, v)}`,
          note: 'বিন্দুর চারপাশে বিস্তার · expanded around the point',
        });
        steps.push({ latex: `= ${value.toString()}`, note: 'ধ্রুবক পদটিই সীমা · the constant term is the limit' });
        steps.push({ latex: value.toString(), note: 'limit' });
        return { op: 'limit', title, steps, resultLatex: value.toString() };
      }
      const topLatex = latex(polyExpr(cancelled.top, v));
      const bottomLatex = latex(polyExpr(cancelled.bottom, v));
      const reduced = `\\frac{${topLatex}}{${bottomLatex}}`;
      value = polyEval(cancelled.top, at).div(polyEval(cancelled.bottom, at));
      steps.push({ latex: `${pretty} = \\frac{0}{0}`, note: `${v} = ${at.toString()} বসালে ০/০ · the 0/0 form` });
      steps.push({
        latex: `\\lim_{${v} \\to ${targetLatex(question.target)}} ${reduced}`,
        note:
          cancelled.cuts === 1
            ? 'গুণনীয়ক কাটা হলো · the common factor is cancelled'
            : `${cancelled.cuts} বার কাটা হলো · cancelled ${cancelled.cuts} times`,
      });
      steps.push({ latex: `= ${value.toString()}`, note: `${v} = ${at.toString()} বসালে` });
      steps.push({ latex: value.toString(), note: 'limit' });
      return { op: 'limit', title, steps, resultLatex: value.toString() };
    }
    steps.push({ latex: `${pretty} = ${value.toString()}`, note: `${v} = ${at.toString()} বসালে` });
    steps.push({ latex: value.toString(), note: 'limit' });
    return { op: 'limit', title, steps, resultLatex: value.toString() };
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
    // a denominator of 1 is not written as a fraction: the board used to show `\frac{3}{1}` for a limit that is 3
    const ratio =
      shape.bottom.lead.toString() === '1'
        ? shape.top.lead.toString()
        : `\\frac{${shape.top.lead.toString()}}{${shape.bottom.lead.toString()}}`;
    steps.push({ latex: ratio, note: 'শীর্ষ সহগের অনুপাত' });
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
