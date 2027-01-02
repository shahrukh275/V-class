/**
 * Exponential and fractional-power equations, solved exactly (ADR-140). `2^x = 8` is a one-line school question, but
 * the polynomial solver cannot read it (the exponent holds the variable) and the SymPy sidecar is optional, so a LAN
 * classroom was left with a refusal. Each accepted shape is read from the text, because the symbolic parser refuses a
 * non-constant exponent: the answer is written only when it is a `Frac`, and anything else throws so
 * `runMathActionWithAi` still escalates to the sidecar.
 */
import { Frac } from './fraction';
import type { MathOutcome } from './solver';

/** `2`, `-3`, `1/25`, `2.5` — the right-hand side of a school radix equation. */
function rationalLiteral(text: string): Frac | null {
  const trimmed = text.trim();
  const negative = /^[-−]/.test(trimmed);
  const body = trimmed.replace(/^[-−]\s*/, '');
  const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(body);
  if (fraction) {
    const value = new Frac(BigInt(fraction[1]), BigInt(fraction[2]));
    return negative ? value.neg() : value;
  }
  const decimal = /^(\d+)(?:\.(\d+))?$/.exec(body);
  if (!decimal) return null;
  const digits = decimal[2] ?? '';
  const scale = 10n ** BigInt(digits.length);
  const value = new Frac(BigInt(decimal[1]) * scale + (digits ? BigInt(digits) : 0n), scale);
  return negative ? value.neg() : value;
}

/** `x`, `2x`, `x+1`, `2x-3`, `2*x + 1` — the exponent a board writes, as `mx + c`. */
function linearIn(text: string, v: string): { a: Frac; b: Frac } | null {
  const body = text.replace(/\s+/g, '').replace(/^\((.*)\)$/u, '$1');
  if (!body) return null;
  const terms = body.replace(/-/g, '+-').split('+').filter(Boolean);
  let a = Frac.ZERO;
  let b = Frac.ZERO;
  for (const term of terms) {
    if (term.includes(v)) {
      const coefficient = term.replace(new RegExp(`\\*?${v}`, 'u'), '');
      if (coefficient !== term && coefficient !== '' && !/^[-−]?\d+(?:\.\d+)?$/.test(coefficient)) return null;
      const value = coefficient === '' ? Frac.ONE : rationalLiteral(coefficient);
      if (!value) return null;
      a = a.add(value);
      continue;
    }
    const value = rationalLiteral(term);
    if (!value) return null;
    b = b.add(value);
  }
  return a.isZero() ? null : { a, b };
}

/** A base of 0, 1 or a negative number has no single-valued exponential, so it is not a radix equation. */
function usableBase(value: Frac): boolean {
  return value.n > 0n && !value.equals(Frac.ONE);
}

/** `a^k` for small integer `k`: the only exponents a board writes are small integers. */
function exponentOf(base: Frac, target: Frac): Frac | null {
  let power = Frac.ONE;
  for (let k = 1; k <= 12; k += 1) {
    power = power.mul(base);
    if (power.equals(target)) return new Frac(k);
  }
  power = Frac.ONE;
  for (let k = 1; k <= 12; k += 1) {
    power = power.div(base);
    if (power.equals(target)) return new Frac(-k);
  }
  return null;
}

/** A shape that matched the table either has an answer, or is a radix equation whose answer is not exact. */
type Match = { kind: 'outcome'; outcome: MathOutcome } | { kind: 'refuse' };

/** `a^(mx+c) = b` with `b = a^k`, which leaves the linear equation `mx + c = k`. */
function exponential(left: string, right: string, v: string): Match | null {
  const match = /^([-−]?\d+(?:\.\d+)?)\s*\^\s*(.+)$/u.exec(left.trim());
  if (!match) return null;
  const base = rationalLiteral(match[1]);
  const value = rationalLiteral(right);
  if (!base || !value || !usableBase(base)) return null;
  const exponent = linearIn(match[2], v);
  if (!exponent) return null;
  // a shape this table owns, but the right side is not a power of the base: 2^x = 3 has no exact answer here
  if (!rationalLiteral(right)) return { kind: 'refuse' };
  const k = exponentOf(base, value);
  if (!k) return { kind: 'refuse' };
  const solution = k.sub(exponent.b).div(exponent.a);
  const written = match[2].trim();
  const steps: MathOutcome['steps'] = [
    { latex: `${base.toString()}^{${written}} = ${value.toString()}`, note: 'given' },
    {
      latex: `${value.toString()} = ${base.toString()}^{${k.toString()}}`,
      note: 'ডান পক্ষকে একই ভিত্তির ঘাত হিসেবে লেখা · right side as a power of the same base',
    },
    {
      latex: `${written} = ${k.toString()}`,
      note: 'ভিত্তি সমান হলে ঘাতও সমান · equal bases have equal exponents',
    },
    { latex: `${v} = ${solution.toString()}`, note: 'রৈখিক সমীকরণের সমাধান · solved the linear equation' },
  ];
  return {
    kind: 'outcome',
    outcome: { op: 'solve', title: `সমাধান · solve (${v} = ?)`, steps, resultLatex: `${v} = ${solution.toString()}` },
  };
}

