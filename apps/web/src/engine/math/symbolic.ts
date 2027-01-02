/**
 * Exact calculus for the offline engine. `calculus.ts` keeps the polynomial path because it is exact,
 * short and prints nicely; this module owns everything a school asks that is not a polynomial —
 * products, quotients, chains, trigonometry, exponentials and logarithms — and refuses anything outside
 * its table so the request can escalate to the SymPy sidecar instead of being answered wrongly.
 *
 * Every number is a `Frac`, so `d/dx 3x^2 = 6x` is exact and `∫ cos(3x) dx = sin(3x)/3` never becomes
 * `0.3333333`.
 */

import { Frac } from './fraction';
import { integrateRational } from './partial';

export type FnName =
  | 'sin'
  | 'cos'
  | 'tan'
  | 'cot'
  | 'sec'
  | 'csc'
  | 'ln'
  | 'log'
  | 'exp'
  | 'sqrt'
  | 'asin'
  | 'acos'
  | 'atan'
  | 'sinh'
  | 'cosh'
  | 'tanh';

export type Expr =
  | { k: 'num'; v: Frac }
  | { k: 'const'; name: 'e' | 'pi' }
  | { k: 'var'; name: string }
  | { k: 'add'; terms: Expr[] }
  | { k: 'mul'; factors: Expr[] }
  | { k: 'pow'; base: Expr; exp: Expr }
  | { k: 'fn'; name: FnName; arg: Expr };

const FUNCTIONS: FnName[] = [
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'ln',
  'log',
  'exp',
  'sqrt',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
];

function toFrac(value: Frac | number | string): Frac {
  if (value instanceof Frac) return value;
  if (typeof value === 'number') return new Frac(value);
  const text = value.trim();
  if (/^-?\d+$/.test(text)) return new Frac(BigInt(text));
  const match = /^(-?)(\d*)\.(\d+)$/.exec(text);
  if (!match) throw new Error(`not a number: ${value}`);
  const digits = match[3].length;
  const whole = BigInt(match[2] || '0');
  const scale = 10n ** BigInt(digits);
  const total = whole * scale + BigInt(match[3]);
  return new Frac(match[1] === '-' ? -total : total, scale);
}

export function num(value: Frac | number | string): Expr {
  return { k: 'num', v: toFrac(value) };
}

export function variable(name: string): Expr {
  return { k: 'var', name };
}

function isNum(expr: Expr, value?: Frac | number): boolean {
  if (expr.k !== 'num') return false;
  if (value === undefined) return true;
  const other = toFrac(value);
  return expr.v.equals(other);
}

/** The numeric value of a constant expression, or null when it still depends on the unknown. */
function constantValue(expr: Expr): Frac | null {
  switch (expr.k) {
    case 'num':
      return expr.v;
    case 'add': {
      let total = Frac.ZERO;
      for (const term of expr.terms) {
        const value = constantValue(term);
        if (value === null) return null;
        total = total.add(value);
      }
      return total;
    }
    case 'mul': {
      let total = Frac.ONE;
      for (const factor of expr.factors) {
        const value = constantValue(factor);
        if (value === null) return null;
        total = total.mul(value);
      }
      return total;
    }
    case 'pow': {
      const base = constantValue(expr.base);
      const exponent = constantValue(expr.exp);
      if (base === null || exponent === null || !exponent.isInteger()) return null;
      const k = Number(exponent.n);
      // a reciprocal power is not a constant here: the caller prints it as a fraction
      if (k < 0) return null;
      return base.pow(k);
    }
    default:
      return null;
  }
}

export function add(...parts: Expr[]): Expr {
  const terms: Expr[] = [];
  let constant = Frac.ZERO;
  const push = (term: Expr): void => {
    if (term.k === 'add') {
      term.terms.forEach(push);
      return;
    }
    const value = constantValue(term);
    if (value !== null) {
      constant = constant.add(value);
      return;
    }
    terms.push(term);
  };
  parts.forEach(push);
  const combined = combineLikeTerms(terms);
  if (!constant.isZero()) combined.push(num(constant));
  if (combined.length === 0) return num(Frac.ZERO);
  if (combined.length === 1) return combined[0];
  return { k: 'add', terms: combined };
}

/**
 * `2x + 3x` must print as `5x`, not as a sum of two products: a derivative the class reads has to look
 * like the answer in the book. Terms are grouped by their printed form, which is deterministic because
 * every factor is ordered.
 */
function combineLikeTerms(terms: Expr[]): Expr[] {
  const groups = new Map<string, { coefficient: Frac; rest: Expr }>();
  const order: string[] = [];
  for (const term of terms) {
    const { coefficient, rest } = splitCoefficient(term);
    const key = latex(rest);
    const existing = groups.get(key);
    if (existing) {
      existing.coefficient = existing.coefficient.add(coefficient);
      continue;
    }
    groups.set(key, { coefficient, rest });
    order.push(key);
  }
  const out: Expr[] = [];
  for (const key of order) {
    const group = groups.get(key)!;
    if (group.coefficient.isZero()) continue;
    out.push(mul(num(group.coefficient), group.rest));
  }
  return out;
}

function splitCoefficient(term: Expr): { coefficient: Frac; rest: Expr } {
  if (term.k === 'num') return { coefficient: term.v, rest: num(Frac.ONE) };
  if (term.k === 'mul') {
    let coefficient = Frac.ONE;
    const rest: Expr[] = [];
    for (const factor of term.factors) {
      if (factor.k === 'num') coefficient = coefficient.mul(factor.v);
      else rest.push(factor);
    }
    return { coefficient, rest: rest.length === 0 ? num(Frac.ONE) : mul(...rest) };
  }
  return { coefficient: Frac.ONE, rest: term };
}

export function mul(...parts: Expr[]): Expr {
  const factors: Expr[] = [];
  let coefficient = Frac.ONE;
  const push = (factor: Expr): void => {
    if (factor.k === 'mul') {
      factor.factors.forEach(push);
      return;
    }
    // a number-only factor folds into the coefficient, so 3 · (2/3) prints 2 rather than 6/3
    const value = exactNumber(factor);
    if (value !== null) {
      coefficient = coefficient.mul(value);
      return;
    }
    factors.push(factor);
  };
  parts.forEach(push);
  if (coefficient.isZero()) return num(Frac.ZERO);
  if (!coefficient.equals(Frac.ONE) || factors.length === 0) factors.unshift(num(coefficient));
  if (factors.length === 1) return factors[0];
  return { k: 'mul', factors };
}

