import { Frac } from './fraction';
import {
  add,
  deg,
  isConstant,
  mul,
  polyFrom,
  polyToLatex,
  pow,
  rationalRoots,
  sub,
  type Poly,
} from './poly';
import { MathError, parseEquationWithVar } from './parser';
import type { MathOutcome, MathStep } from './solver';
import { latex, parse, type Expr } from './symbolic';

/**
 * Three shapes a Class 9 equation takes that the polynomial path cannot read, answered exactly (ADR-158):
 *
 * - a **rational equation** — one fraction on either side, `(x−1)/(x+1) = 2`. Cross-multiply, solve the polynomial, then
 *   throw away any root that makes a denominator zero.
 * - a **radical equation** — `√(x+3) = x−3`. Square both sides, solve, then keep only the roots that satisfy the
 *   unsquared equation, because squaring invents extraneous ones.
 * - a **biquadratic** — `x⁴ − 5x² + 4 = 0`. Substitute `u = x²`, solve the quadratic in `u`, then go back.
 *
 * Every answer is verified by exact substitution before it is printed, and a shape that cannot be solved exactly throws so
 * the SymPy sidecar answers instead of a guess appearing in green.
 */

/** Both sides of an equation as exact trees, or null when the line is not one equation in one unknown. */
function sides(src: string): { lhs: Expr; rhs: Expr; v: string } | null {
  const parts = src.split('=');
  if (parts.length !== 2) return null;
  try {
    const lhs = parse(parts[0]).expr;
    const rhs = parse(parts[1]).expr;
    const letters = new Set<string>();
    for (const side of [lhs, rhs]) collectVars(side, letters);
    if (letters.size > 1) return null;
    return { lhs, rhs, v: [...letters][0] ?? 'x' };
  } catch {
    return null;
  }
}

function collectVars(expr: Expr, into: Set<string>): void {
  switch (expr.k) {
    case 'var':
      into.add(expr.name);
      return;
    case 'add':
      expr.terms.forEach((term) => collectVars(term, into));
      return;
    case 'mul':
      expr.factors.forEach((factor) => collectVars(factor, into));
      return;
    case 'pow':
      collectVars(expr.base, into);
      collectVars(expr.exp, into);
      return;
    case 'fn':
      collectVars(expr.arg, into);
      return;
    default:
      return;
  }
}

/** A rational expression as `num/den` in exact coefficients, or null when it is not one. */
export function asRational(expr: Expr): { num: Poly; den: Poly } | null {
  switch (expr.k) {
    case 'num':
      return { num: polyFrom([expr.v]), den: polyFrom([Frac.ONE]) };
    case 'var':
      return { num: polyFrom([Frac.ZERO, Frac.ONE]), den: polyFrom([Frac.ONE]) };
    case 'add': {
      let total: { num: Poly; den: Poly } = { num: polyFrom([Frac.ZERO]), den: polyFrom([Frac.ONE]) };
      for (const term of expr.terms) {
        const part = asRational(term);
        if (!part) return null;
        total = {
          num: add(mul(total.num, part.den), mul(part.num, total.den)),
          den: mul(total.den, part.den),
        };
      }
      return total;
    }
    case 'mul': {
      let total: { num: Poly; den: Poly } = { num: polyFrom([Frac.ONE]), den: polyFrom([Frac.ONE]) };
      for (const factor of expr.factors) {
        const part = asRational(factor);
        if (!part) return null;
        total = { num: mul(total.num, part.num), den: mul(total.den, part.den) };
      }
      return total;
    }
    case 'pow': {
      if (expr.exp.k !== 'num' || !expr.exp.v.isInteger()) return null;
      const k = Number(expr.exp.v.toNumber());
      if (!Number.isSafeInteger(k) || Math.abs(k) > 6) return null;
      const base = asRational(expr.base);
      if (!base) return null;
      return k >= 0
        ? { num: pow(base.num, k), den: pow(base.den, k) }
        : { num: pow(base.den, -k), den: pow(base.num, -k) };
    }
    default:
      return null;
  }
}