/** `v^(1/q) = b`, and its `sqrt v` spelling, when the raise is exact: `sqrt x = 5` gives 25. */
function fractional(left: string, right: string, v: string): Match | null {
  const body = left.trim();
  const sqrt = new RegExp(`^sqrt\\(?\\s*${v}\\s*\\)?$`, 'u').test(body);
  const power = new RegExp(`^${v}\\s*\\^\\s*\\(?\\s*([-−]?1)\\s*\\/\\s*(\\d+)\\s*\\)?$`, 'u').exec(body);
  if (!sqrt && !power) return null;
  const value = rationalLiteral(right);
  if (!value) return { kind: 'refuse' };
  const numerator = sqrt ? 1n : BigInt(power![1].replace('−', '-'));
  const denominator = sqrt ? 2n : BigInt(power![2]);
  const raised = value.pow(Number(denominator));
  const solution = numerator === 1n ? raised : Frac.ONE.div(raised);
  const steps: MathOutcome['steps'] = [
    { latex: `${body.replace(/\s+/g, '')} = ${value.toString()}`, note: 'given' },
    {
      latex: `${v} = ${value.toString()}^{${denominator.toString()}}`,
      note: 'দুই পক্ষকে ঘাতের উল্টো ঘাতে উন্নীত · raise both sides to the reciprocal power',
    },
    { latex: `${v} = ${solution.toString()}`, note: 'উত্তর · answer' },
  ];
  return {
    kind: 'outcome',
    outcome: { op: 'solve', title: `সমাধান · solve (${v} = ?)`, steps, resultLatex: `${v} = ${solution.toString()}` },
  };
}

/**
 * `log_a(mx+c) = k` (and its `ln` and plain `log` spellings), turned back into a power: the argument is `a^k`, which
 * leaves the same linear equation as an exponential. `log` without a base is base 10, which is what a Bengali school
 * writes; `ln` has no exact answer except `ln x = 0 → 1`, because `e^k` is not a `Frac`.
 */
function logarithmic(left: string, right: string, v: string): Match | null {
  const body = left.trim();
  const match = /^(ln|log)\s*_?\s*(\d+)?\s*\(?([^)]*)\)?$/u.exec(body);
  if (!match) return null;
  const name = match[1];
  const base = name === 'ln' ? null : match[2] ? rationalLiteral(match[2]) : new Frac(10);
  const argument = linearIn(match[3], v);
  if (!argument) return null;
  const value = rationalLiteral(right);
  if (!value || !value.isInteger()) return { kind: 'refuse' };
  const k = Number(value.n);
  // e^k is irrational for every k except 0, so only `ln x = 0` is exact offline
  if (!base) {
    if (k !== 0) return { kind: 'refuse' };
    const solution = Frac.ONE.sub(argument.b).div(argument.a);
    const steps: MathOutcome['steps'] = [
      { latex: `${body.replace(/\s+/g, '')} = 0`, note: 'given' },
      { latex: `${match[3].trim()} = e^{0} = 1`, note: 'লগের সংজ্ঞা · the definition of the logarithm' },
      { latex: `${v} = ${solution.toString()}`, note: 'উত্তর · answer' },
    ];
    return {
      kind: 'outcome',
      outcome: { op: 'solve', title: `সমাধান · solve (${v} = ?)`, steps, resultLatex: `${v} = ${solution.toString()}` },
    };
  }
  if (!usableBase(base)) return { kind: 'refuse' };
  const raised = k < 0 ? Frac.ONE.div(base.pow(-k)) : base.pow(k);
  const solution = raised.sub(argument.b).div(argument.a);
  const steps: MathOutcome['steps'] = [
    { latex: `${body.replace(/\s+/g, '')} = ${value.toString()}`, note: 'given' },
    {
      latex: `${match[3].trim()} = ${base.toString()}^{${value.toString()}} = ${raised.toString()}`,
      note: 'লগের সংজ্ঞা · the definition of the logarithm',
    },
    { latex: `${v} = ${solution.toString()}`, note: 'উত্তর · answer' },
  ];
  return {
    kind: 'outcome',
    outcome: { op: 'solve', title: `সমাধান · solve (${v} = ?)`, steps, resultLatex: `${v} = ${solution.toString()}` },
  };
}

/**
 * The outcome for a radix equation, or `null` when the equation is not one of these shapes (so the polynomial solver
 * still sees it). A shape that *is* one of them but whose answer is not a `Frac` (`2^x = 3`) throws rather than
 * printing an approximation.
 */
export function solveRadixEquation(src: string, v = 'x'): MathOutcome | null {
  const at = src.indexOf('=');
  if (at < 0) return null;
  const left = src.slice(0, at);
  const right = src.slice(at + 1);
  let refused = false;
  for (const [a, b] of [
    [left, right],
    [right, left],
  ]) {
    const found = exponential(a, b, v) ?? fractional(a, b, v) ?? logarithmic(a, b, v);
    if (!found) continue;
    if (found.kind === 'outcome') return found.outcome;
    refused = true;
  }
  if (refused) {
    throw new Error(
      'এই সমীকরণের উত্তর exact নয় · this equation has no exact rational answer, so the maths service is needed',
    );
  }
  return null;
}
