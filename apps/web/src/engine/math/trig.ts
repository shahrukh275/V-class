/**
 * The school set of trigonometric identities, so `sin²x + cos²x` is proved on the board without Python (ADR-142).
 * The polynomial simplifier cannot read a sine at all, and the SymPy sidecar is optional, which left the first
 * identity of every Class 9 trigonometry lesson unanswerable on a LAN class.
 *
 * Only three identities are applied, because each one is exact and each one is what a school writes:
 *
 *   k·sin²u + k·cos²u = k          `sin²x + cos²x = 1`, `2sin²x + 2cos²x = 2`
 *   sin u / cos u     = tan u      `sinx/cosx = tanx`
 *   tan u · cos u     = sin u      `tanx·cosx = sinx`
 *
 * Anything else throws, so `simplify` still escalates to the sidecar rather than printing a half-simplified line.
 */
import { Frac } from './fraction';
import { add, call, latex, mul, num, parse, power, type Expr } from './symbolic';
import type { MathOutcome } from './solver';

const key = (expr: Expr) => latex(expr);

/** `k·(sin u)^2` read from one term: the coefficient and the argument's key. */
function scaledSquare(term: Expr, name: 'sin' | 'cos'): { k: Frac; arg: Expr } | null {
  const asSquare = (inner: Expr): Expr | null => {
    if (inner.k !== 'pow' || inner.exp.k !== 'num' || !inner.exp.v.equals(new Frac(2))) return null;
    if (inner.base.k !== 'fn' || inner.base.name !== name) return null;
    return inner.base.arg;
  };
  const direct = asSquare(term);
  if (direct) return { k: Frac.ONE, arg: direct };
  if (term.k !== 'mul') return null;
  let coefficient: Frac | null = null;
  let argument: Expr | null = null;
  for (const factor of term.factors) {
    if (factor.k === 'num') {
      coefficient = coefficient ? coefficient.mul(factor.v) : factor.v;
      continue;
    }
    const found = asSquare(factor);
    if (!found || argument) return null;
    argument = found;
  }
  if (!argument || !coefficient) return null;
  return { k: coefficient, arg: argument };
}

/** The three identities, applied bottom-up. */
function rewrite(expr: Expr): Expr {
  if (expr.k === 'add') {
    const terms = expr.terms.map(rewrite);
    let rest = terms;
    let changed = true;
    while (changed) {
      changed = false;
      // 1 − cos²u = sin²u, and 1 − sin²u = cos²u: exact only when the constant is exactly the coefficient, because
      // 5 − cos²u = 4 + sin²u is a longer line and not a simplification
      const constant = rest.find((term): term is Extract<Expr, { k: 'num' }> => term.k === 'num');
      if (constant && !constant.v.isZero()) {
        for (const name of ['sin', 'cos'] as const) {
          const other = name === 'sin' ? 'cos' : 'sin';
          const hit = rest.find((term) => {
            const square = scaledSquare(term, name);
            return square !== null && square.k.neg().equals(constant.v);
          });
          if (!hit) continue;
          const square = scaledSquare(hit, name)!;
          const kept = rest.filter((term) => term !== constant && term !== hit);
          // c − k·cos²u with c = k is exactly k·sin²u: the signs flip, the constant leaves
          rest = [...kept, mul(num(square.k.neg()), power(call(other, square.arg), num(2)))];
          changed = true;
          break;
        }
        if (changed) continue;
      }
      for (const name of ['sin', 'cos'] as const) {
        const other = name === 'sin' ? 'cos' : 'sin';
        const byArg = new Map<string, { mine: Frac; theirs: Frac }>();
        for (const term of rest) {
          const mine = scaledSquare(term, name);
          if (!mine) continue;
          byArg.set(key(mine.arg), { mine: mine.k, theirs: Frac.ZERO });
        }
        if (byArg.size === 0) continue;
        for (const term of rest) {
          const theirs = scaledSquare(term, other);
          if (!theirs) continue;
          const seen = byArg.get(key(theirs.arg));
          if (seen) seen.theirs = seen.theirs.add(theirs.k);
        }
        for (const [arg, pair] of byArg) {
          // only the same coefficient on both squares collapses; sin² − cos² has no shorter form
          if (pair.mine.isZero() || !pair.mine.equals(pair.theirs)) continue;
          const shared = pair.mine;
          const kept: Expr[] = [];
          let dropped = 0;
          for (const term of rest) {
            const mine = scaledSquare(term, name);
            if (mine && key(mine.arg) === arg) {
              dropped += 1;
              continue;
            }
            const theirs = scaledSquare(term, other);
            if (theirs && key(theirs.arg) === arg) {
              dropped += 1;
              continue;
            }
            kept.push(term);
          }
          if (dropped !== 2) continue;
          rest = [...kept, shared.equals(Frac.ONE) ? num(1) : num(shared)];
          changed = true;
          break;
        }
        if (changed) break;
      }
    }
    return add(...rest.map(rewrite));
  }
  if (expr.k === 'mul') {
    const factors = expr.factors.map(rewrite);
    // sin u / cos u = tan u, and tan u · cos u = sin u
    const out: Expr[] = [];
    let sinArg: string | null = null;
    let tanArg: string | null = null;
    let inverseCosArg: string | null = null;
    let cosArg: string | null = null;
    for (const factor of factors) {
      if (factor.k === 'fn' && factor.name === 'sin') {
        sinArg = key(factor.arg);
        out.push(factor);
        continue;
      }
      if (factor.k === 'fn' && factor.name === 'tan') {
        tanArg = key(factor.arg);
        out.push(factor);
        continue;
      }
      if (factor.k === 'fn' && factor.name === 'cos') {
        cosArg = key(factor.arg);
        out.push(factor);
        continue;
      }
      if (
        factor.k === 'pow' &&
        factor.base.k === 'fn' &&
        factor.base.name === 'cos' &&
        factor.exp.k === 'num' &&
        factor.exp.v.equals(new Frac(-1))
      ) {
        inverseCosArg = key(factor.base.arg);
        out.push(factor);
        continue;
      }
      out.push(factor);
    }
    if (sinArg && inverseCosArg && sinArg === inverseCosArg) {
      // sin u / cos u = tan u: both members leave the product, the tangent takes their place
      const kept = out.filter((factor) => !isSin(factor, sinArg) && !isInverseCos(factor, sinArg));
      return mul(...kept, call('tan', argOf(factors, 'sin')));
    }
    if (tanArg && cosArg && tanArg === cosArg) {
      // tan u · cos u = sin u, for the same reason
      const kept = out.filter((factor) => !isTan(factor, tanArg) && !isPlainCos(factor, tanArg));
      return mul(...kept, call('sin', argOf(factors, 'tan')));
    }
    return mul(...factors);
  }
  if (expr.k === 'pow') return power(rewrite(expr.base), rewrite(expr.exp));
  if (expr.k === 'fn') return call(expr.name, rewrite(expr.arg));
  return expr;
}

