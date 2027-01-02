import { Frac } from './fraction';
import { depressCubic, realCubicRoots, rootLatex } from './cubic';
import { add, deg, isZeroPoly, mul, polyFrom, polyToLatex, scale, sub, toIntegerCoeffs, type Poly } from './poly';
import { MathError, parseEquation, parseExpression } from './parser';
import { solveRadixEquation } from './radix';
import { simplifyTrig } from './trig';

export interface MathStep {
  latex: string;
  note: string;
}

export interface MathOutcome {
  op: string;
  title: string;
  steps: MathStep[];
  resultLatex: string;
}

/** Solve a single-variable equation of degree ≤ 2. Every step is derived from the engine result. */
export function solveEquation(src: string, v = 'x'): MathOutcome {
  // a radix equation (`2^x = 8`) is not a polynomial: it is solved by matching the base, before the polynomial path refuses
  const radix = solveRadixEquation(src, v);
  if (radix) return radix;
  const out = solveEquationSteps(src, v);
  const steps = out.steps.filter((step, i, all) => i === 0 || step.latex !== all[i - 1].latex);
  return { ...out, steps };
}

function solveEquationSteps(src: string, v = 'x'): MathOutcome {
  const { lhs, rhs } = parseEquation(src);
  const p = sub(lhs, rhs); // p(v) = 0
  const steps: MathStep[] = [{ latex: `${polyToLatex(lhs, v)} = ${polyToLatex(rhs, v)}`, note: 'given equation' }];
  const d = deg(p);
  if (d === 0) {
    if (p[0].isZero()) {
      steps.push({ latex: '0 = 0', note: `true for every ${v}` });
      return { op: 'solve', title: 'Equation', steps, resultLatex: `${v} \\in \\mathbb{R}` };
    }
    steps.push({ latex: `${p[0].toLatex()} = 0`, note: `no ${v} remains` });
    throw new MathError('this equation has no solution');
  }
  if (d === 1) {
    const a = p[1];
    const b = p[0];
    const root = b.neg().div(a);
    steps.push({
      latex: `${a.toLatex()}${v} ${b.isNegative() ? '-' : '+'} ${(b.isNegative() ? b.neg() : b).toLatex()} = 0`,
      note: 'move everything to one side',
    });
    steps.push({ latex: `${a.toLatex()}${v} = ${b.neg().toLatex()}`, note: 'move the constant to the right' });
    steps.push({ latex: `${v} = \\frac{${b.neg().toLatex()}}{${a.toLatex()}} = ${root.toLatex()}`, note: `divide by the coefficient of ${v}` });
    return { op: 'solve', title: 'Linear equation', steps, resultLatex: `${v} = ${root.toLatex()}` };
  }
  if (d === 2) {
    const a = p[2];
    const b = p[1];
    const c = p[0];
    const disc = b.mul(b).sub(new Frac(4).mul(a).mul(c));
    steps.push({ latex: `${polyToLatex(p, v)} = 0`, note: 'standard form' });
    steps.push({ latex: `\\Delta = b^{2} - 4ac = ${disc.toLatex()}`, note: 'discriminant' });
    if (disc.isNegative()) {
      steps.push({ latex: '\\Delta < 0', note: 'no real roots' });
      return { op: 'solve', title: 'Quadratic equation', steps, resultLatex: '\\text{no real solution}' };
    }
    const sqrtDisc = disc.exactSqrt();
    const twoA = new Frac(2).mul(a);
    if (sqrtDisc) {
      const r1 = b.neg().add(sqrtDisc).div(twoA);
      const r2 = b.neg().sub(sqrtDisc).div(twoA);
      steps.push({ latex: `${v} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}`, note: 'quadratic formula' });
      steps.push({ latex: `${v} = \\frac{${b.neg().toLatex()} \\pm ${sqrtDisc.toLatex()}}{${twoA.toLatex()}}`, note: 'substitute' });
      const result = r1.equals(r2) ? `${v} = ${r1.toLatex()}` : `${v} = ${r1.toLatex()} \\;\\text{or}\\; ${v} = ${r2.toLatex()}`;
      return { op: 'solve', title: 'Quadratic equation', steps: [...steps, { latex: result, note: 'roots' }], resultLatex: result };
    }
    const result = `${v} = \\frac{${b.neg().toLatex()} \\pm \\sqrt{${disc.toLatex()}}}{${twoA.toLatex()}}`;
    return { op: 'solve', title: 'Quadratic equation', steps: [...steps, { latex: result, note: 'exact roots' }], resultLatex: result };
  }
  if (d === 3) {
    const rational = rationalRoots(p);
    if (rational.length === 0) return numericCubic(p, v, steps);
    const root = rational[0];
    const quotient = divideByRoot(p, root);
    const sign = root.isNegative() ? '+' : '-';
    steps.push({
      latex: `\\text{rational root: } ${v} = ${root.toLatex()}`,
      note: 'rational root theorem',
    });
    steps.push({
      latex: `${polyToLatex(p, v)} = \\left(${v} ${sign} ${(root.isNegative() ? root.neg() : root).toLatex()}\\right)\\left(${polyToLatex(quotient, v)}\\right)`,
      note: 'divide by the known factor',
    });
    const a = quotient[2];
    const b = quotient[1];
    const c = quotient[0];
    const disc = b.mul(b).sub(new Frac(4).mul(a).mul(c));
    steps.push({ latex: `\\Delta = ${disc.toLatex()}`, note: 'discriminant of the quadratic factor' });
    const roots: string[] = [root.toLatex()];
    if (disc.isNegative()) {
      steps.push({ latex: '\\Delta < 0', note: 'the quadratic factor has no other real root' });
    } else {
      const sqrtDisc = disc.exactSqrt();
      const twoA = new Frac(2).mul(a);
      if (sqrtDisc) {
        const r1 = b.neg().add(sqrtDisc).div(twoA);
        const r2 = b.neg().sub(sqrtDisc).div(twoA);
        roots.push(r1.toLatex());
        if (!r1.equals(r2)) roots.push(r2.toLatex());
        steps.push({ latex: `${v} = \\frac{${b.neg().toLatex()} \\pm ${sqrtDisc.toLatex()}}{${twoA.toLatex()}}`, note: 'quadratic formula on the factor' });
      } else {
        roots.push(`\\frac{${b.neg().toLatex()} \\pm \\sqrt{${disc.toLatex()}}}{${twoA.toLatex()}}`);
        steps.push({ latex: `${v} = \\frac{${b.neg().toLatex()} \\pm \\sqrt{${disc.toLatex()}}}{${twoA.toLatex()}}`, note: 'exact surd roots' });
      }
    }
    const unique = [...new Set(roots)];
    const result = unique.map((value) => `${v} = ${value}`).join(' \\;\\text{or}\\; ');
    return { op: 'solve', title: 'Cubic equation', steps: [...steps, { latex: result, note: 'roots' }], resultLatex: result };
  }
  throw new MathError('equations above degree 3 are outside the current engine scope');
}

