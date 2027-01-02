import { Frac } from './fraction';

/** A polynomial in one variable x: index is the degree. Trailing zeros are trimmed. */
export type Poly = Frac[];

export function polyFrom(coeffs: Frac[]): Poly {
  const out = coeffs.slice();
  while (out.length > 1 && out[out.length - 1].isZero()) out.pop();
  if (out.length === 0) out.push(Frac.ZERO);
  return out;
}

export const ZERO_POLY: Poly = [Frac.ZERO];

export function deg(p: Poly): number {
  return p.length - 1;
}

export function isZeroPoly(p: Poly): boolean {
  return p.length === 1 && p[0].isZero();
}

export function add(a: Poly, b: Poly): Poly {
  const out: Frac[] = [];
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) out.push((a[i] ?? Frac.ZERO).add(b[i] ?? Frac.ZERO));
  return polyFrom(out);
}

export function sub(a: Poly, b: Poly): Poly {
  const out: Frac[] = [];
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) out.push((a[i] ?? Frac.ZERO).sub(b[i] ?? Frac.ZERO));
  return polyFrom(out);
}

export function scale(a: Poly, k: Frac): Poly {
  return polyFrom(a.map((c) => c.mul(k)));
}

export function mul(a: Poly, b: Poly): Poly {
  const out: Frac[] = new Array(a.length + b.length - 1).fill(Frac.ZERO);
  for (let i = 0; i < a.length; i++) {
    if (a[i].isZero()) continue;
    for (let j = 0; j < b.length; j++) {
      if (b[j].isZero()) continue;
      out[i + j] = out[i + j].add(a[i].mul(b[j]));
    }
  }
  return polyFrom(out);
}

export function pow(a: Poly, k: number): Poly {
  if (k < 0 || !Number.isInteger(k)) throw new Error('exponent must be a non-negative integer');
  let out: Poly = [Frac.ONE];
  for (let i = 0; i < k; i++) out = mul(out, a);
  return out;
}

export function isConstant(p: Poly): boolean {
  return deg(p) === 0;
}

/** LaTeX for a polynomial, descending powers, e.g. 2x^{2} - 3x + 1 */
export function polyToLatex(p: Poly, v = 'x'): string {
  if (isZeroPoly(p)) return '0';
  const parts: string[] = [];
  for (let d = deg(p); d >= 0; d--) {
    const c = p[d];
    if (c.isZero()) continue;
    const negative = c.isNegative();
    const abs = negative ? c.neg() : c;
    let body: string;
    if (d === 0) {
      body = abs.toLatex();
    } else {
      const coeff = abs.equals(Frac.ONE) ? '' : abs.toLatex();
      const varPart = d === 1 ? v : `${v}^{${d}}`;
      body = `${coeff}${varPart}`;
    }
    if (parts.length === 0) parts.push(negative ? `-${body}` : body);
    else parts.push(`${negative ? '-' : '+'} ${body}`);
  }
  return parts.join(' ');
}

/** coefficients scaled to integers when possible (used by the rational-root factoring) */
export function toIntegerCoeffs(p: Poly): { coeffs: bigint[]; factor: Frac } | null {
  const dens = p.map((c) => c.d);
  const l = dens.reduce((acc, d) => lcm(acc, d), 1n);
  const coeffs = p.map((c) => c.n * (l / c.d));
  return { coeffs, factor: new Frac(1n, l) };
}

function lcm(a: bigint, b: bigint): bigint {
  const g = gcdBig(a, b);
  return (a / g) * b;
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

/** All rational roots of a polynomial with integer coefficients, via the rational root theorem. */
export function rationalRoots(p: Poly): Frac[] {
  if (isZeroPoly(p)) return [];
  const conv = toIntegerCoeffs(p);
  if (!conv) return [];
  let coeffs = conv.coeffs;
  // factor out x^k (root 0)
  const roots: Frac[] = [];
  let shift = 0;
  while (coeffs.length > 1 && coeffs[0] === 0n) {
    coeffs = coeffs.slice(1);
    shift++;
  }
  for (let i = 0; i < shift; i++) roots.push(Frac.ZERO);
  if (coeffs.length < 2) return roots;
  const a0 = coeffs[0] < 0n ? -coeffs[0] : coeffs[0];
  const an = coeffs[coeffs.length - 1] < 0n ? -coeffs[coeffs.length - 1] : coeffs[coeffs.length - 1];
  for (const pDiv of divisors(a0)) {
    for (const qDiv of divisors(an)) {
      for (const sign of [1n, -1n]) {
        const cand = new Frac(sign * pDiv, qDiv);
        if (evalAt(coeffs, cand).isZero() && !roots.some((r) => r.equals(cand))) roots.push(cand);
      }
    }
  }
  return roots;
}

function divisors(n: bigint): bigint[] {
  if (n === 0n) return [1n];
  const out: bigint[] = [];
  for (let i = 1n; i * i <= n && i <= 10_000n; i++) {
    if (n % i === 0n) {
      out.push(i);
      if (i !== n / i) out.push(n / i);
    }
  }
  return out.length ? out : [1n];
}

function evalAt(coeffs: bigint[], x: Frac): Frac {
  let acc = Frac.ZERO;
  for (let i = coeffs.length - 1; i >= 0; i--) acc = acc.mul(x).add(new Frac(coeffs[i]));
  return acc;
}

export function divBig(a: bigint, b: bigint): { q: bigint; r: bigint } {
  const q = a / b;
  return { q, r: a - q * b };
}
