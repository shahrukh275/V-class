/**
 * Partial fractions for a rational integrand (ADR-147): the one HSC topic the offline table could not touch, and the
 * reason `∫ x/(1+x³)` used to need the SymPy sidecar. Everything is exact rational arithmetic on coefficient arrays,
 * so the answer is the textbook's, not a decimal.
 *
 * Owned: a rational function whose denominator factors into `(x−r)^k` and at most one **irreducible** quadratic, to the
 * first power. Refused: a denominator with no rational root above degree two, an irrational root, a repeated
 * irreducible quadratic — each needs a form this engine cannot print exactly.
 */
import { Frac } from './fraction';
import { add, call, mul, num, power, variable, type Expr } from './symbolic';

/** Coefficients from the constant term up: `[3, 0, 2]` is `3 + 2x²`. */
type Poly = Frac[];

const ONE = Frac.ONE;
const ZERO = Frac.ZERO;

function trim(p: Poly): Poly {
  const out = [...p];
  while (out.length > 1 && out[out.length - 1]!.isZero()) out.pop();
  return out.length ? out : [ZERO];
}
const degree = (p: Poly): number => trim(p).length - 1;
const isZeroPoly = (p: Poly): boolean => trim(p).every((coefficient) => coefficient.isZero());

function polyAdd(a: Poly, b: Poly): Poly {
  const out: Poly = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) out.push((a[i] ?? ZERO).add(b[i] ?? ZERO));
  return trim(out);
}
const polySub = (a: Poly, b: Poly): Poly => polyAdd(a, b.map((coefficient) => coefficient.neg()));

function polyMul(a: Poly, b: Poly): Poly {
  const out: Poly = Array.from({ length: a.length + b.length - 1 }, () => ZERO);
  a.forEach((left, i) =>
    b.forEach((right, j) => {
      out[i + j] = out[i + j]!.add(left.mul(right));
    }),
  );
  return trim(out);
}
const polyScale = (p: Poly, k: Frac): Poly => trim(p.map((coefficient) => coefficient.mul(k)));
/** `(x − r)^k` */
function linearPower(r: Frac, k: number): Poly {
  let out: Poly = [ONE];
  for (let i = 0; i < k; i++) out = polyMul(out, [r.neg(), ONE]);
  return out;
}

/** Divide by `x − r`; null when `r` is not a root. */
function divideByLinear(p: Poly, r: Frac): Poly | null {
  const source = trim(p);
  const out: Poly = Array.from({ length: Math.max(source.length - 1, 1) }, () => ZERO);
  let carry = ZERO;
  for (let i = source.length - 1; i >= 1; i--) {
    carry = source[i]!.add(carry.mul(r));
    if (i - 1 < out.length) out[i - 1] = carry;
  }
  if (!source[0]!.add(carry.mul(r)).isZero()) return null;
  return trim(out);
}

function longDivide(numerator: Poly, denominator: Poly): { quotient: Poly; remainder: Poly } | null {
  if (isZeroPoly(denominator)) return null;
  const lead = denominator[degree(denominator)]!;
  const quotient: Poly = [ZERO];
  let rest = trim(numerator);
  while (!isZeroPoly(rest) && degree(rest) >= degree(denominator)) {
    const shift = degree(rest) - degree(denominator);
    const factor = rest[degree(rest)]!.div(lead);
    quotient[shift] = (quotient[shift] ?? ZERO).add(factor);
    rest = polySub(rest, trimmedShift(polyScale(denominator, factor), shift));
  }
  return { quotient: trim(quotient), remainder: trim(rest) };
}
const trimmedShift = (p: Poly, shift: number): Poly =>
  Array.from({ length: shift }, () => ZERO).concat(p);

function polyFromExpr(expr: Expr, v: string): Poly | null {
  switch (expr.k) {
    case 'num':
      return [expr.v];
    case 'var':
      return expr.name === v ? [ZERO, ONE] : null;
    case 'add': {
      let total: Poly = [ZERO];
      for (const term of expr.terms) {
        const part = polyFromExpr(term, v);
        if (!part) return null;
        total = polyAdd(total, part);
      }
      return total;
    }
    case 'mul': {
      let total: Poly = [ONE];
      for (const factor of expr.factors) {
        const part = polyFromExpr(factor, v);
        if (!part) return null;
        total = polyMul(total, part);
      }
      return total;
    }
    case 'pow': {
      if (expr.exp.k !== 'num' || expr.exp.v.d !== 1n || expr.exp.v.n < 0n || expr.exp.v.n > 8n) return null;
      const base = polyFromExpr(expr.base, v);
      if (!base) return null;
      let total: Poly = [ONE];
      for (let i = 0; i < Number(expr.exp.v.n); i++) total = polyMul(total, base);
      return total;
    }
    default:
      return null;
  }
}