/** The exact value of a tree at a point, or null when it needs a number this engine cannot print. */
function evalExact(expr: Expr, v: string, at: Frac): Frac | null {
  switch (expr.k) {
    case 'num':
      return expr.v;
    case 'var':
      return expr.name === v ? at : null;
    case 'add': {
      let total = Frac.ZERO;
      for (const term of expr.terms) {
        const value = evalExact(term, v, at);
        if (!value) return null;
        total = total.add(value);
      }
      return total;
    }
    case 'mul': {
      let total = Frac.ONE;
      for (const factor of expr.factors) {
        const value = evalExact(factor, v, at);
        if (!value) return null;
        total = total.mul(value);
      }
      return total;
    }
    case 'pow': {
      const base = evalExact(expr.base, v, at);
      if (!base || expr.exp.k !== 'num') return null;
      if (expr.exp.v.equals(HALF)) return exactRoot(base);
      if (!expr.exp.v.isInteger()) return null;
      const k = Number(expr.exp.v.toNumber());
      if (!Number.isSafeInteger(k) || Math.abs(k) > 12) return null;
      return k >= 0 ? base.pow(k) : Frac.ONE.div(base.pow(-k));
    }
    case 'fn':
      if (expr.name !== 'sqrt') return null;
      return exactRoot(evalExact(expr.arg, v, at));
    default:
      return null;
  }
}

/** A rational square root, when the radicand is a perfect square: the only exact `√` this engine prints. */
function exactRoot(value: Frac | null): Frac | null {
  if (!value || value.isNegative()) return null;
  return value.exactSqrt();
}

/**
 * Every exact root of a polynomial of degree ≤ 3, or null when a root is not rational or a surd this engine prints.
 * Degree 2 accepts a square-free discriminant as two surds; degree 3 needs a rational root first.
 */
function exactRoots(p: Poly, v: string): { roots: Frac[]; surds: string[] } | null {
  const d = deg(p);
  if (d === 0) return null;
  if (d === 1) return { roots: [p[0].neg().div(p[1])], surds: [] };
  if (d === 2) {
    const [c, b, a] = [p[0], p[1], p[2]];
    const disc = b.mul(b).sub(new Frac(4).mul(a).mul(c));
    if (disc.isNegative()) return { roots: [], surds: [] };
    const root = disc.exactSqrt();
    const twoA = new Frac(2).mul(a);
    if (!root) return null;
    const first = b.neg().add(root).div(twoA);
    const second = b.neg().sub(root).div(twoA);
    return { roots: first.equals(second) ? [first] : [first, second], surds: [] };
  }
  if (d === 3) {
    const rational = rationalRoots(p);
    if (rational.length === 0) return null;
    const root = rational[0];
    const quotient = divideByRoot(p, root);
    const tail = exactRoots(quotient, v);
    if (!tail) return null;
    const roots = [root, ...tail.roots].filter(
      (candidate, index, all) => all.findIndex((other) => other.equals(candidate)) === index,
    );
    return { roots, surds: tail.surds };
  }
  return null;
}

function divideByRoot(p: Poly, root: Frac): Poly {
  const out: Frac[] = new Array(deg(p)).fill(Frac.ZERO);
  let carry = Frac.ZERO;
  for (let i = deg(p); i >= 1; i -= 1) {
    const value = p[i].add(carry);
    out[i - 1] = value;
    carry = value.mul(root);
  }
  return polyFrom(out);
}

const rootList = (roots: Frac[], v: string): string =>
  roots.map((root) => `${v} = ${root.toLatex()}`).join(' \\;\\text{or}\\; ');

