import { Frac } from './fraction';
import { normalizeMathInput, variableOf } from './parser';
import {
  evaluateExpression,
  expandExpression,
  factorPolynomial,
  meanOf,
  medianOf,
  modeOf,
  multiplyBothSides,
  simplifyExpression,
  solveEquation,
  type MathOutcome,
} from './solver';

export { MathError, normalizeMathInput, parseEquation, parseEquationWithVar, parseExpression, parseExpressionWithVar, variableOf } from './parser';
export type { MathOutcome, MathStep } from './solver';
export { Frac } from './fraction';

export type MathOp = 'solve' | 'simplify' | 'expand' | 'factor' | 'evaluate' | 'mean' | 'median' | 'mode' | 'multiply';

export type MathResult = { ok: true; outcome: MathOutcome } | { ok: false; error: string };

/** Bengali digits and common separators are normalised before parsing. */
export function parseNumberList(src: string): number[] {
  const normalised = normalizeMathInput(src).replace(/[^0-9.,\-/ ]/g, ' ');
  return normalised
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((tok) => {
      if (tok.includes('/')) {
        const [a, b] = tok.split('/');
        const den = Number(b);
        if (!den) throw new Error(`invalid fraction: ${tok}`);
        return Number(a) / den;
      }
      return Number(tok);
    })
    .filter((n) => Number.isFinite(n));
}

export function runMath(op: MathOp, input: string, xValue?: number): MathResult {
  const src = (input ?? '').trim();
  if (!src) return { ok: false, error: 'no expression given' };
  const v = variableOf(src);
  try {
    switch (op) {
      case 'solve':
        return { ok: true, outcome: solveEquation(src, v) };
      case 'simplify':
        return { ok: true, outcome: simplifyExpression(src, v) };
      case 'expand':
        return { ok: true, outcome: expandExpression(src, v) };
      case 'factor':
        return { ok: true, outcome: factorPolynomial(src, v) };
      case 'evaluate':
        return { ok: true, outcome: evaluateExpression(src, xValue === undefined ? undefined : new Frac(xValue), v) };
      case 'mean':
        return { ok: true, outcome: meanOf(parseNumberList(src)) };
      case 'median':
        return { ok: true, outcome: medianOf(parseNumberList(src)) };
      case 'mode':
        return { ok: true, outcome: modeOf(parseNumberList(src)) };
      case 'multiply': {
        const factor = new Frac(parseNumberList(src)[0] ?? 1);
        const equation = src.replace(/^\s*[-+]?\d+(\.\d+)?\s*/, '');
        return { ok: true, outcome: multiplyBothSides(equation.includes('=') ? equation : src, factor, v) };
      }
      default:
        return { ok: false, error: `unsupported operation: ${op}` };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Detects an equation or expression hidden inside dictated speech. */
export function looksMathematical(text: string): boolean {
  const t = normalizeMathInput(text);
  return /[0-9a-zA-Z]/.test(t) && /[=+\-*/^]/.test(t);
}