/** A single ratio of polynomials: a negative power of a polynomial lands in the denominator. */
function rationalOf(expr: Expr, v: string): { top: Poly; bottom: Poly } | null {
  const factors = expr.k === 'mul' ? expr.factors : expr.k === 'fn' ? [] : [expr];
  if (!factors.length) return null;
  let top: Poly = [ONE];
  let bottom: Poly = [ONE];
  for (const factor of factors) {
    if (factor.k === 'pow' && factor.exp.k === 'num' && factor.exp.v.d === 1n && factor.exp.v.n < 0n) {
      const base = polyFromExpr(factor.base, v);
      if (!base) return null;
      for (let i = 0; i < Number(-factor.exp.v.n); i++) bottom = polyMul(bottom, base);
      continue;
    }
    const part = polyFromExpr(factor, v);
    if (!part) return null;
    top = polyMul(top, part);
  }
  if (isZeroPoly(bottom)) return null;
  return { top, bottom };
}

/**
 * One rational root of `p`, or null. A zero constant term means `x` itself divides the polynomial, and the rational root
 * theorem then covers the rest: every `±p/q` with `p` dividing the constant and `q` the leading coefficient.
 */
function anyRationalRoot(p: Poly): Frac | null {
  const source = trim(p);
  if (source[0]!.isZero()) return ZERO;
  const lead = source[degree(source)]!;
  const constant = source[0]!;
  const pMax = Math.min(Math.abs(Number(constant.n)), 600);
  const qMax = Math.min(Math.abs(Number(lead.n)), 60);
  for (let q = 1; q <= Math.max(qMax, 1); q++) {
    for (let pInt = 1; pInt <= pMax; pInt++) {
      for (const value of [new Frac(pInt, q), new Frac(-pInt, q)]) {
        if (divideByLinear(source, value)) return value;
      }
    }
  }
  return null;
}

/** Every rational root with its multiplicity, and the untouched tail (degree ≤ 2). */
function factorsOf(p: Poly): { roots: { r: Frac; k: number }[]; rest: Poly } | null {
  const roots: { r: Frac; k: number }[] = [];
  let rest = trim(p);
  // a zero root hides everything behind it, so the search repeats on what is left after each division
  for (let guard = 0; guard < 12 && degree(rest) >= 2; guard++) {
    const root = anyRationalRoot(rest);
    if (root === null) break;
    let count = 0;
    for (;;) {
      const divided = divideByLinear(rest, root);
      if (!divided) break;
      rest = divided;
      count += 1;
      if (degree(rest) === 0) break;
    }
    roots.push({ r: root, k: count });
    if (degree(rest) === 0) break;
  }
  // a linear tail is a root the theorem must have found; take it rather than dropping the factor
  if (degree(rest) === 1) {
    const root = rest[0]!.neg().div(rest[1]!);
    roots.push({ r: root, k: 1 });
    rest = [ONE];
  }
  if (degree(rest) > 2) return null;
  return { roots, rest: trim(rest) };
}

