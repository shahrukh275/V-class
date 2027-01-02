/**
 * A 0/0 limit is a series in disguise (ADR-138). `sin x / x`, `(1 − cos x)/x²` and `(e^x − 1)/x` have no value at
 * the point, but their expansion around it does — and the constant term of that expansion *is* the limit. This
 * module expands an expression into exact `Frac` coefficients around a point, using the same table the series verb
 * prints (`sin`, `cos`, `exp`, `ln(1+u)`, `1/(1−u)`), so a limit needs no Python. The expansion is a Laurent series,
 * because the interesting cases divide by a term that vanishes at the point. Anything outside the table is refused
 * and `runMathActionWithAi` still escalates it to SymPy.
 */
import { Frac } from './fraction';
import type { Expr } from './symbolic';

/** How far the expansion reaches in each direction; a board limit needs a handful of terms, not a textbook. */
const MAX_ORDER = 8;
const MAX_OFFSET = 6;

/** `c₀uᵐ + c₁uᵐ⁺¹ + …` in `u = v − at`, with `m = offset` and `c[0]` never zero unless the series is exactly zero. */
export interface Laurent {
  offset: number;
  c: Frac[];
}

const ZERO: Laurent = { offset: 0, c: [] };

function normalise(offset: number, c: Frac[]): Laurent {
  let start = 0;
  while (start < c.length && c[start].isZero()) start += 1;
  if (start === c.length) return ZERO;
  const trimmed = c.slice(start, start + MAX_ORDER + 1);
  while (trimmed.length > 1 && trimmed[trimmed.length - 1].isZero()) trimmed.pop();
  const shifted = offset + start;
  if (Math.abs(shifted) > MAX_OFFSET) return ZERO;
  return { offset: shifted, c: trimmed };
}

function isZero(series: Laurent): boolean {
  return series.c.length === 0;
}

function addSeries(a: Laurent, b: Laurent): Laurent {
  if (isZero(a)) return b;
  if (isZero(b)) return a;
  const offset = Math.min(a.offset, b.offset);
  const length = Math.max(a.offset + a.c.length, b.offset + b.c.length) - offset;
  const out = Array.from({ length }, () => Frac.ZERO);
  a.c.forEach((coefficient, i) => {
    const at = a.offset - offset + i;
    out[at] = out[at].add(coefficient);
  });
  b.c.forEach((coefficient, i) => {
    const at = b.offset - offset + i;
    out[at] = out[at].add(coefficient);
  });
  return normalise(offset, out);
}

function mulSeries(a: Laurent, b: Laurent): Laurent {
  if (isZero(a) || isZero(b)) return ZERO;
  const length = Math.min(a.c.length + b.c.length - 1, MAX_ORDER + 1);
  const out = Array.from({ length }, () => Frac.ZERO);
  for (let i = 0; i < a.c.length; i += 1) {
    for (let j = 0; j < b.c.length && i + j < length; j += 1) {
      out[i + j] = out[i + j].add(a.c[i].mul(b.c[j]));
    }
  }
  return normalise(a.offset + b.offset, out);
}

/** `1 / f` by the recurrence `b₀ = 1/f₀`, `bₙ = −(Σ_{k=1..n} fₖ bₙ₋ₖ)/f₀`; the offset flips. */
function inverseSeries(series: Laurent): Laurent | null {
  if (isZero(series)) return null;
  const f0 = series.c[0];
  const length = Math.max(1, Math.min(MAX_ORDER + 1, MAX_ORDER + 1 + series.offset));
  const out: Frac[] = [Frac.ONE.div(f0)];
  for (let n = 1; n < length; n += 1) {
    let sum = Frac.ZERO;
    for (let k = 1; k <= n && k < series.c.length; k += 1) sum = sum.add(series.c[k].mul(out[n - k]));
    out.push(sum.neg().div(f0));
  }
  return normalise(-series.offset, out);
}

function powerSeries(series: Laurent, k: number): Laurent | null {
  const inverse = k < 0 ? inverseSeries(series) : null;
  if (k < 0 && !inverse) return null;
  let total: Laurent = { offset: 0, c: [Frac.ONE] };
  const base = inverse ?? series;
  for (let i = 0; i < Math.abs(k); i += 1) {
    total = mulSeries(total, base);
    if (isZero(total)) return null;
  }
  return total;
}

/** The exact value of a constant sub-expression, so `x^(1/2)` and `x^0.5` reach the same branch. */
function constantFrac(expr: Expr): Frac | null {
  switch (expr.k) {
    case 'num':
      return expr.v;
    case 'add': {
      let total = Frac.ZERO;
      for (const term of expr.terms) {
        const part = constantFrac(term);
        if (!part) return null;
        total = total.add(part);
      }
      return total;
    }
    case 'mul': {
      let total = Frac.ONE;
      for (const factor of expr.factors) {
        const part = constantFrac(factor);
        if (!part) return null;
        total = total.mul(part);
      }
      return total;
    }
    case 'pow': {
      const base = constantFrac(expr.base);
      const exponent = constantFrac(expr.exp);
      if (!base || !exponent || !exponent.isInteger()) return null;
      const k = Number(exponent.n);
      return k < 0 ? Frac.ONE.div(base.pow(-k)) : base.pow(k);
    }
    default:
      return null;
  }
}