/** `(x−1)/(x+1) = 2` — cross-multiply, solve, and drop a root that divides by zero. */
export function solveRationalEquation(src: string): MathOutcome | null {
  const read = sides(src);
  if (!read) return null;
  const left = asRational(read.lhs);
  const right = asRational(read.rhs);
  if (!left || !right) return null;
  if (isConstant(left.den) && isConstant(right.den)) return null;
  const { v } = read;
  const cross = sub(mul(left.num, right.den), mul(right.num, left.den));
  if (deg(cross) > 3) return null;
  const solved = exactRoots(cross, v);
  if (!solved) return null;
  const steps: MathStep[] = [
    { latex: `${fractionLatex(left, v)} = ${fractionLatex(right, v)}`, note: 'প্রদত্ত সমীকরণ · given equation' },
    {
      latex: `${crossProduct(left.num, right.den, v)} = ${crossProduct(right.num, left.den, v)}`,
      note: 'আড়াআড়ি গুণ · cross-multiply',
    },
    { latex: `${polyToLatex(cross, v)} = 0`, note: 'সরল করা হলো · simplified' },
  ];
  const kept: Frac[] = [];
  for (const root of solved.roots) {
    // the excluded value is decided before the equation is evaluated, because at that root the evaluation itself is a
    // division by zero
    const zeroes = [left.den, right.den].some((den) => evaluatePoly(den, root).isZero());
    if (zeroes) {
      steps.push({ latex: `${v} = ${root.toLatex()}`, note: 'হর শূন্য হয় · the denominator is zero, so this root is excluded' });
      continue;
    }
    // the answer must satisfy the equation it was asked about, not only the polynomial it was reduced to
    const lhsValue = safeValue(read.lhs, v, root);
    const rhsValue = safeValue(read.rhs, v, root);
    if (!lhsValue || !rhsValue || !lhsValue.equals(rhsValue)) {
      steps.push({ latex: `${v} = ${root.toLatex()}`, note: 'মূল সমীকরণে বসিয়ে দেখা হলো না · this root does not satisfy the equation' });
      continue;
    }
    kept.push(root);
  }
  if (kept.length === 0) {
    steps.push({ latex: '\\text{no solution}', note: 'কোনো গ্রহণযোগ্য মূল নেই · no root satisfies the equation' });
    return { op: 'solve', title: 'ভগ্নাংশ সমীকরণ · rational equation', steps, resultLatex: '\\text{no solution}' };
  }
  const result = rootList(kept, v);
  steps.push({ latex: result, note: 'মূল · roots' });
  return { op: 'solve', title: 'ভগ্নাংশ সমীকরণ · rational equation', steps, resultLatex: result };
}

/** A factor of 1 is not written, so a plain side stays plain in the cross-multiplied line. */
function crossProduct(num: Poly, den: Poly, v: string): string {
  if (isConstant(den) && den[0].equals(Frac.ONE)) return polyToLatex(num, v);
  return `${polyToLatex(num, v)}\\left(${polyToLatex(den, v)}\\right)`;
}

/** A polynomial at a point, in exact fractions. */
function evaluatePoly(p: Poly, at: Frac): Frac {
  return p.reduce((sum, coefficient, power) => sum.add(coefficient.mul(at.pow(power))), Frac.ZERO);
}

/** An exact value, or null when the expression divides by zero or needs a number this engine cannot print. */
function safeValue(expr: Expr, v: string, at: Frac): Frac | null {
  try {
    return evalExact(expr, v, at);
  } catch {
    return null;
  }
}

function fractionLatex(part: { num: Poly; den: Poly }, v: string): string {
  if (isConstant(part.den) && part.den[0].equals(Frac.ONE)) return polyToLatex(part.num, v);
  return `\\frac{${polyToLatex(part.num, v)}}{${polyToLatex(part.den, v)}}`;
}