/**
 * The exact value of a number-only subtree, reciprocal powers included. `1/2` parses as `1 · 2^-1`, which
 * `constantValue` deliberately refuses (it keeps a fraction for the printer), so an exponent needs its own reader.
 */
function exactNumber(expr: Expr): Frac | null {
  if (expr.k === 'num') return expr.v;
  if (expr.k === 'mul') {
    let total = Frac.ONE;
    for (const factor of expr.factors) {
      const value = exactNumber(factor);
      if (value === null) return null;
      total = total.mul(value);
    }
    return total;
  }
  if (expr.k === 'pow') {
    const base = exactNumber(expr.base);
    const exponent = exactNumber(expr.exp);
    if (base === null || exponent === null || !exponent.isInteger()) return null;
    const k = Number(exponent.n);
    return k >= 0 ? base.pow(k) : Frac.ONE.div(base.pow(-k));
  }
  return null;
}

/**
 * An exponent moved by an exact amount. `add` folds two numbers only when the value is an integer (a reciprocal power is
 * not a constant to it), so `x^{1/2}` differentiated would print `x^{1/2 - 1}` — an unreduced exponent on the board. This
 * folds the arithmetic whenever the exponent is already a number (ADR-149).
 */
function shiftExponent(exp: Expr, by: Frac): Expr {
  const value = exactNumber(exp);
  return value ? num(value.add(by)) : add(exp, num(by));
}

export function power(base: Expr, exp: Expr): Expr {
  if (isNum(exp, 0)) return num(Frac.ONE);
  if (isNum(exp, 1)) return base;
  if (base.k === 'pow') return power(base.base, mul(base.exp, exp));
  return { k: 'pow', base, exp };
}

export function call(name: FnName, arg: Expr): Expr {
  if (name === 'exp') return power({ k: 'const', name: 'e' }, arg);
  if (name === 'sqrt') return power(arg, num(new Frac(1, 2)));
  if (name === 'ln') return { k: 'fn', name: 'ln', arg };
  return { k: 'fn', name, arg };
}

// ---------------------------------------------------------------- parsing

type Token = { t: 'num'; v: Frac } | { t: 'name'; v: string } | { t: 'op'; v: string };

function tokenize(src: string): Token[] {
  const text = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < text.length && /[0-9.]/.test(text[j])) j++;
      const raw = text.slice(i, j);
      if (raw.split('.').length > 2) throw new Error(`not a number: ${raw}`);
      if (raw.includes('.')) {
        const [whole, part] = raw.split('.');
        tokens.push({ t: 'num', v: toFrac(`${whole || '0'}.${part}`) });
      } else {
        tokens.push({ t: 'num', v: toFrac(raw) });
      }
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let end = i;
      while (end < text.length && /[a-zA-Z]/.test(text[end])) end++;
      const run = text.slice(i, end).toLowerCase();
      // A run of letters is a variable only when it is one letter, so `xy` and `foo` stay one name and the reader
      // refuses them. A run that *contains* a function name is split, because `xlnx` is `x·ln x` and `sinx` is
      // `sin x` — the longest function name wins, so `sinh x` is not `sin·h·x` (ADR-157).
      if (!FUNCTIONS.some((name) => run.includes(name))) {
        tokens.push({ t: 'name', v: run });
        i = end;
        continue;
      }
      while (i < end) {
        const rest = text.slice(i, end).toLowerCase();
        const fn = FUNCTIONS.filter((name) => rest.startsWith(name)).sort((a, b) => b.length - a.length)[0];
        if (fn) {
          tokens.push({ t: 'name', v: fn });
          i += fn.length;
          continue;
        }
        tokens.push({ t: 'name', v: text[i].toLowerCase() });
        i++;
      }
      continue;
    }
    if (text.startsWith('**', i)) {
      tokens.push({ t: 'op', v: '^' });
      i += 2;
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    throw new Error(`unexpected character "${ch}"`);
  }
  return tokens;
}

/** A recursive-descent reader with implicit multiplication, so `2x`, `3sin(x)` and `x(x+1)` all parse. */
class Reader {
  private i = 0;
  readonly unknown: string;

  constructor(private readonly tokens: Token[], src: string) {
    const letters = new Set((src.match(/[a-zA-Z]/g) ?? []).map((c) => c.toLowerCase()));
    letters.delete('e');
    letters.delete('p'); // "pi" reads as a constant below, so its letters do not count
    letters.delete('i');
    for (const name of FUNCTIONS) for (const c of name) letters.delete(c);
    this.unknown = [...letters][0] ?? 'x';
  }