function factorial(k: number): Frac {
  let value = Frac.ONE;
  for (let i = 2; i <= k; i += 1) value = value.mul(new Frac(i));
  return value;
}

const EXP = (k: number) => Frac.ONE.div(factorial(k));
const SIN = (k: number) => (k % 2 === 0 ? Frac.ZERO : new Frac(k % 4 === 1 ? 1 : -1).div(factorial(k)));
const COS = (k: number) => (k % 2 === 1 ? Frac.ZERO : new Frac(k % 4 === 0 ? 1 : -1).div(factorial(k)));
const LN1P = (k: number) => (k === 0 ? Frac.ZERO : new Frac(k % 2 === 1 ? 1 : -1, k));
/** (1+u)^{1/2}: 1, 1/2, −1/8, 1/16, −5/128 … */
const SQRT1P = (k: number) => {
  if (k === 0) return Frac.ONE;
  let value = Frac.ONE;
  for (let i = 1; i <= k; i += 1) value = value.mul(new Frac(3 - 2 * i, 2 * i));
  return value;
};

/** The exact `q`-th root of a rational, or null when it is irrational (`2^(1/2)`, `3^(1/3)`). */
function intRoot(value: bigint, q: number): bigint | null {
  if (value < 0n) return null;
  if (value === 0n || value === 1n) return value;
  let low = 0n;
  let high = value;
  while (low <= high) {
    const middle = (low + high) / 2n;
    const raised = middle ** BigInt(q);
    if (raised === value) return middle;
    if (raised < value) low = middle + 1n;
    else high = middle - 1n;
  }
  return null;
}

function rationalRoot(value: Frac, q: number): Frac | null {
  const top = intRoot(value.n, q);
  const bottom = intRoot(value.d, q);
  return top === null || bottom === null ? null : new Frac(top, bottom);
}

/** The binomial coefficients of `(1+w)^alpha` for a rational `alpha`: alpha, alpha(alpha-1)/2, … */
function binomial(alpha: Frac) {
  return (k: number): Frac => {
    let value = Frac.ONE;
    for (let i = 0; i < k; i += 1) value = value.mul(alpha.sub(new Frac(i))).div(new Frac(i + 1));
    return value;
  };
}

/**
 * `base^alpha` for a rational `alpha`, when it is exact: the constant term must have an exact `q`-th root
 * (`sqrt(1+x)` works, `sqrt(2+x)` needs `\sqrt2` and is refused) and the series must not start below degree 0.
 */
function fractionalPower(base: Laurent, alpha: Frac): Laurent | null {
  if (isZero(base) || base.offset !== 0) return null;
  const constant = base.c[0];
  const q = Number(alpha.d);
  const root = rationalRoot(constant, q);
  if (!root) return null;
  const rest = base.c.map((value, index) => (index === 0 ? Frac.ZERO : value.div(constant)));
  const w = normalise(0, rest);
  const composed = isZero(w) ? { offset: 0, c: [Frac.ONE] } : compose(binomial(alpha), w);
  if (!composed) return null;
  const p = Number(alpha.n);
  const scale = p < 0 ? Frac.ONE.div(root.pow(-p)) : root.pow(p);
  return normalise(0, composed.c.map((value) => value.mul(scale)));
}

/**
 * Compose a Maclaurin series with `u`, which must start above degree 0: `sin u` needs no value of `sin` itself, only
 * the coefficients of the table, so any `u` that vanishes at the point composes exactly. A `u` with a constant term
 * would need `sin 1`, which is not a `Frac`, so that is refused.
 */
function compose(a: (k: number) => Frac, u: Laurent): Laurent | null {
  if (u.offset <= 0) return null;
  let result: Laurent = ZERO;
  let powerOfU: Laurent = { offset: 0, c: [Frac.ONE] };
  for (let k = 0; k <= MAX_ORDER; k += 1) {
    const coefficient = a(k);
    if (!coefficient.isZero()) {
      result = addSeries(result, { offset: powerOfU.offset, c: powerOfU.c.map((value) => value.mul(coefficient)) });
    }
    if (k === MAX_ORDER) break;
    powerOfU = mulSeries(powerOfU, u);
    if (isZero(powerOfU)) break;
  }
  return isZero(result) ? null : result;
}