/** Synthetic division by (v - root); the caller already knows the remainder is zero. */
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

export function factorPolynomial(src: string, v = 'x'): MathOutcome {
  const p = parseExpression(src);
  const steps: MathStep[] = [{ latex: polyToLatex(p, v), note: 'given expression' }];
  if (deg(p) === 0) return { op: 'factor', title: 'Factorisation', steps, resultLatex: p[0].toLatex() };
  if (deg(p) === 1) {
    const a = p[1];
    const root = p[0].neg().div(a);
    const sign = root.isNegative() ? '+' : '-';
    const result = `${a.equals(Frac.ONE) ? '' : a.toLatex()}\\left(${v} ${sign} ${root.isNegative() ? root.neg().toLatex() : root.toLatex()}\\right)`;
    steps.push({ latex: result, note: 'linear factor form' });
    return { op: 'factor', title: 'Factorisation', steps, resultLatex: result };
  }
  const roots = rationalRoots(p);
  if (roots.length === 0) {
    steps.push({ latex: '\\text{no rational roots}', note: 'irreducible over the rationals in this build' });
    return { op: 'factor', title: 'Factorisation', steps, resultLatex: polyToLatex(p, v) };
  }
  if (deg(p) === 2 && roots.length === 2) {
    const [r1, r2] = roots;
    const a = p[2];
    let factorOrder: [Frac, Frac] = [r1, r2];
    if (a.equals(Frac.ONE) && r1.isInteger() && r2.isInteger() && r1.n !== 0n && r2.n !== 0n) {
      const coefTerm = (coef: bigint): string => {
        if (coef === 0n) return '';
        const abs = coef < 0n ? -coef : coef;
        return ` ${coef < 0n ? '-' : '+'} ${abs === 1n ? '' : abs.toString()}${v}`;
      };
      const constTerm = (coef: bigint): string => {
        if (coef === 0n) return '';
        const abs = coef < 0n ? -coef : coef;
        return ` ${coef < 0n ? '-' : '+'} ${abs.toString()}`;
      };
      const inner = (f: Frac): string =>
        `${f.isNegative() ? '-' : '+'} ${f.isNegative() ? f.neg().toLatex() : f.toLatex()}`;
      const abs = (f: Frac): bigint => (f.n < 0n ? -f.n : f.n);
      const s1 = r1.neg();
      const s2 = r2.neg();
      // the larger coefficient is split first, as the textbook writes it
      const [t1, t2] = abs(s1) >= abs(s2) ? [s1, s2] : [s2, s1];
      const split = `${v}^{2}${coefTerm(t1.n)}${coefTerm(t2.n)}${constTerm(p[0].n)}`;
      const grouped = `${v}\\left(${v} ${inner(t1)}\\right) ${t2.isNegative() ? '-' : '+'} ${
        t2.isNegative() ? t2.neg().toLatex() : t2.toLatex()
      }\\left(${v} ${inner(t1)}\\right)`;
      steps.push({ latex: 'b = r_1 + r_2,\\; c = r_1 r_2', note: 'middle term rule' });
      steps.push({ latex: split, note: 'middle term split' });
      steps.push({ latex: grouped, note: 'grouped' });
      factorOrder = [t1.neg(), t2.neg()];
    }
    const [q1, q2] = factorOrder;
    const f1 = `${q1.isNegative() ? '+' : '-'} ${q1.isNegative() ? q1.neg().toLatex() : q1.toLatex()}`;
    const f2 = `${q2.isNegative() ? '+' : '-'} ${q2.isNegative() ? q2.neg().toLatex() : q2.toLatex()}`;
    const lead = a.equals(Frac.ONE) ? '' : a.toLatex();
    const result = `${lead}\\left(${v} ${f1}\\right)\\left(${v} ${f2}\\right)`;
    steps.push({ latex: result, note: 'factored form' });
    steps.push({ latex: `${v} = ${r1.toLatex()},\\; ${v} = ${r2.toLatex()}`, note: 'roots' });
    return { op: 'factor', title: 'Factorisation', steps, resultLatex: result };
  }
  steps.push({ latex: roots.map((r) => `${v} = ${r.toLatex()}`).join(',\\; '), note: 'rational roots found; only degree ≤ 2 is rendered as linear factors in this build' });
  return { op: 'factor', title: 'Factorisation', steps, resultLatex: polyToLatex(p, v) };
}

