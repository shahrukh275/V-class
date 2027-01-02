import { advancedMath } from './advanced';
import { derivative, integral } from './calculus';
import { limit } from './limits';
import { seriesFromText } from './series';
import { Frac } from './fraction';
import { normalizeMathInput, variableOf } from './parser';
import {
  applyBothSides,
  evaluateExpression,
  expandExpression,
  factorPolynomial,
  gcdOf,
  lcmOf,
  meanOf,
  medianOf,
  modeOf,
  percentOf,
  simplifyExpression,
  solveEquation,
  type BothSidesOp,
  type MathOutcome,
} from './solver';

export { MathError, normalizeMathInput, parseEquation, parseEquationWithVar, parseExpression, parseExpressionWithVar, variableOf } from './parser';
export type { MathOutcome, MathStep } from './solver';
export { Frac } from './fraction';

export type MathOp =
  | 'solve'
  | 'simplify'
  | 'expand'
  | 'factor'
  | 'evaluate'
  | 'mean'
  | 'median'
  | 'mode'
  | 'gcd'
  | 'lcm'
  | 'percent'
  | 'det'
  | 'inverse'
  | 'rank'
  | 'dot'
  | 'cross'
  | 'magnitude'
  | 'unit'
  | 'angle'
  | 'limit'
  | 'series'
  | 'trig'
  | 'derivative'
  | 'integral'
  | BothSidesOp;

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
      case 'gcd':
        return { ok: true, outcome: gcdOf(parseNumberList(src)) };
      case 'lcm':
        return { ok: true, outcome: lcmOf(parseNumberList(src)) };
      case 'percent':
        return { ok: true, outcome: percentOf(src) };
      case 'derivative':
        return { ok: true, outcome: derivative(src) };
      case 'integral':
        return { ok: true, outcome: integral(src) };
      case 'limit':
        return { ok: true, outcome: limit(src) };
      case 'series':
        return { ok: true, outcome: seriesFromText(src) };
      case 'det':
      case 'inverse':
      case 'rank':
      case 'dot':
      case 'cross':
      case 'magnitude':
      case 'unit':
      case 'angle':
        return { ok: true, outcome: advancedMath(op, src) };
      case 'add':
      case 'subtract':
      case 'multiply':
      case 'divide':
      case 'square': {
        const [operandRaw, equationRaw] = src.split('|', 2);
        const equation = (equationRaw ?? (op === 'square' ? src : '')).trim();
        if (!equation.includes('=')) {
          return { ok: false, error: 'both-sides operations need "operand | equation" (or the last equation on the board)' };
        }
        let operand: Frac | null = null;
        if (op !== 'square') {
          const number = parseNumberList(operandRaw ?? '')[0];
          if (number === undefined || !Number.isFinite(number)) {
            return { ok: false, error: 'the both-sides operand must be a number' };
          }
          operand = new Frac(number);
        }
        return { ok: true, outcome: applyBothSides(equation, op, operand, v) };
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