/** `√(x+3) = x−3` — square both sides, solve, and keep only the roots that fit the unsquared equation. */
export function solveRadicalEquation(src: string): MathOutcome | null {
  const read = sides(src);
  if (!read) return null;
  const { v } = read;
  const leftRoot = isRoot(read.lhs);
  const rightRoot = isRoot(read.rhs);
  if (!leftRoot && !rightRoot) {
    // a root somewhere else in the line is a shape this engine does not own, and saying so is better than the
    // polynomial reader complaining about the letters of "sqrt"
    if (collectSqrt(read.lhs).length + collectSqrt(read.rhs).length > 0) {
      throw new MathError('this radical equation needs the maths service');
    }
    return null;
  }
  if (leftRoot && rightRoot) return null;
  const inner: Expr = (leftRoot ?? rightRoot) as Expr;
  const outer: Expr = leftRoot ? read.rhs : read.lhs;
  if (collectSqrt(outer).length > 0) return null;
  const innerPoly = asRational(inner);
  const outerPoly = asRational(outer);
  if (!innerPoly || !outerPoly) return null;
  if (!isConstant(innerPoly.den) || !isConstant(outerPoly.den)) return null;
  const squared = sub(innerPoly.num, mul(outerPoly.num, outerPoly.num));
  if (deg(squared) > 3) return null;
  const solved = exactRoots(squared, v);
  if (!solved) return null;
  const steps: MathStep[] = [
    { latex: `${sourceLine(read.lhs, v)} = ${sourceLine(read.rhs, v)}`, note: 'প্রদত্ত সমীকরণ · given equation' },
    {
      latex: `${polyToLatex(innerPoly.num, v)} = \\left(${polyToLatex(outerPoly.num, v)}\\right)^{2}`,
      note: 'উভয় পক্ষ বর্গ করা হলো · square both sides',
    },
    { latex: `${polyToLatex(squared, v)} = 0`, note: 'সরল করা হলো · simplified' },
  ];
  const kept: Frac[] = [];
  for (const root of solved.roots) {
    const lhsValue = safeValue(read.lhs, v, root);
    const rhsValue = safeValue(read.rhs, v, root);
    if (lhsValue === null || rhsValue === null) {
      throw new MathError('a root of this radical equation is not a square this engine can print');
    }
    if (!lhsValue.equals(rhsValue)) {
      steps.push({
        latex: `${v} = ${root.toLatex()}: ${sourceLine(read.lhs, v)} = ${lhsValue.toLatex()}, ${sourceLine(read.rhs, v)} = ${rhsValue.toLatex()}`,
        note: 'মূল সমীকরণে বসিয়ে দেখা হলো না · extraneous root, rejected',
      });
      continue;
    }
    kept.push(root);
  }
  if (kept.length === 0) {
    steps.push({ latex: '\\text{no solution}', note: 'কোনো গ্রহণযোগ্য মূল নেই · no root satisfies the equation' });
    return { op: 'solve', title: 'মূলদ সমীকরণ · radical equation', steps, resultLatex: '\\text{no solution}' };
  }
  const result = rootList(kept, v);
  steps.push({ latex: result, note: 'মূল · roots' });
  return { op: 'solve', title: 'মূলদ সমীকরণ · radical equation', steps, resultLatex: result };
}

/** `sqrt u` is stored as `u^(1/2)` — the tree has no `sqrt` node — so a root is a power with that exact exponent. */
const HALF = new Frac(1, 2);

function isRoot(expr: Expr): Expr | null {
  if (expr.k === 'pow' && expr.exp.k === 'num' && expr.exp.v.equals(HALF)) return expr.base;
  if (expr.k === 'fn' && expr.name === 'sqrt') return expr.arg;
  return null;
}

function collectSqrt(expr: Expr): Expr[] {
  const out: Expr[] = [];
  const walk = (node: Expr): void => {
    const radicand = isRoot(node);
    if (radicand) {
      out.push(radicand);
      return;
    }
    if (node.k === 'add') node.terms.forEach(walk);
    if (node.k === 'mul') node.factors.forEach(walk);
    if (node.k === 'pow') {
      walk(node.base);
      walk(node.exp);
    }
    if (node.k === 'fn') walk(node.arg);
  };
  walk(expr);
  return out;
}

/** A side printed as the teacher said it: a polynomial, a root, or (for a log) the tree's own printer. */
function sourceLine(expr: Expr, v: string): string {
  const poly = asRational(expr);
  if (poly && isConstant(poly.den)) return polyToLatex(poly.num, v);
  const radicand = isRoot(expr);
  if (radicand) {
    const part = asRational(radicand);
    if (part && isConstant(part.den)) return `\\sqrt{${polyToLatex(part.num, v)}}`;
  }
  return latex(expr);
}