function argOf(factors: Expr[], name: 'sin' | 'tan'): Expr {
  for (const factor of factors) {
    if (factor.k === 'fn' && factor.name === name) return factor.arg;
  }
  throw new Error(`no ${name} to rewrite`);
}

function isInverseCos(factor: Expr, arg: string): boolean {
  return (
    factor.k === 'pow' &&
    factor.base.k === 'fn' &&
    factor.base.name === 'cos' &&
    key(factor.base.arg) === arg &&
    factor.exp.k === 'num' &&
    factor.exp.v.equals(new Frac(-1))
  );
}

function isSin(factor: Expr, arg: string): boolean {
  return factor.k === 'fn' && factor.name === 'sin' && key(factor.arg) === arg;
}

function isTan(factor: Expr, arg: string): boolean {
  return factor.k === 'fn' && factor.name === 'tan' && key(factor.arg) === arg;
}

function isPlainCos(factor: Expr, arg: string): boolean {
  return factor.k === 'fn' && factor.name === 'cos' && key(factor.arg) === arg;
}

/** The rewritten tree. Whether it is *shorter* is decided by `simplifyTrig`, which compares the two lines. */
export function trigRewrite(expr: Expr): Expr {
  return rewrite(expr);
}

/**
 * `simplify` on an expression that holds a sine: the polynomial path refused it, so the school identities are tried
 * before the maths service is asked (ADR-142). A tree the identities do not shorten **throws**, which is how the
 * caller learns to escalate instead of printing the same line back.
 */
const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';

function foldDigits(src: string): string {
  return src.replace(/[০-৯]/gu, (digit) => String(BENGALI_DIGITS.indexOf(digit)));
}

export function simplifyTrig(src: string): MathOutcome {
  const { expr } = parse(foldDigits(src));
  const rewritten = trigRewrite(expr);
  const before = latex(expr);
  const after = latex(rewritten);
  if (after === before) {
    throw new Error('কোনো ত্রিকোণমিতিক সূত্র লাগেনি · no trigonometric identity shortened this line');
  }
  return {
    op: 'simplify',
    title: 'ত্রিকোণমিতিক সরলীকরণ · trigonometric simplification',
    steps: [
      { latex: before, note: 'given expression' },
      {
        latex: after,
        note: 'সূত্র প্রয়োগ · identity applied (sin²+cos² = 1, sin/cos = tan, tan·cos = sin)',
      },
    ],
    resultLatex: after,
  };
}