export function simplifyExpression(src: string, v = 'x'): MathOutcome {
  let p;
  try {
    p = parseExpression(src);
  } catch (error) {
    // a line with a sine is not a polynomial: the school identities get one chance before the maths service (ADR-142).
    // When they do not apply, the original complaint is the one that reaches the teacher, because the line is not a
    // polynomial in the first place.
    try {
      return simplifyTrig(src);
    } catch {
      throw error;
    }
  }
  return {
    op: 'simplify',
    title: 'Simplification',
    steps: [
      { latex: src.trim(), note: 'given expression' },
      { latex: polyToLatex(p, v), note: 'collected like terms' },
    ],
    resultLatex: polyToLatex(p, v),
  };
}

export function expandExpression(src: string, v = 'x'): MathOutcome {
  const p = parseExpression(src);
  return {
    op: 'expand',
    title: 'Expansion',
    steps: [
      { latex: src.trim(), note: 'given expression' },
      { latex: polyToLatex(p, v), note: 'expanded and collected' },
    ],
    resultLatex: polyToLatex(p, v),
  };
}

export function evaluateExpression(src: string, xValue?: Frac, v = 'x'): MathOutcome {
  const p = parseExpression(src);
  if (deg(p) > 0) {
    if (!xValue) throw new MathError(`the expression contains ${v}; give a value for ${v}`);
    let acc = Frac.ZERO;
    for (let i = p.length - 1; i >= 0; i--) acc = acc.mul(xValue).add(p[i]);
    return {
      op: 'evaluate',
      title: 'Evaluation',
      steps: [
        { latex: `${polyToLatex(p, v)}\\;\\text{at}\\; ${v} = ${xValue.toLatex()}`, note: 'substitute' },
        { latex: acc.toLatex(), note: 'result' },
      ],
      resultLatex: acc.toLatex(),
    };
  }
  const value = p[0];
  const decimal = value.isInteger() ? '' : ` \\approx ${value.toNumber().toFixed(4)}`;
  return {
    op: 'evaluate',
    title: 'Evaluation',
    steps: [{ latex: value.toLatex() + decimal, note: 'exact value' }],
    resultLatex: value.toLatex() + decimal,
  };
}

