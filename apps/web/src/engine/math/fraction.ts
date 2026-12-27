/** Exact rational arithmetic on BigInt. No floating point in the maths engine. */

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export class Frac {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint | number, d: bigint | number = 1n) {
    let nn = typeof n === 'number' ? BigInt(n) : n;
    let dd = typeof d === 'number' ? BigInt(d) : d;
    if (dd === 0n) throw new Error('division by zero');
    if (dd < 0n) {
      nn = -nn;
      dd = -dd;
    }
    const g = gcd(nn, dd);
    this.n = nn / g;
    this.d = dd / g;
  }

  static readonly ZERO = new Frac(0);
  static readonly ONE = new Frac(1);

  add(o: Frac): Frac {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Frac): Frac {
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Frac): Frac {
    return new Frac(this.n * o.n, this.d * o.d);
  }
  div(o: Frac): Frac {
    if (o.n === 0n) throw new Error('division by zero');
    return new Frac(this.n * o.d, this.d * o.n);
  }
  neg(): Frac {
    return new Frac(-this.n, this.d);
  }
  pow(k: number): Frac {
    if (k < 0) throw new Error('negative exponent is not supported in this build');
    let out = Frac.ONE;
    for (let i = 0; i < k; i++) out = out.mul(this);
    return out;
  }
  isZero(): boolean {
    return this.n === 0n;
  }
  isNegative(): boolean {
    return this.n < 0n;
  }
  equals(o: Frac): boolean {
    return this.n === o.n && this.d === o.d;
  }
  isInteger(): boolean {
    return this.d === 1n;
  }
  toNumber(): number {
    return Number(this.n) / Number(this.d);
  }
  /** exact square root when numerator and denominator are perfect squares */
  exactSqrt(): Frac | null {
    if (this.n < 0n) return null;
    const rn = isqrt(this.n);
    const rd = isqrt(this.d);
    if (rn * rn !== this.n || rd * rd !== this.d) return null;
    return new Frac(rn, rd);
  }
  toLatex(): string {
    if (this.d === 1n) return this.n.toString();
    return this.n < 0n ? `-\\frac{${-this.n}}{${this.d}}` : `\\frac{${this.n}}{${this.d}}`;
  }
  /** for inline text (e.g. "1/2") */
  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`;
  }
}

export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new Error('negative');
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

export function parseDecimal(token: string): Frac {
  if (/^\d+$/.test(token)) return new Frac(BigInt(token));
  const m = /^(\d*)\.(\d+)$/.exec(token);
  if (!m) throw new Error(`invalid number: ${token}`);
  const whole = m[1] === '' ? 0n : BigInt(m[1]);
  const fracDigits = m[2];
  const den = 10n ** BigInt(fracDigits.length);
  return new Frac(whole * den + BigInt(fracDigits), den);
}