/** Solve `matrix · unknowns = rhs` exactly, or null when the system is singular. */
function solve(matrix: Frac[][], rhs: Frac[]): Frac[] | null {
  const size = rhs.length;
  const rows = matrix.map((row, index) => [...row, rhs[index] ?? ZERO]);
  for (let col = 0; col < size; col++) {
    let pivot = col;
    while (pivot < size && rows[pivot]![col]!.isZero()) pivot += 1;
    if (pivot === size) return null;
    [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
    const scale = rows[col]![col]!;
    rows[col] = rows[col]!.map((value) => value.div(scale));
    for (let other = 0; other < size; other++) {
      if (other === col) continue;
      const factor = rows[other]![col]!;
      if (factor.isZero()) continue;
      rows[other] = rows[other]!.map((value, index) => value.sub(factor.mul(rows[col]![index]!)));
    }
  }
  return rows.map((row) => row[size]!);
}

/**
 * `√value` split into `k·√b` with `b` free of square factors and `k` rational: `√8 = 2√2`, `√36 = 6√1`. A surd the
 * board can print exactly, which is what makes `∫dx/(x²+2)` answerable without a decimal (ADR-147).
 */
export function surdOf(value: Frac): { k: Frac; b: bigint } {
  const m = value.n * value.d; // √(n/d) = √(n·d)/d
  let rest = m < 0n ? -m : m;
  let outside = 1n;
  for (let i = 2n; i * i <= rest; i += 1n) {
    while (rest % (i * i) === 0n) {
      rest /= i * i;
      outside *= i;
    }
  }
  return { k: new Frac(outside, value.d), b: rest };
}

/**
 * ∫ p(x)/q(x) dx for the shapes this method owns, or null so the caller can refuse or escalate.
 */
export function integrateRational(expr: Expr, v: string): Expr | null {
  const rational = rationalOf(expr, v);
  if (!rational) return null;
  let { top, bottom } = rational;
  if (degree(bottom) < 1) return null;

  const divided = longDivide(top, bottom);
  if (!divided) return null;
  top = divided.remainder;

  const pieces: Expr[] = [];
  // ∫ c x^k dx = c x^{k+1}/(k+1)
  divided.quotient.forEach((coefficient, index) => {
    if (coefficient.isZero()) return;
    pieces.push(mul(num(coefficient.div(new Frac(index + 1))), power(variable(v), num(index + 1))));
  });

  if (!isZeroPoly(top)) {
    const factored = factorsOf(trim(bottom));
    if (!factored) return null;
    const { roots } = factored;
    const rest = trim(factored.rest);
    if (degree(rest) === 2) {
      const [c0, c1, c2] = [rest[0]!, rest[1]!, rest[2]!];
      const discriminant = c1.mul(c1).sub(new Frac(4).mul(c2).mul(c0));
      // a positive discriminant means two irrational roots, which this engine cannot print; a zero one is repeated
      if (!discriminant.isNegative()) return null;
    }
    const quadratic = degree(rest) === 2 ? rest : null;
    const quadraticOver = quadratic ? polyScale(quadratic, ONE.div(quadratic[degree(quadratic)]!)) : null;

    // basis terms, in the order they are printed: A_{i,j}/(x−r)^j, then (B x + C)/Q
    const linearTerms: { r: Frac; j: number }[] = [];
    for (const root of roots) for (let j = 1; j <= root.k; j++) linearTerms.push({ r: root.r, j });
    const unknownCount = linearTerms.length + (quadratic ? 2 : 0);
    const matrix: Frac[][] = Array.from({ length: unknownCount }, () => Array.from({ length: unknownCount }, () => ZERO));
    const rhs: Frac[] = Array.from({ length: unknownCount }, () => ZERO);

    // multiply the decomposition by the denominator: every basis term leaves a polynomial factor
    const multiplierForLinear = (term: { r: Frac; j: number }): Poly => {
      let out: Poly = [ONE];
      for (const root of roots) {
        const count = root.r.equals(term.r) ? root.k - term.j : root.k;
        for (let i = 0; i < count; i++) out = polyMul(out, linearPower(root.r, 1));
      }
      if (quadratic) out = polyMul(out, quadratic);
      return out;
    };
    const multiplierForQuadratic = (): Poly => {
      let out: Poly = [ONE];
      for (const root of roots) out = polyMul(out, linearPower(root.r, root.k));
      return out;
    };

    const numerator = trim(top);
    for (let row = 0; row < unknownCount; row++) {
      rhs[row] = numerator[row] ?? ZERO;
      let column = 0;
      for (const term of linearTerms) {
        matrix[row]![column] = multiplierForLinear(term)[row] ?? ZERO;
        column += 1;
      }
      if (quadratic) {
        const base = multiplierForQuadratic();
        matrix[row]![column] = (base[row - 1] ?? ZERO); // B: x · (D/Q)
        matrix[row]![column + 1] = base[row] ?? ZERO; // C: D/Q
      }
    }

    const solution = solve(matrix, rhs);
    if (!solution) return null;

    const x = variable(v);
    let column = 0;
    for (const term of linearTerms) {
      const coefficient = solution[column++]!;
      const inner = add(x, num(term.r.neg()));
      if (term.j === 1) {
        if (!coefficient.isZero()) pieces.push(mul(num(coefficient), call('ln', inner)));
      } else {
        const scale = coefficient.div(new Frac(1 - term.j));
        if (!coefficient.isZero()) pieces.push(mul(num(scale), power(inner, num(1 - term.j))));
      }
    }
    if (quadraticOver) {
      const [q0, p1] = [quadraticOver[0]!, quadraticOver[1]!];
      const b = solution[column]!;
      const c = solution[column + 1]!;
      const q = add(power(x, num(2)), mul(num(p1), x), num(q0));
      if (!b.isZero()) pieces.push(mul(num(b.div(new Frac(2))), call('ln', q)));
      const rest2 = c.sub(b.mul(p1).div(new Frac(2)));
      if (!rest2.isZero()) {
        // ∫ dx/(x²+px+q) = (2/√(4q−p²)) arctan((2x+p)/√(4q−p²)). With √disc = k√b, that is
        // (2/(k·b))√b · arctan((2x+p)·√b/(k·b)) — exact, and printed the way a board writes a surd
        const disc = new Frac(4).mul(q0).sub(p1.mul(p1));
        const { k, b } = surdOf(disc);
        const surd: Expr = b === 1n ? num(ONE) : power(num(new Frac(b)), num(new Frac(1, 2)));
        const scale = k.mul(new Frac(b));
        const coefficient = rest2.mul(new Frac(2)).div(scale);
        const argument = mul(add(mul(num(new Frac(2)), x), num(p1)), num(ONE.div(scale)), surd);
        pieces.push(mul(num(coefficient), surd, call('atan', argument)));
      }
    }
  }

  if (!pieces.length) return null;
  return pieces.length === 1 ? pieces[0]! : add(...pieces);
}