/** `x⁴ − 5x² + 4 = 0` — substitute `u = x²`, solve in `u`, then take both signs back. */
export function solveBiquadratic(src: string): MathOutcome | null {
  let p: Poly;
  let v: string;
  try {
    const read = parseEquationWithVar(src);
    p = sub(read.lhs, read.rhs);
    v = read.v;
  } catch {
    return null;
  }
  if (deg(p) !== 4) return null;
  // only even powers: otherwise it is a general quartic, which this engine does not own
  if (!p[1].isZero() || !p[3].isZero()) return null;
  const inU = polyFrom([p[0], p[2], p[4]]);
  const solved = exactRoots(inU, 'u');
  if (!solved) throw new MathError('a biquadratic root is not a square this engine can print');
  const steps: MathStep[] = [
    { latex: `${polyToLatex(p, v)} = 0`, note: 'প্রদত্ত সমীকরণ · given equation' },
    { latex: `u = ${v}^{2}`, note: 'ধরি · let' },
    { latex: `${polyToLatex(inU, 'u')} = 0`, note: 'u-এর দ্বিঘাত সমীকরণ · a quadratic in u' },
    { latex: `u = ${solved.roots.map((root) => root.toLatex()).join(' \\;\\text{or}\\; u = ')}`, note: 'u-এর মান · values of u' },
  ];
  const answers: Frac[] = [];
  for (const value of solved.roots) {
    if (value.isNegative()) {
      steps.push({ latex: `${v}^{2} = ${value.toLatex()}`, note: 'বর্গ ঋণাত্মক · a square cannot be negative, so no real root' });
      continue;
    }
    const root = value.exactSqrt();
    if (!root) throw new MathError('a biquadratic root is not a square this engine can print');
    if (root.isZero()) {
      steps.push({ latex: `${v} = 0`, note: `${v}^{2} = 0` });
      answers.push(root);
      continue;
    }
    steps.push({ latex: `${v}^{2} = ${value.toLatex()} \\Rightarrow ${v} = \\pm ${root.toLatex()}`, note: 'বর্গমূল · take the square root' });
    answers.push(root, root.neg());
  }
  const unique = answers
    .filter((answer, index, all) => all.findIndex((other) => other.equals(answer)) === index)
    .sort((a, b) => a.toNumber() - b.toNumber());
  for (const answer of unique) {
    const value = p.reduce((sum, coefficient, power) => sum.add(coefficient.mul(answer.pow(power))), Frac.ZERO);
    if (!value.isZero()) throw new MathError('a biquadratic root failed its own check');
  }
  if (unique.length === 0) {
    steps.push({ latex: '\\text{no real solution}', note: 'কোনো বাস্তব মূল নেই · no real root' });
    return { op: 'solve', title: 'দ্বিচক্র সমীকরণ · biquadratic', steps, resultLatex: '\\text{no real solution}' };
  }
  const result = rootList(unique, v);
  steps.push({ latex: result, note: 'মূল · roots' });
  return { op: 'solve', title: 'দ্বিচক্র সমীকরণ · biquadratic', steps, resultLatex: result };
}

/**
 * A **logarithmic equation** — `log(x) + log(x−3) = 1` — in base 10, answered exactly (ADR-159). The logs are combined
 * into one (`log A + log B = log(AB)`, a coefficient becomes a power), the equation becomes `P = 10^k`, and only an
 * integer `k` is used because `10^(1/2)` is not a number this engine prints. A root is kept only when every log argument
 * is positive at it — that is the domain, and it is what throws away `x = −2` here. `ln` escalates: its solutions need
 * `e` and this engine will not print an approximation in green.
 */