  atEnd(): boolean {
    return this.i >= this.tokens.length;
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private take(): Token {
    const token = this.tokens[this.i];
    if (!token) throw new Error('the expression ends early');
    this.i++;
    return token;
  }

  private accept(op: string): boolean {
    const token = this.peek();
    if (token && token.t === 'op' && token.v === op) {
      this.i++;
      return true;
    }
    return false;
  }

  parse(): Expr {
    const expr = this.parseSum();
    if (!this.atEnd()) throw new Error('unexpected trailing input');
    return expr;
  }

  private parseSum(): Expr {
    let left = this.parseProduct();
    for (;;) {
      if (this.accept('+')) left = add(left, this.parseProduct());
      else if (this.accept('-')) left = add(left, mul(num(-1), this.parseProduct()));
      else return left;
    }
  }

  private parseProduct(): Expr {
    let left = this.parsePower();
    for (;;) {
      if (this.accept('*')) left = mul(left, this.parsePower());
      else if (this.accept('/')) left = mul(left, power(this.parsePower(), num(-1)));
      else if (this.startsAtom()) left = mul(left, this.parsePower());
      else return left;
    }
  }

  private parsePower(): Expr {
    const base = this.parseUnary();
    if (this.accept('^')) return power(base, this.parsePower());
    return base;
  }

  private parseUnary(): Expr {
    if (this.accept('-')) return mul(num(-1), this.parseUnary());
    if (this.accept('+')) return this.parseUnary();
    return this.parseAtom();
  }

  private startsAtom(): boolean {
    const token = this.peek();
    if (!token) return false;
    if (token.t === 'num') return true;
    if (token.t === 'name') return true;
    return token.t === 'op' && token.v === '(';
  }

  private startsFunction(): boolean {
    const token = this.peek();
    return Boolean(token && token.t === 'name' && (FUNCTIONS as string[]).includes(token.v));
  }

  /**
   * The argument of a function written without brackets: a product of atoms (`2x`, `x^2`), stopping at a
   * function name so `sin x cos x` is `sin(x)·cos(x)` and not `sin(x·cos x)`.
   */
  private parseLooseArgument(): Expr {
    let arg = this.parsePower();
    for (;;) {
      if (this.accept('*')) {
        arg = mul(arg, this.parsePower());
      } else if (this.startsAtom() && !this.startsFunction()) {
        arg = mul(arg, this.parsePower());
      } else {
        return arg;
      }
    }
  }

  private parseAtom(): Expr {
    const token = this.take();
    if (token.t === 'num') return num(token.v);
    if (token.t === 'op' && token.v === '(') {
      const inner = this.parseSum();
      if (!this.accept(')')) throw new Error('a bracket is not closed');
      return inner;
    }
    if (token.t === 'name') {
      const name = token.v;
      if (name === 'pi') return { k: 'const', name: 'pi' };
      if (name === 'e') return { k: 'const', name: 'e' };
      if ((FUNCTIONS as string[]).includes(name)) {
        if (this.accept('(')) {
          const inner = this.parseSum();
          if (!this.accept(')')) throw new Error('a bracket is not closed');
          return call(name as FnName, inner);
        }
        // `sin x`, `ln x`, `sin^2 x` are how the board writes a function, not a product of letters (ADR-157)
        if (this.accept('^')) {
          const exponent = this.parsePower();
          return power(call(name as FnName, this.parseLooseArgument()), exponent);
        }
        return call(name as FnName, this.parseLooseArgument());
      }
      if (name.length > 1) throw new Error(`unknown name "${name}"`);
      return variable(name);
    }
    throw new Error('the expression has an unexpected symbol');
  }
}

export function parse(src: string): { expr: Expr; v: string } {
  if (!src.trim()) throw new Error('no expression given');
  if (src.includes('=')) throw new Error('this is an equation, not an expression');
  const reader = new Reader(tokenize(src), src);
  return { expr: reader.parse(), v: reader.unknown };
}

// ---------------------------------------------------------------- derivative

function dependsOn(expr: Expr, v: string): boolean {
  switch (expr.k) {
    case 'var':
      return expr.name === v;
    case 'add':
      return expr.terms.some((term) => dependsOn(term, v));
    case 'mul':
      return expr.factors.some((factor) => dependsOn(factor, v));
    case 'pow':
      return dependsOn(expr.base, v) || dependsOn(expr.exp, v);
    case 'fn':
      return dependsOn(expr.arg, v);
    default:
      return false;
  }
}

const DERIVATIVES: Partial<Record<FnName, (u: Expr) => Expr>> = {
  sin: (u) => call('cos', u),
  cos: (u) => mul(num(-1), call('sin', u)),
  tan: (u) => power(call('cos', u), num(-2)),
  cot: (u) => mul(num(-1), power(call('sin', u), num(-2))),
  sec: (u) => mul(call('sec', u), call('tan', u)),
  csc: (u) => mul(num(-1), call('csc', u), call('cot', u)),
  ln: (u) => power(u, num(-1)),
  exp: (u) => power({ k: 'const', name: 'e' }, u),
  sqrt: (u) => mul(num(new Frac(1, 2)), power(u, num(new Frac(-1, 2)))),
  asin: (u) => power(add(num(1), mul(num(-1), power(u, num(2)))), num(new Frac(-1, 2))),
  acos: (u) => mul(num(-1), power(add(num(1), mul(num(-1), power(u, num(2)))), num(new Frac(-1, 2)))),
  atan: (u) => power(add(num(1), power(u, num(2))), num(-1)),
  sinh: (u) => call('cosh', u),
  cosh: (u) => call('sinh', u),
  tanh: (u) => power(call('cosh', u), num(-2)),
};

/** d/dv of an expression, exactly, with the product, quotient, power and chain rules. */
function differentiateRaw(expr: Expr, v: string): Expr {
  switch (expr.k) {
    case 'num':
    case 'const':
      return num(Frac.ZERO);
    case 'var':
      return num(expr.name === v ? Frac.ONE : Frac.ZERO);
    case 'add':
      return add(...expr.terms.map((term) => differentiateRaw(term, v)));
    case 'mul': {
      // product rule, one term per factor
      const pieces: Expr[] = [];
      expr.factors.forEach((factor, index) => {
        const derivative = differentiateRaw(factor, v);
        if (constantValue(derivative) !== null && constantValue(derivative)!.isZero()) return;
        pieces.push(mul(...expr.factors.map((other, otherIndex) => (otherIndex === index ? derivative : other))));
      });
      return add(...pieces);
    }
    case 'pow': {
      // d/dv e^g = e^g · g', which is the chain rule without the ln(e) factor the general rule brings
      if (expr.base.k === 'const' && expr.base.name === 'e') {
        const inner = differentiateRaw(expr.exp, v);
        if (constantValue(inner)?.isZero()) return num(Frac.ZERO);
        return mul(expr, inner);
      }
      if (!dependsOn(expr.exp, v)) {
        const inner = differentiateRaw(expr.base, v);
        if (constantValue(inner) !== null && constantValue(inner)!.isZero()) return num(Frac.ZERO);
        return mul(expr.exp, power(expr.base, shiftExponent(expr.exp, new Frac(-1))), inner);
      }
      // f^g = e^{g ln f}:  d/dv = f^g (g' ln f + g f'/f)
      const left = mul(differentiateRaw(expr.exp, v), call('ln', expr.base));
      const right = mul(expr.exp, power(expr.base, num(-1)), differentiateRaw(expr.base, v));
      return mul(expr, add(left, right));
    }
    case 'fn': {
      const rule = DERIVATIVES[expr.name];
      // log base 10 needs an irrational factor, which this exact engine does not print
      if (!rule) throw new Error(`${expr.name} needs the maths service`);
      const inner = differentiateRaw(expr.arg, v);
      return mul(rule(expr.arg), inner);
    }
    default:
      throw new Error(`${'unexpected node'} needs the maths service`);
  }
}

/**
 * A derivative is printed as a board writes it: `x·(1/x)` is `1`, not `x/x` (ADR-145). Only the reciprocal of a
 * factor that is present verbatim is cancelled, so nothing is changed beyond a pair that is exactly 1.
 */
function cancelInverseFactors(expr: Expr): Expr {
  if (expr.k === 'add') return add(...expr.terms.map(cancelInverseFactors));
  if (expr.k !== 'mul') return expr;
  const factors = expr.factors.map(cancelInverseFactors);
  const dropped = new Set<number>();
  const inverseOf = (candidate: Expr, other: Expr): boolean =>
    candidate.k === 'pow' &&
    candidate.exp.k === 'num' &&
    candidate.exp.v.equals(new Frac(-1)) &&
    latex(candidate.base) === latex(other);
  for (let i = 0; i < factors.length; i++) {
    if (dropped.has(i)) continue;
    for (let j = i + 1; j < factors.length; j++) {
      if (dropped.has(j)) continue;
      if (inverseOf(factors[j], factors[i]) || inverseOf(factors[i], factors[j])) {
        dropped.add(i);
        dropped.add(j);
        break;
      }
    }
  }
  const kept = factors.filter((_, index) => !dropped.has(index));
  return kept.length ? mul(...kept) : num(Frac.ONE);
}

/** The derivative, with the reciprocal pairs a board would cancel already cancelled. */
export function differentiate(expr: Expr, v: string): Expr {
  return cancelInverseFactors(differentiateRaw(expr, v));
}

// ---------------------------------------------------------------- integral

/** The linear form a·v + b of an expression, or null when it is not linear in v. */
export function linearForm(expr: Expr, v: string): { a: Frac; b: Frac } | null {
  const expanded = collect(expr);
  if (expanded.k !== 'add') {
    return singleLinear(expanded, v);
  }
  let a = Frac.ZERO;
  let b = Frac.ZERO;
  for (const term of expanded.terms) {
    const part = singleLinear(term, v);
    if (!part) return null;
    a = a.add(part.a);
    b = b.add(part.b);
  }
  return { a, b };
}

function singleLinear(expr: Expr, v: string): { a: Frac; b: Frac } | null {
  const value = constantValue(expr);
  if (value !== null) return { a: Frac.ZERO, b: value };
  if (expr.k === 'var' && expr.name === v) return { a: Frac.ONE, b: Frac.ZERO };
  if (expr.k === 'mul') {
    const coefficient = splitCoefficient(expr);
    if (coefficient.rest.k === 'var' && coefficient.rest.name === v) {
      return { a: coefficient.coefficient, b: Frac.ZERO };
    }
  }
  return null;
}

function collect(expr: Expr): Expr {
  return expr;
}

/** √c for a positive rational whose numerator and denominator are both perfect squares, else null. */
function exactSquareRoot(value: Frac): Frac | null {
  const root = (n: bigint): bigint | null => {
    if (n < 0n) return null;
    let guess = BigInt(Math.floor(Math.sqrt(Number(n))));
    if (guess < 0n) guess = 0n;
    while (guess * guess > n) guess -= 1n;
    while ((guess + 1n) * (guess + 1n) <= n) guess += 1n;
    return guess * guess === n ? guess : null;
  };
  const top = root(value.n);
  const bottom = root(value.d);
  return top !== null && bottom !== null ? new Frac(top, bottom) : null;
}

/** `1 + u²` or `1 − u²` split into the `u` and which sign, so the inverse-function integrals can be recognised. */
/**
 * `a² + u²`, `a² − u²` or `u² − a²`, where the constant term is an exact square and the other term is a square with a
 * square coefficient (so `9 − 4x²` reads as `a = 3`, `u = 2x`). The inverse-function and log integrals below all need
 * this shape, and refusing an inexact constant (`2 + x²` needs `\sqrt2`) keeps every answer exact.
 */
function squareWithConstant(terms: Expr[]): { u: Expr; a: Frac; sign: 1 | -1; a2First: boolean } | null {
  const constantTerm = terms.find((term) => term.k === 'num');
  const squared = (expr: Expr): Expr | null => {
    if (expr.k === 'pow' && expr.exp.k === 'num' && expr.exp.v.equals(new Frac(2))) return expr.base;
    if (expr.k === 'mul') {
      const square = expr.factors.find((factor) => factor.k === 'pow' && factor.exp.k === 'num' && factor.exp.v.equals(new Frac(2)));
      const rest = expr.factors.filter((factor) => factor !== square);
      if (!square || square.k !== 'pow') return null;
      if (rest.length !== 1 || rest[0].k !== 'num' || rest[0].v.n <= 0n) return null;
      const root = exactSquareRoot(rest[0].v);
      return root ? mul(num(root), square.base) : null;
    }
    return null;
  };
  if (!constantTerm) return null;
  const a = exactSquareRoot(constantTerm.v.isNegative() ? constantTerm.v.neg() : constantTerm.v);
  if (!a || a.isZero()) return null;
  const rest = terms.filter((term) => term !== constantTerm);
  if (rest.length !== 1) return null;
  const direct = squared(rest[0]);
  if (direct) {
    // `a² + u²` when the constant is added, `u² − a²` when it is written as a negative number
    return { u: direct, a, sign: constantTerm.v.isNegative() ? -1 : 1, a2First: false };
  }
  if (rest[0].k === 'mul') {
    // `a² − k·g²` is `a² − (√k·g)²`: the coefficient is absorbed into u, exactly as it is on the additive side.
    // Dropping it instead (the old shape of this branch) turned 1/(9 − 4x²) into 1/(9 − x²).
    const numeric = rest[0].factors.filter((factor) => factor.k === 'num');
    const others = rest[0].factors.filter((factor) => factor.k !== 'num');
    if (others.length !== 1) return null;
    // `−a² − u²` is the negative of a sum, not a difference of squares
    if (constantTerm.v.isNegative()) return null;
    const product = numeric.reduce((acc, factor) => acc.mul((factor as { v: Frac }).v), Frac.ONE);
    if (!product.isNegative()) return null;
    const inner = squared(others[0]);
    const root = exactSquareRoot(product.neg());
    if (!inner || !root) return null;
    return { u: mul(num(root), inner), a, sign: -1, a2First: true };
  }
  return null;
}

/**
 * Integration by parts, on the four shapes a school meets (ADR-145): `x^n e^{au}`, `x^n sin au`, `x^n cos au`
 * and `x^n ln x` (`n ≤ 4`). The recursion is the textbook one in exact rationals, so the board prints
 * `x e^x − e^x`; anything outside it returns null and the caller refuses rather than guessing.
 */
function byParts(expr: Expr, v: string): Expr | null {
  if (expr.k !== 'mul') return null;
  let coefficient = Frac.ONE;
  let degree: number | null = null;
  let fn: { name: string; arg: Expr } | null = null;
  for (const factor of expr.factors) {
    if (factor.k === 'num') {
      coefficient = coefficient.mul(factor.v);
      continue;
    }
    if (factor.k === 'var' && factor.name === v && degree === null) {
      degree = 1;
      continue;
    }
    if (
      factor.k === 'pow' &&
      factor.base.k === 'var' &&
      factor.base.name === v &&
      factor.exp.k === 'num' &&
      factor.exp.v.d === 1n &&
      factor.exp.v.n > 0n &&
      factor.exp.v.n <= 4n &&
      degree === null
    ) {
      degree = Number(factor.exp.v.n);
      continue;
    }
    if (factor.k === 'pow' && factor.base.k === 'const' && factor.base.name === 'e' && fn === null) {
      fn = { name: 'exp', arg: factor.exp };
      continue;
    }
    if (factor.k === 'fn' && fn === null) {
      fn = { name: factor.name, arg: factor.arg };
      continue;
    }
    return null;
  }
  if (degree === null || !fn) return null;
  const line = linearForm(fn.arg, v);
  if (!line || line.a.isZero()) return null;

  const target = fn;
  const x = variable(v);
  const rate = line.a;
  /** every term carries 1/a, because d/dx of the inner argument is a */
  const overA = (e: Expr) => mul(num(Frac.ONE.div(rate)), e);

  const expPower = (n: number): Expr =>
    n === 0
      ? overA(call('exp', target.arg))
      : add(
          overA(mul(power(x, num(n)), call('exp', target.arg))),
          mul(num(-1), overA(mul(num(n), expPower(n - 1)))),
        );
  const sinPower = (n: number): Expr =>
    n === 0
      ? overA(mul(num(-1), call('cos', target.arg)))
      : add(
          overA(mul(num(-1), power(x, num(n)), call('cos', target.arg))),
          overA(mul(num(n), cosPower(n - 1))),
        );
  const cosPower = (n: number): Expr =>
    n === 0
      ? overA(call('sin', target.arg))
      : add(
          overA(mul(power(x, num(n)), call('sin', target.arg))),
          mul(num(-1), overA(mul(num(n), sinPower(n - 1)))),
        );

  if (target.name === 'exp') return mul(num(coefficient), expPower(degree));
  if (target.name === 'sin') return mul(num(coefficient), sinPower(degree));
  if (target.name === 'cos') return mul(num(coefficient), cosPower(degree));
  if (target.name === 'ln') {
    // ∫ x^n ln(ax) dx = x^{n+1} ln(ax)/(n+1) − x^{n+1}/(n+1)²
    if (line.b.isZero()) {
      const k = new Frac(BigInt(degree + 1));
      const first = mul(num(coefficient.div(k)), power(x, num(k)), call('ln', target.arg));
      const second = mul(num(coefficient.div(k.mul(k))), num(-1), power(x, num(k)));
      return add(first, second);
    }
    // A shifted log needs the substitution u = ax + b: ∫x ln(ax+b) dx = (1/a²)[(u²/2)ln u − u²/4 − b·u·ln u + b·u].
    // Only the first power is written; a higher power turns into a long sum that is not a school answer (ADR-152).
    if (degree !== 1) return null;
    const u = target.arg;
    const a2 = rate.mul(rate);
    const scale = (value: Frac): Expr => mul(num(coefficient.mul(value.div(a2))), power(u, num(2)), call('ln', u));
    const square = mul(num(coefficient.mul(Frac.ONE.div(a2.mul(new Frac(4)))).neg()), power(u, num(2)));
    const logTerm = mul(num(coefficient.mul(line.b.neg()).div(a2)), u, call('ln', u));
    const plain = mul(num(coefficient.mul(line.b).div(a2)), u);
    return add(scale(new Frac(1, 2)), square, logTerm, plain);
  }
  return null;
}

/** The integrand as a list of `base^exponent` factors, flattening `1/(x·ln x)` into `x^-1 · ln(x)^-1`. */
function factorPowers(expr: Expr): { base: Expr; exponent: Frac }[] | null {
  const out: { base: Expr; exponent: Frac }[] = [];
  const walk = (node: Expr, multiplier: Frac): boolean => {
    if (node.k === 'mul') {
      for (const factor of node.factors) if (!walk(factor, multiplier)) return false;
      return true;
    }
    if (node.k === 'pow') {
      const exponent = exactNumber(node.exp);
      if (!exponent) return false;
      // only an integer power may be spread over a product: (x·ln x)^(1/2) is not x^(1/2)·ln(x)^(1/2) for every x
      if (node.base.k === 'mul' && exponent.isInteger()) return walk(node.base, multiplier.mul(exponent));
      out.push({ base: node.base, exponent: exponent.mul(multiplier) });
      return true;
    }
    out.push({ base: node, exponent: multiplier });
    return true;
  };
  return walk(expr, Frac.ONE) ? out : null;
}

/**
 * ∫ f(ln w)·w′/w dw = F(ln w): the logarithmic-derivative substitution. It answers `1/(x ln x)`,
 * `1/(x ln²x)` and `ln x / x` — all textbook entries the table used to refuse — and it refuses every shape it does not
 * own, because the two factors must be exactly `(ax+b)^-1` and `ln(ax+b)^q` with the same argument.
 */
function logDerivative(expr: Expr, v: string): Expr | null {
  const powers = factorPowers(expr);
  if (!powers) return null;
  const dependent = powers.filter((entry) => dependsOn(entry.base, v));
  const constant = powers.filter((entry) => !dependsOn(entry.base, v));
  if (dependent.length !== 2) return null;
  const reciprocal = dependent.find((entry) => entry.base.k !== 'fn');
  const log = dependent.find((entry) => entry.base.k === 'fn' && entry.base.name === 'ln');
  if (!reciprocal || !log || log.base.k !== 'fn') return null;
  const line = linearForm(reciprocal.base, v);
  if (!line || line.a.isZero()) return null;
  if (!reciprocal.exponent.equals(new Frac(-1))) return null;
  const inner = linearForm(log.base.arg, v);
  if (!inner || inner.a.isZero()) return null;
  // The reciprocal factor must be a constant multiple of the log's argument, because d/dx ln(w) = a/w: `1/(3x·ln 3x)`
  // (w = 3x, reciprocal base x) is a logarithmic derivative too, while `1/(x·ln(2x+1))` is not (ADR-156).
  if (!line.a.mul(inner.b).equals(inner.a.mul(line.b))) return null;
  const ratio = line.a.isZero() ? inner.b.div(line.b) : inner.a.div(line.a);
  const u = log.base.arg;
  const ahead = constant.reduce<Expr>((acc, entry) => mul(acc, power(entry.base, num(entry.exponent))), num(1));
  const scale = num(ratio.div(inner.a));
  const q = log.exponent;
  // ∫ ln(w)^-1 /w dw = ln(ln w): the one case the power rule cannot take
  if (q.equals(new Frac(-1))) return mul(ahead, scale, call('ln', call('ln', u)));
  const next = q.add(Frac.ONE);
  return mul(ahead, num(Frac.ONE.div(next)), scale, power(call('ln', u), num(next)));
}

/**
 * ∫ f dv for the table a school actually writes on the board. Anything else throws, so the caller can
 * say "this needs the maths service" instead of printing a wrong antiderivative.
 */
/**
 * ∫ f dv. The table answers first, because it prints the form a textbook shows (`(1/2a) ln((u−a)/(u+a))` rather than two
 * logs); a rational function the table cannot take is then decomposed into partial fractions (ADR-147).
 */
export function integrate(expr: Expr, v: string): Expr {
  try {
    return integrateTable(expr, v);
  } catch (error) {
    const rational = integrateRational(expr, v);
    if (rational) return rational;
    throw error;
  }
}

function integrateTable(expr: Expr, v: string): Expr {
  const constant = constantValue(expr);
  if (constant !== null) return mul(num(constant), variable(v));
  if (expr.k === 'add') return add(...expr.terms.map((term) => integrate(term, v)));
  const logRule = logDerivative(expr, v);
  if (logRule) return logRule;
  // ∫ sec u tan u du = sec u and ∫ csc u cot u du = −csc u: a product of two functions no other branch takes
  if (expr.k === 'mul' && expr.factors.length === 2 && expr.factors.every((factor) => factor.k === 'fn')) {
    const [first, second] = expr.factors as [{ k: 'fn'; name: string; arg: Expr }, { k: 'fn'; name: string; arg: Expr }];
    const pair = [first.name, second.name].sort().join(' ');
    // ∫ sin u cos u du = −cos 2u/4a: the double angle turns the product into the table entry (ADR-145)
    if ((pair === 'cos sin' || pair === 'cos cos' || pair === 'sin sin') && latex(first.arg) === latex(second.arg)) {
      const line = linearForm(first.arg, v);
      if (line && !line.a.isZero()) {
        if (pair === 'cos sin') {
          const doubled = mul(num(new Frac(2)), first.arg);
          return mul(num(Frac.ONE.div(line.a.mul(new Frac(4)))), num(-1), call('cos', doubled));
        }
        // ∫ sin²u du and ∫ cos²u du are already in the table, so let the square branch below answer them
      }
    }
    if ((pair === 'sec tan' || pair === 'cot csc') && latex(first.arg) === latex(second.arg)) {
      const line = linearForm(first.arg, v);
      if (line && !line.a.isZero()) {
        const scale = num(Frac.ONE.div(line.a));
        if (pair === 'sec tan') return mul(scale, call('sec', first.arg));
        return mul(scale, num(-1), call('csc', first.arg));
      }
    }
  }
  // ∫ e^u sin u du = e^u (sin u − cos u)/2a and ∫ e^u cos u du = e^u (sin u + cos u)/2a (ADR-145): the pair a
  // Class 12 board always asks, and the only product of two different functions answered without parts recursion
  if (expr.k === 'mul' && expr.factors.length === 2) {
    const expFactor = expr.factors.find(
      (factor) => factor.k === 'pow' && factor.base.k === 'const' && factor.base.name === 'e',
    );
    const trigFactor = expr.factors.find((factor) => factor.k === 'fn');
    if (expFactor && expFactor.k === 'pow' && trigFactor && trigFactor.k === 'fn') {
      const name = trigFactor.name;
      if ((name === 'sin' || name === 'cos') && latex(trigFactor.arg) === latex(expFactor.exp)) {
        const line = linearForm(expFactor.exp, v);
        if (line && !line.a.isZero()) {
          const scaled = mul(num(Frac.ONE.div(line.a.mul(new Frac(2)))), expFactor);
          const pair =
            name === 'sin'
              ? add(call('sin', trigFactor.arg), mul(num(-1), call('cos', trigFactor.arg)))
              : add(call('sin', trigFactor.arg), call('cos', trigFactor.arg));
          return mul(scaled, pair);
        }
      }
    }
  }
  if (expr.k === 'mul') {
    const independent: Expr[] = [];
    const dependent: Expr[] = [];
    for (const factor of expr.factors) {
      (dependsOn(factor, v) ? dependent : independent).push(factor);
    }
    if (dependent.length === 1) return mul(...independent, integrate(dependent[0], v));
    const parts = byParts(expr, v);
    if (parts) return parts;
    throw new Error('this integral needs the maths service');
  }
  if (expr.k === 'var' && expr.name === v) return mul(num(new Frac(1, 2)), power(variable(v), num(2)));
  if (expr.k === 'pow' && expr.base.k === 'const' && expr.base.name === 'e') {
    const line = linearForm(expr.exp, v);
    if (line && !line.a.isZero()) return mul(num(Frac.ONE.div(line.a)), expr);
    throw new Error('this integral needs the maths service');
  }
  // ∫(ax+b)^n dx = (ax+b)^{n+1}/(a(n+1)) for an exact exponent n ≠ −1, which covers every fractional power a class
  // writes as a power (x^{1/2}, x^{2/3}, 1/√x) — the sqrt(…) spelling was already handled by the sqrt rule (ADR-149)
  const rationalPower = expr.k === 'pow' ? exactNumber(expr.exp) : null;
  if (expr.k === 'pow' && rationalPower && !rationalPower.equals(new Frac(-1))) {
    const line = linearForm(expr.base, v);
    if (line && !line.a.isZero()) {
      const next = rationalPower.add(Frac.ONE);
      return mul(num(Frac.ONE.div(line.a.mul(next))), power(expr.base, num(next)));
    }
  }
  // ∫ sin²u du = u/2 − sin2u/4 and ∫ cos²u du = u/2 + sin2u/4: the double-angle form, exact
  if (expr.k === 'pow' && expr.exp.k === 'num' && expr.exp.v.equals(new Frac(2)) && expr.base.k === 'fn') {
    const inner = expr.base;
    if (inner.name === 'sin' || inner.name === 'cos') {
      const line = linearForm(inner.arg, v);
      if (line && !line.a.isZero()) {
        const half = mul(num(Frac.ONE.div(new Frac(2).mul(line.a))), inner.arg);
        // both squares swing on sin 2u: ∫sin²u = u/2 − sin2u/4 and ∫cos²u = u/2 + sin2u/4
        const swing = mul(num(Frac.ONE.div(new Frac(4).mul(line.a))), call('sin', mul(num(new Frac(2)), inner.arg)));
        return inner.name === 'sin' ? add(half, mul(num(-1), swing)) : add(half, swing);
      }
      throw new Error('this integral needs the maths service');
    }
    // ∫ sec²u du = (1/a) tan u and ∫ csc²u du = −(1/a) cot u
    if (inner.name === 'sec' || inner.name === 'csc') {
      const line = linearForm(inner.arg, v);
      if (line && !line.a.isZero()) {
        const scale = mul(num(Frac.ONE.div(line.a)), call(inner.name === 'sec' ? 'tan' : 'cot', inner.arg));
        return inner.name === 'sec' ? scale : mul(num(-1), scale);
      }
      throw new Error('this integral needs the maths service');
    }
  }
  // ∫ 1/(a²+u²) du = (1/a) arctan(u/a), ∫ 1/√(a²−u²) du = arcsin(u/a) and ∫ 1/(u²−a²) du = (1/2a) ln|(u−a)/(u+a)|.
  // They are a power of a sum, which no other branch takes, and `a = 1` keeps the plain arctan/arcsin form.
  if (expr.k === 'pow' && expr.exp.k === 'num' && expr.base.k === 'add') {
    const split = squareWithConstant(expr.base.terms);
    const line = split ? linearForm(split.u, v) : null;
    if (split && line && !line.a.isZero()) {
      const scale = num(Frac.ONE.div(line.a));
      const overA = (u: Expr) => (split.a.equals(Frac.ONE) ? u : mul(num(Frac.ONE.div(split.a)), u));
      if (split.sign === 1 && expr.exp.v.equals(new Frac(-1))) return mul(scale, num(Frac.ONE.div(split.a)), call('atan', overA(split.u)));
      if (split.sign === -1 && expr.exp.v.equals(new Frac(-1, 2))) return mul(scale, call('asin', overA(split.u)));
      // ∫ √(a²−u²) du = (u/2)√(a²−u²) + (a²/2) arcsin(u/a): the HSC standard, and the circle's area falls out of it.
      // The orientation matters — `a² − u²` takes the arcsin, `u² − a²` takes the logarithm below. Answering both with
      // arcsin (which this branch did until ADR-156) printed a wrong antiderivative for ∫√(x² − 1) dx.
      if (split.sign === -1 && split.a2First && expr.exp.v.equals(new Frac(1, 2))) {
        // the radicand is the base itself (`a² − u²`), so the root is printed exactly once and keeps the coefficient
        const root = power(expr.base, num(new Frac(1, 2)));
        const halfU = mul(num(new Frac(1, 2)), split.u, root);
        const halfA = mul(num(split.a.mul(split.a).div(new Frac(2))), call('asin', overA(split.u)));
        return mul(scale, add(halfU, halfA));
      }
      // ∫ √(u²+a²) du = (u/2)√(u²+a²) + (a²/2) ln(u+√(u²+a²)) and
      // ∫ √(u²−a²) du = (u/2)√(u²−a²) − (a²/2) ln(u+√(u²−a²)): the arsinh/arcosh pair, written with the log the tree
      // owns. No modulus and no `arsinh` name, so the note says where |·| belongs.
      if (expr.exp.v.equals(new Frac(1, 2)) && (split.sign === 1 || !split.a2First)) {
        const root = power(expr.base, num(new Frac(1, 2)));
        const halfU = mul(num(new Frac(1, 2)), split.u, root);
        const logTerm = mul(num(split.a.mul(split.a).div(new Frac(2))), call('ln', add(split.u, root)));
        return mul(scale, add(halfU, split.sign === 1 ? logTerm : mul(num(-1), logTerm)));
      }
      if (split.sign === -1 && expr.exp.v.equals(new Frac(-1))) {
        // ∫ 1/(a²−u²) = (1/2a) ln((a+u)/(a−u)) and ∫ 1/(u²−a²) = (1/2a) ln((u−a)/(u+a)): the two differ by a sign of
        // the log, so the orientation decides it. The modulus is not in the tree, so the board prints the quotient and
        // the note says where |·| belongs.
        const ratio = split.a2First
          ? mul(add(split.u, num(split.a)), power(add(num(split.a), mul(num(-1), split.u)), num(-1)))
          : mul(add(split.u, num(split.a.neg())), power(add(split.u, num(split.a)), num(-1)));
        return mul(scale, num(Frac.ONE.div(split.a.mul(new Frac(2)))), call('ln', ratio));
      }
    }
  }
  if (expr.k === 'pow') {
    const exponent = constantValue(expr.exp);
    const line = linearForm(expr.base, v);
    if (exponent !== null && line && !line.a.isZero()) {
      if (exponent.equals(new Frac(-1))) {
        return mul(num(Frac.ONE.div(line.a)), call('ln', power(expr.base, num(1))));
      }
      const next = exponent.add(Frac.ONE);
      return mul(num(Frac.ONE.div(line.a.mul(next))), power(expr.base, num(next)));
    }
    throw new Error('this integral needs the maths service');
  }
  if (expr.k === 'fn') {
    const line = linearForm(expr.arg, v);
    // ∫ ln((ax+b)^k) dx = k[(ax+b) ln(ax+b) − (ax+b)]/a: a logarithm of a power is a multiple of the logarithm, so the
    // textbook answer to ∫ ln(x²) dx is written offline instead of asking for the maths service (ADR-156)
    if (expr.name === 'ln' && !(line && !line.a.isZero()) && expr.arg.k === 'pow') {
      const exponent = exactNumber(expr.arg.exp);
      const inner = linearForm(expr.arg.base, v);
      if (exponent && inner && !inner.a.isZero()) {
        const base = expr.arg.base;
        const antiderivative = add(mul(base, call('ln', base)), mul(num(-1), base));
        return mul(num(exponent.div(inner.a)), antiderivative);
      }
    }
    if (line && !line.a.isZero()) {
      const scale = num(Frac.ONE.div(line.a));
      if (expr.name === 'sin') return mul(scale, num(-1), call('cos', expr.arg));
      if (expr.name === 'cos') return mul(scale, call('sin', expr.arg));
      // ∫ tan u du = −ln|cos u| and ∫ cot u du = ln|sin u|: the absolute value is not in the tree, so the board
      // prints ln(cos u) and the note says where the modulus would be
      if (expr.name === 'tan') return mul(scale, num(-1), call('ln', call('cos', expr.arg)));
      if (expr.name === 'cot') return mul(scale, call('ln', call('sin', expr.arg)));
      // ∫ sec u du = ln(sec u + tan u) and ∫ csc u du = ln(csc u − cot u): the modulus is not in the tree, so the
      // board prints the same line a textbook writes without it and the note says where it belongs
      if (expr.name === 'sec') return mul(scale, call('ln', add(call('sec', expr.arg), call('tan', expr.arg))));
      if (expr.name === 'csc') return mul(scale, call('ln', add(call('csc', expr.arg), mul(num(-1), call('cot', expr.arg)))));
      if (expr.name === 'ln') {
        // ∫ ln(u) du = u ln u − u
        return mul(scale, add(mul(expr.arg, call('ln', expr.arg)), mul(num(-1), expr.arg)));
      }
    }
    throw new Error('this integral needs the maths service');
  }
  throw new Error('this integral needs the maths service');
}

// ---------------------------------------------------------------- printing

const RENDERED: Record<FnName, string> = {
  sin: '\\sin',
  cos: '\\cos',
  tan: '\\tan',
  cot: '\\cot',
  sec: '\\sec',
  csc: '\\csc',
  ln: '\\ln',
  log: '\\log',
  exp: '\\exp',
  sqrt: '\\sqrt',
  asin: '\\arcsin',
  acos: '\\arccos',
  atan: '\\arctan',
  sinh: '\\sinh',
  cosh: '\\cosh',
  tanh: '\\tanh',
};

function needsParens(expr: Expr): boolean {
  return expr.k === 'add' || (expr.k === 'mul' && expr.factors.some((factor) => factor.k === 'add'));
}

function wrap(expr: Expr): string {
  return needsParens(expr) ? `\\left(${latex(expr)}\\right)` : latex(expr);
}

function latexProduct(factors: Expr[]): string {
  // a sum under a single factor needs its brackets: -(2x + 1), never -2x + 1
  if (factors.length === 1 && factors[0].k === 'add') return `\\left(${latex(factors[0])}\\right)`;
  // a leading negative number is a minus sign, never "-1\," followed by the rest
  const lead = factors[0];
  if (lead && lead.k === 'num' && lead.v.isNegative()) {
    const magnitude = lead.v.neg();
    const rest = magnitude.equals(Frac.ONE) ? factors.slice(1) : [num(magnitude), ...factors.slice(1)];
    if (rest.length === 0) return lead.v.toLatex();
    return `-${latexProduct(rest)}`;
  }
  const numerator: Expr[] = [];
  const denominator: Expr[] = [];
  for (const factor of factors) {
    if (factor.k === 'num' && !factor.v.isInteger()) {
      numerator.push(num(new Frac(factor.v.n)));
      denominator.push(num(new Frac(factor.v.d)));
      continue;
    }
    if (factor.k === 'pow') {
      const exponent = constantValue(factor.exp);
      if (exponent !== null && exponent.isNegative()) {
        denominator.push(power(factor.base, num(exponent.neg())));
        continue;
      }
    }
    numerator.push(factor);
  }
  // a lone "1" over a denominator is never written: x³/3, not 1x³/3
  const top = numerator.length === 0 ? '1' : joinFactors(numerator);
  if (denominator.length === 0) return top;
  return `\\frac{${top}}{${joinFactors(denominator)}}`;
}

function joinFactors(factors: Expr[]): string {
  const kept = factors.length > 1 ? factors.filter((factor) => !isNum(factor, 1)) : factors;
  const list = kept.length === 0 ? [num(1)] : kept;
  // a fraction's own top and bottom are delimited by the fraction bar, so a single sum needs no brackets
  if (list.length === 1) return latex(list[0]);
  return list.map(joinFactor).join('\\,');
}

function joinFactor(factor: Expr): string {
  if (factor.k === 'pow') {
    const exponent = constantValue(factor.exp);
    if (exponent !== null && exponent.isNegative()) return `\\frac{1}{${wrap(factor.base)}}`;
  }
  return wrap(factor);
}

export function latex(expr: Expr): string {
  switch (expr.k) {
    case 'num':
      return expr.v.toLatex();
    case 'const':
      return expr.name === 'e' ? 'e' : '\\pi';
    case 'var':
      return expr.name;
    case 'add': {
      let out = '';
      expr.terms.forEach((term, index) => {
        const { coefficient, rest } = splitCoefficient(term);
        const negative = coefficient.isNegative();
        const magnitude = negative ? coefficient.neg() : coefficient;
        const body = latex(mul(num(magnitude), rest));
        // a negated sum keeps its brackets: −(2x + 1), never −2x + 1. A numeric coefficient already separates itself,
        // so only a bare −(sum) needs them: −2(x + 1) reads correctly without a second pair.
        const shown = rest.k === 'add' && magnitude.equals(Frac.ONE) ? `\\left(${body}\\right)` : body;
        if (index === 0) out += negative ? `-${shown}` : shown;
        else out += ` ${negative ? '-' : '+'} ${shown}`;
      });
      return out;
    }
    case 'mul':
      return latexProduct(expr.factors);
    case 'pow': {
      const exponent = constantValue(expr.exp);
      if (exponent !== null && exponent.isNegative()) {
        return `\\frac{1}{${wrap(power(expr.base, num(exponent.neg())))}}`;
      }
      // a square root is written as one: `√3`, not `3^{1/2}` (ADR-147, where a surd reaches the board from arctan)
      if (exponent !== null && exponent.equals(new Frac(1, 2))) return `\\sqrt{${latex(expr.base)}}`;
      return `${wrap(expr.base)}^{${latex(expr.exp)}}`;
    }
    case 'fn':
      return `${RENDERED[expr.name]}\\left(${latex(expr.arg)}\\right)`;
  }
}