/** The `u` of `1 + u`, the argument `ln` and `sqrt` expand in. */
function onePlus(series: Laurent): Laurent | null {
  const shifted = addSeries(series, { offset: 0, c: [Frac.ONE] });
  if (isZero(shifted) || shifted.offset !== 0) return null;
  const rest: Frac[] = [...shifted.c];
  rest[0] = Frac.ZERO;
  return normalise(0, rest);
}

function seriesOf(expr: Expr, v: string, at: Frac): Laurent | null {
  switch (expr.k) {
    case 'num':
      return expr.v.isZero() ? ZERO : { offset: 0, c: [expr.v] };
    case 'const':
      // π and e have no exact value here, and `sin 1` would need one: refuse rather than round
      return null;
    case 'var':
      if (expr.name !== v) return null;
      // u = v − at, so v = at + u: the constant term is the point itself, not its negative
      return at.isZero() ? { offset: 1, c: [Frac.ONE] } : { offset: 0, c: [at, Frac.ONE] };
    case 'add': {
      let total: Laurent = ZERO;
      for (const term of expr.terms) {
        const part = seriesOf(term, v, at);
        if (!part) return null;
        total = addSeries(total, part);
      }
      return total;
    }
    case 'mul': {
      let total: Laurent = { offset: 0, c: [Frac.ONE] };
      for (const factor of expr.factors) {
        const part = seriesOf(factor, v, at);
        if (!part) return null;
        total = mulSeries(total, part);
      }
      return total;
    }
    case 'pow': {
      if (expr.base.k === 'const' && expr.base.name === 'e') {
        // e^u needs no other value: its series composes with any u that vanishes at the point
        const exponent = seriesOf(expr.exp, v, at);
        return exponent ? compose(EXP, exponent) : null;
      }
      const exponent = constantFrac(expr.exp);
      if (!exponent) return null;
      if (!exponent.isInteger()) {
        const base = seriesOf(expr.base, v, at);
        return base ? fractionalPower(base, exponent) : null;
      }
      const k = Number(exponent.n);
      if (Math.abs(k) > MAX_OFFSET) return null;
      const base = seriesOf(expr.base, v, at);
      return base ? powerSeries(base, k) : null;
    }
    case 'fn': {
      const argument = seriesOf(expr.arg, v, at);
      if (!argument) return null;
      switch (expr.name) {
        case 'sin':
          return compose(SIN, argument);
        case 'cos':
          return compose(COS, argument);
        case 'exp':
          return compose(EXP, argument);
        case 'tan': {
          const top = compose(SIN, argument);
          const bottom = compose(COS, argument);
          if (!top || !bottom) return null;
          const inverse = inverseSeries(bottom);
          return inverse ? mulSeries(top, inverse) : null;
        }
        case 'ln': {
          const shifted = onePlus(argument);
          return shifted ? compose(LN1P, shifted) : null;
        }
        case 'sqrt': {
          const shifted = onePlus(argument);
          return shifted ? compose(SQRT1P, shifted) : null;
        }
        default:
          return null;
      }
    }
    default:
      return null;
  }
}

export interface SeriesLimit {
  /** the expansion around the point: `offset` plus ascending coefficients */
  series: Laurent;
  /** the constant term, which is the limit */
  value: Frac;
}

/**
 * The limit of `expr` at `at`, by expanding around the point. A series that starts below degree 0 has no finite limit
 * (`1/x` at 0); one that starts above it tends to 0. Anything outside the table is `null`, so the caller escalates to
 * SymPy instead of writing a guess.
 */
export function limitBySeries(expr: Expr, v: string, at: Frac): SeriesLimit | null {
  const series = seriesOf(expr, v, at);
  if (!series || isZero(series)) return null;
  if (series.offset < 0) return null;
  const value = series.offset === 0 ? series.c[0] : Frac.ZERO;
  return { series, value };
}

/** One term of a partial expansion, as a board writes it. */
function termLatex(coefficient: Frac, degree: number, v: string): string {
  const magnitude = coefficient.isNegative() ? coefficient.neg() : coefficient;
  if (degree === 0) return `${coefficient.isNegative() ? '-' : ''}${magnitude.toString()}`;
  const body =
    degree === 1
      ? magnitude.equals(Frac.ONE) ? v : `${magnitude.toString()}${v}`
      : magnitude.equals(Frac.ONE) ? `${v}^{${degree}}` : `${magnitude.toString()}${v}^{${degree}}`;
  return coefficient.isNegative() ? `-${body}` : body;
}

/** `1 - \frac{x^{2}}{6} + \cdots`, the way a board writes a partial expansion. */
export function seriesLatex(series: Laurent, v: string): string {
  const shown = series.c.slice(0, 4);
  let text = '';
  shown.forEach((coefficient, index) => {
    if (coefficient.isZero()) return;
    const piece = termLatex(coefficient, series.offset + index, v);
    if (!text) text = piece;
    else text += piece.startsWith('-') ? ` - ${piece.slice(1)}` : ` + ${piece}`;
  });
  return text ? `${text} + \\cdots` : '0';
}