export function meanOf(values: number[]): MathOutcome {
  if (values.length === 0) throw new MathError('no numbers given');
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / values.length;
  return {
    op: 'mean',
    title: 'Mean',
    steps: [
      { latex: `\\frac{${values.join(' + ')}}{${values.length}}`, note: 'sum over count' },
      { latex: formatNumber(mean), note: 'mean' },
    ],
    resultLatex: formatNumber(mean),
  };
}

export function medianOf(values: number[]): MathOutcome {
  if (values.length === 0) throw new MathError('no numbers given');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return {
    op: 'median',
    title: 'Median',
    steps: [
      { latex: sorted.join(',\\; '), note: 'sorted' },
      { latex: formatNumber(med), note: 'median' },
    ],
    resultLatex: formatNumber(med),
  };
}

export function modeOf(values: number[]): MathOutcome {
  if (values.length === 0) throw new MathError('no numbers given');
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = -Infinity;
  for (const [, c] of counts) best = Math.max(best, c);
  const modes = [...counts.entries()].filter(([, c]) => c === best).map(([v]) => v);
  const result = best === 1 ? '\\text{no mode (all values distinct)}' : modes.map(formatNumber).join(',\\; ');
  return {
    op: 'mode',
    title: 'Mode',
    steps: [
      { latex: [...counts.entries()].map(([v, c]) => `${formatNumber(v)}\\!:\\!${c}`).join(',\\; '), note: 'frequencies' },
      { latex: result, note: 'most frequent' },
    ],
    resultLatex: result,
  };
}

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(6)));
}

function integerValues(values: number[], op: string): number[] {
  if (values.length === 0) throw new MathError('no numbers given');
  if (values.some((value) => !Number.isInteger(value))) throw new MathError(`${op} needs whole numbers`);
  return values.map((value) => Math.abs(value));
}