export function solveLogEquation(src: string): MathOutcome | null {
  const read = sides(src);
  if (!read) return null;
  const { v } = read;
  const leftParts = logParts(read.lhs);
  const rightParts = logParts(read.rhs);
  const leftHasLog = leftParts !== null && leftParts.length > 0;
  const rightHasLog = rightParts !== null && rightParts.length > 0;
  if (leftHasLog === rightHasLog) return null;
  const parts = (leftHasLog ? leftParts : rightParts) as LogPart[];
  const other = leftHasLog ? read.rhs : read.lhs;
  if (containsLog(other)) return null;
  const constant = asRational(other);
  if (!constant || !isConstant(constant.den)) return null;
  const k = constant.num[0] ?? null;
  if (!k) return null;
  // log(P) = k needs 10^k to be exact: an integer exponent only
  if (!k.isInteger()) {
    throw new MathError('this logarithmic equation needs the maths service');
  }
  let num: Poly = polyFrom([Frac.ONE]);
  let den: Poly = polyFrom([Frac.ONE]);
  for (const part of parts) {
    const argument = asRational(part.arg);
    if (!argument) return null;
    if (!part.coeff.isInteger() || Math.abs(Number(part.coeff.toNumber())) > 6) {
      throw new MathError('this logarithmic equation needs the maths service');
    }
    const power = Number(part.coeff.toNumber());
    if (power >= 0) {
      num = mul(num, pow(argument.num, power));
      den = mul(den, pow(argument.den, power));
    } else {
      num = mul(num, pow(argument.den, -power));
      den = mul(den, pow(argument.num, -power));
    }
  }
  const ten = new Frac(10).pow(Number(k.toNumber()));
  const polynomial = sub(num, mul(polyFrom([ten]), den));
  if (deg(polynomial) > 3) return null;
  const solved = exactRoots(polynomial, v);
  if (!solved) throw new MathError('a root of this logarithmic equation is not rational');
  const steps: MathStep[] = [
    { latex: `${sourceLine(read.lhs, v)} = ${sourceLine(read.rhs, v)}`, note: 'প্রদত্ত সমীকরণ · given equation' },
    { latex: `\\log\\left(${polyToLatex(num, v)}\\right) = ${k.toLatex()}`, note: 'লগ একত্র করা হলো · the logs are combined' },
    { latex: `${polyToLatex(num, v)} = 10^{${k.toLatex()}}`, note: 'লগের সংজ্ঞা · definition of a base-10 log' },
    { latex: `${polyToLatex(polynomial, v)} = 0`, note: 'সরল করা হলো · simplified' },
  ];
  const kept: Frac[] = [];
  for (const root of solved.roots) {
    const domain = parts.every((part) => {
      const argument = asRational(part.arg);
      if (!argument) return false;
      const value = evaluatePoly(argument.num, root);
      return !value.isNegative() && !value.isZero();
    });
    if (!domain) {
      steps.push({ latex: `${v} = ${root.toLatex()}`, note: 'লগের নিধান ধনাত্মক নয় · a log argument is not positive here' });
      continue;
    }
    // the exact check: the combined argument must be 10^k, and it must equal the product of the original arguments
    const value = evaluatePoly(num, root);
    const divisor = evaluatePoly(den, root);
    if (divisor.isZero() || !value.div(divisor).equals(ten)) {
      steps.push({ latex: `${v} = ${root.toLatex()}`, note: 'মূল সমীকরণে মিলল না · this root does not satisfy the equation' });
      continue;
    }
    kept.push(root);
  }
  if (kept.length === 0) {
    steps.push({ latex: '\\text{no solution}', note: 'কোনো গ্রহণযোগ্য মূল নেই · no root satisfies the equation' });
    return { op: 'solve', title: 'লগারিদমিক সমীকরণ · logarithmic equation', steps, resultLatex: '\\text{no solution}' };
  }
  const result = rootList(kept, v);
  steps.push({ latex: result, note: 'মূল · roots' });
  return { op: 'solve', title: 'লগারিদমিক সমীকরণ · logarithmic equation', steps, resultLatex: result };
}

/** One `coefficient × log(argument)` term of a log side. */
interface LogPart {
  coeff: Frac;
  arg: Expr;
}

function containsLog(expr: Expr): boolean {
  let found = false;
  const walk = (node: Expr): void => {
    if (node.k === 'fn' && (node.name === 'log' || node.name === 'ln')) found = true;
    if (node.k === 'add') node.terms.forEach(walk);
    if (node.k === 'mul') node.factors.forEach(walk);
    if (node.k === 'pow') {
      walk(node.base);
      walk(node.exp);
    }
    if (node.k === 'fn') walk(node.arg);
  };
  walk(expr);
  return found;
}

/** A side as a sum of `c·log(arg)` terms, or null when it is not one (a bare number, a product of logs, `ln`). */
function logParts(expr: Expr): LogPart[] | null {
  if (expr.k === 'add') {
    const out: LogPart[] = [];
    for (const term of expr.terms) {
      const part = logParts(term);
      if (!part) return null;
      out.push(...part);
    }
    return out;
  }
  if (expr.k === 'fn' && expr.name === 'log') return [{ coeff: Frac.ONE, arg: expr.arg }];
  if (expr.k === 'mul') {
    // one log times numbers only: a product of two logs is not linear in logarithms
    const logs = expr.factors.filter((factor) => factor.k === 'fn' && factor.name === 'log');
    if (logs.length !== 1 || expr.factors.length !== logs.length + expr.factors.filter((f) => f.k === 'num').length) {
      return null;
    }
    const coefficient = expr.factors.reduce(
      (product, factor) => (factor.k === 'num' ? product.mul(factor.v) : product),
      Frac.ONE,
    );
    return [{ coeff: coefficient, arg: (logs[0] as Extract<Expr, { k: 'fn' }>).arg }];
  }
  return null;
}
