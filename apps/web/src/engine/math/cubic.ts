import { Frac } from './fraction';

/**
 * A cubic with no rational root still has real roots, and the offline engine can find them: depress the cubic to
 * `t³ + pt + q`, read its discriminant, and answer with Cardano's formula where the root is unique or the
 * trigonometric form where three roots are real. The answer is **numeric** — exact surds stay a SymPy job — so
 * every root is substituted back before it is printed, and a root that does not survive that check throws.
 *
 * Coefficients are `[d, c, b, a]`, the same order the polynomial solver uses.
 */

export interface DepressedCubic {
  /** the shift that removes the square term: x = t - shift */
  shift: Frac;
  p: Frac;
  q: Frac;
}

export interface CubicRoots {
  roots: number[];
  /** how many real roots the discriminant promised */
  kind: 'one' | 'double' | 'three';
  /** (q/2)² + (p/3)³ — negative means three real roots (casus irreducibilis) */
  discriminant: Frac;
}

/** x³ + bx² + cx + d → t³ + pt + q with x = t - b/3. */
export function depressCubic(d: Frac, c: Frac, b: Frac, a: Frac): DepressedCubic {
  const shift = b.div(a.mul(new Frac(3)));
  const p = c.div(a).sub(b.mul(b).div(a.mul(a).mul(new Frac(3))));
  const q = d
    .div(a)
    .sub(b.mul(c).div(a.mul(a).mul(new Frac(3))))
    .add(b.pow(3).mul(new Frac(2)).div(a.pow(3).mul(new Frac(27))));
  return { shift, p, q };
}

/** The depressed cubic's discriminant, exactly. */
export function cubicDiscriminant(p: Frac, q: Frac): Frac {
  return q.div(new Frac(2)).pow(2).add(p.div(new Frac(3)).pow(3));
}

/** A decimal root, rounded and trimmed, with no `-0` left behind. */
export function rootLatex(value: number, places = 6): string {
  const rounded = Number(value.toFixed(places));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

const residual = (coeffs: number[], x: number): number => {
  const [d, c, b, a] = coeffs;
  return Math.abs(((a * x + b) * x + c) * x + d);
};

const scaleOf = (coeffs: number[], x: number): number => {
  const [d, c, b, a] = coeffs;
  const size = Math.abs(x) + 1;
  return Math.abs(a) * size ** 3 + Math.abs(b) * size ** 2 + Math.abs(c) * size + Math.abs(d) + 1;
};

/** Newton on the depressed cubic: Cardano loses digits when the two cube roots nearly cancel. */
function polish(t: number, p: number, q: number): number {
  let value = t;
  for (let step = 0; step < 8; step += 1) {
    const f = (value * value + p) * value + q;
    const slope = 3 * value * value + p;
    if (!Number.isFinite(slope) || Math.abs(slope) < 1e-12) break;
    const next = value - f / slope;
    if (!Number.isFinite(next)) break;
    value = next;
  }
  return value;
}

/**
 * Every real root of a cubic, or null when the substitution check fails. The roots come back **rounded to the
 * printed precision**, because they are the answer a class reads: the unrounded estimate has to pass a tight check
 * and the rounded one a looser check, and neither is allowed to be a guess.
 */
export function realCubicRoots(coeffs: Frac[]): CubicRoots | null {
  const [d, c, b, a] = coeffs;
  if (!a || a.isZero()) return null;
  const { shift, p, q } = depressCubic(d, c, b, a);
  const discriminant = cubicDiscriminant(p, q);
  const pn = p.toNumber();
  const qn = q.toNumber();
  const sn = shift.toNumber();

  let estimates: number[];
  let kind: CubicRoots['kind'];
  if (discriminant.isZero()) {
    kind = 'double';
    // (t - u)²(t + 2u) = t³ - 3u²t + 2u³, so a zero discriminant is the double root u and the single root -2u
    const u = Math.cbrt(qn / 2);
    estimates = [u, -2 * u];
  } else if (discriminant.isNegative()) {
    kind = 'three';
    if (pn >= 0) return null;
    const radius = 2 * Math.sqrt(-pn / 3);
    const argument = Math.max(-1, Math.min(1, (3 * qn) / (pn * radius)));
    const theta = Math.acos(argument) / 3;
    estimates = [0, 1, 2].map((k) => radius * Math.cos(theta - (2 * Math.PI * k) / 3));
  } else {
    kind = 'one';
    const root = Math.sqrt(discriminant.toNumber());
    estimates = [Math.cbrt(-qn / 2 + root) + Math.cbrt(-qn / 2 - root)];
  }

  const numbers = coeffs.map((value) => value.toNumber());
  const roots: number[] = [];
  for (const estimate of estimates) {
    const x = polish(estimate, pn, qn) - sn;
    if (!Number.isFinite(x)) return null;
    if (residual(numbers, x) > 1e-9 * scaleOf(numbers, x)) return null;
    const rounded = Number(x.toFixed(6));
    const shown = Object.is(rounded, -0) ? 0 : rounded;
    if (residual(numbers, shown) > 1e-4 * scaleOf(numbers, shown)) return null;
    if (roots.some((seen) => Math.abs(seen - shown) < 1e-6)) continue;
    roots.push(shown);
  }
  if (roots.length === 0) return null;
  roots.sort((left, right) => left - right);
  return { roots, kind, discriminant };
}