function gcdPair(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

export function gcdOf(values: number[]): MathOutcome {
  const whole = integerValues(values, 'GCD');
  const result = whole.reduce((acc, value) => gcdPair(acc, value), 0);
  return {
    op: 'gcd',
    title: 'GCD',
    steps: [
      { latex: whole.join(',\; '), note: 'whole numbers' },
      { latex: String(result), note: 'greatest common divisor' },
    ],
    resultLatex: String(result),
  };
}

export function lcmOf(values: number[]): MathOutcome {
  const whole = integerValues(values, 'LCM');
  const result = whole.reduce((acc, value) => (acc === 0 || value === 0 ? 0 : (acc / gcdPair(acc, value)) * value), 1);
  return {
    op: 'lcm',
    title: 'LCM',
    steps: [
      { latex: whole.join(',\; '), note: 'whole numbers' },
      { latex: String(result), note: 'least common multiple' },
    ],
    resultLatex: String(result),
  };
}

/**
 * Accepts "25% of 80", "80 এর 25%", "25 percent of 80" and the romanised "80 er 25%" that a teacher types on an
 * English keyboard; the base is the larger number in the phrase.
 */
export function percentOf(src: string): MathOutcome {
  const normal = src.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/,/g, ' ');
  const of = normal.match(/(-?\d+(?:\.\d+)?)\s*(?:%|percent|শতাংশ|শতকরা)\s*(?:of|এর|er)?\s*(-?\d+(?:\.\d+)?)/i);
  const after = normal.match(/(-?\d+(?:\.\d+)?)\s*(?:এর|of|er)\s*(-?\d+(?:\.\d+)?)\s*(?:%|percent|শতাংশ|শতকরা)/i);
  const percent = of ? Number(of[1]) : after ? Number(after[2]) : NaN;
  const base = of ? Number(of[2]) : after ? Number(after[1]) : NaN;
  if (!Number.isFinite(percent) || !Number.isFinite(base)) throw new MathError('write a percentage like "25% of 80"');
  const result = (percent / 100) * base;
  return {
    op: 'percent',
    title: 'Percentage',
    steps: [
      { latex: `${formatNumber(percent)}\% \times ${formatNumber(base)}`, note: 'percent of the base' },
      { latex: formatNumber(result), note: 'result' },
    ],
    resultLatex: formatNumber(result),
  };
}

export type BothSidesOp = 'add' | 'subtract' | 'multiply' | 'divide' | 'square';

const BOTH_SIDES_TITLE: Record<BothSidesOp, string> = {
  add: 'Add to both sides',
  subtract: 'Subtract from both sides',
  multiply: 'Multiply both sides',
  divide: 'Divide both sides',
  square: 'Square both sides',
};

/** Apply one allowed operation to both sides; the visible steps are derived, never guessed. */
export function applyBothSides(
  src: string,
  op: BothSidesOp,
  value: Frac | null = null,
  v = 'x',
): MathOutcome {
  const { lhs, rhs } = parseEquation(src);
  if (op !== 'square' && !value) throw new MathError('this operation needs a value');
  let newLhs: Poly;
  let newRhs: Poly;
  let operation: string;
  switch (op) {
    case 'add':
      newLhs = add(lhs, [value!]);
      newRhs = add(rhs, [value!]);
      operation = `+ ${value!.toLatex}`;
      break;
    case 'subtract':
      newLhs = sub(lhs, [value!]);
      newRhs = sub(rhs, [value!]);
      operation = `- ${value!.toLatex}`;
      break;
    case 'multiply':
      newLhs = scale(lhs, value!);
      newRhs = scale(rhs, value!);
      operation = `\\times ${value!.toLatex}`;
      break;
    case 'divide':
      if (value!.isZero()) throw new MathError('cannot divide both sides by zero');
      newLhs = scale(lhs, Frac.ONE.div(value!));
      newRhs = scale(rhs, Frac.ONE.div(value!));
      operation = `\\div ${value!.toLatex}`;
      break;
    case 'square':
      newLhs = mul(lhs, lhs);
      newRhs = mul(rhs, rhs);
      operation = '(\\cdot)^{2}';
      break;
    default:
      throw new MathError(`unsupported both-sides operation: ${String(op)}`);
  }
  const resultLatex = `${polyToLatex(newLhs, v)} = ${polyToLatex(newRhs, v)}`;
  return {
    op,
    title: BOTH_SIDES_TITLE[op],
    steps: [
      { latex: `${polyToLatex(lhs, v)} = ${polyToLatex(rhs, v)}`, note: 'given equation' },
      { latex: `${operation}\\ \\text{on both sides}`, note: 'allowed operation' },
      { latex: resultLatex, note: 'result' },
    ],
    resultLatex,
  };
}

export function multiplyBothSides(src: string, factor: Frac, v = 'x'): MathOutcome {
  return applyBothSides(src, 'multiply', factor, v);
}

/**
 * A cubic with no rational root, answered numerically: depress it, read its discriminant, and use Cardano's
 * formula or the trigonometric form. Every root is substituted back inside `realCubicRoots`, so a root that does
 * not survive the check is refused instead of printed. The line says the answer is rounded — exact surds are a
 * SymPy job, and this is the offline engine.
 */
function numericCubic(p: Frac[], v: string, steps: { latex: string; note: string }[]): MathOutcome {
  const [d, c, b, a] = p;
  const solved = realCubicRoots(p);
  if (!solved) {
    throw new MathError('this cubic has no real root the offline engine can confirm — start the SymPy service');
  }
  const { shift, p: depressed, q } = depressCubic(d, c, b, a);
  steps.push({ latex: `${polyToLatex(p, v)} = 0`, note: 'standard form' });
  steps.push({
    latex: `${v} = t ${shift.isNegative() ? '+' : '-'} ${(shift.isNegative() ? shift.neg() : shift).toLatex()}`,
    note: 'depress the cubic: remove the square term',
  });
  steps.push({
    latex: `t^{3} ${depressed.isNegative() ? '+' : '-'} ${(depressed.isNegative() ? depressed.neg() : depressed).toLatex()} t ${q.isNegative() ? '-' : '+'} ${(q.isNegative() ? q.neg() : q).toLatex()} = 0`,
    note: 'the depressed cubic',
  });
  steps.push({
    latex: `\Delta = \left(\frac{q}{2}\right)^{2} + \left(\frac{p}{3}\right)^{3} = ${solved.discriminant.toLatex()}`,
    note: 'discriminant of the depressed cubic',
  });
  if (solved.kind === 'three') {
    steps.push({ latex: '\Delta < 0', note: 'three real roots — the trigonometric form' });
    steps.push({
      latex: `t_{k} = 2\sqrt{-\frac{p}{3}}\cos\left(\frac{1}{3}\arccos\left(\frac{3q}{2p}\sqrt{-\frac{3}{p}}\right) - \frac{2\pi k}{3}\right)`,
      note: 'trigonometric solution',
    });
  } else {
    steps.push({ latex: '\Delta \geq 0', note: solved.kind === 'double' ? 'a repeated root — Cardano with equal cube roots' : 'one real root — Cardano' });
    steps.push({ latex: 't = \sqrt[3]{-\frac{q}{2} + \sqrt{\Delta}} + \sqrt[3]{-\frac{q}{2} - \sqrt{\Delta}}', note: 'Cardano formula' });
  }
  const printed = solved.roots.map((root) => rootLatex(root));
  const result = printed.map((value) => `${v} = ${value}`).join(' \;\text{or}\; ');
  steps.push({ latex: result, note: 'roots (rounded)' });
  steps.push({ latex: '\text{no rational root, so the answer is decimal} ', note: 'the exact surds need the SymPy service' });
  return { op: 'solve', title: 'Cubic equation', steps, resultLatex: result };
}
