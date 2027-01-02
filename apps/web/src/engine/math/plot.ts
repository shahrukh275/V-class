/**
 * Function plots for the board, computed by the exact engine.
 *
 * A plot is sampled here, not in the renderer: the board stores plain numbers, so a restored
 * lesson draws the same curve it drew in class and the renderer never evaluates mathematics.
 * Only polynomials are accepted — that is what `parseExpression` understands, and refusing the
 * rest is better than drawing an approximation of something the engine cannot check.
 */
import { Frac } from './fraction';
import { parseExpression, variableOf } from './parser';
import { deg, polyToLatex, type Poly } from './poly';

export interface PlotSpec {
  /** normalised notation the engine read, e.g. "x^2-4" */
  expression: string;
  /** LaTeX of the same function, for the equation layer */
  latex: string;
  /** what the board writes above the axes, e.g. "y = x² − 4" */
  pretty: string;
  variable: string;
  /** visible window in maths coordinates */
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  /** sampled curve, left to right, in maths coordinates */
  points: Array<[number, number]>;
  /**
   * Set when the line drawn is a boundary rather than a function (ADR-144): the renderer fills the half-plane the
   * inequality keeps, and a strict `<`/`>` boundary is dashed, exactly as a textbook prints it.
   */
  inequality?: InequalityOp;
}

export type InequalityOp = '<' | '<=' | '>' | '>=';

/** `y < x² + 1` read from the teacher's line: which side to keep, and a strict or a closed boundary. */
export function readInequality(src: string): { op: InequalityOp; body: string } | null {
  const text = (src ?? '').trim();
  const match = /^y\s*(<=|>=|≤|≥|<|>|=<|=>)\s*(.+)$/iu.exec(text);
  if (!match) return null;
  const raw = match[1].replace('=<', '<=').replace('=>', '>=').replace('≤', '<=').replace('≥', '>=');
  const body = match[2].trim();
  if (!body) return null;
  return { op: raw as InequalityOp, body };
}

export type PlotResult = { ok: true; plot: PlotSpec } | { ok: false; error: string };

const SPAN = 6;
/** 240 steps of 1/20 across [-6, 6]: every sample is an exact rational, so sampling stays exact. */
const DENOM = 20;
export const PLOT_SAMPLES = 2 * SPAN * DENOM + 1;
const MAX_ABS_VALUE = 1e6;
const MAX_DEGREE = 6;

const SUPERSCRIPTS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

function superscript(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUPERSCRIPTS[Number(d)] ?? d)
    .join('');
}

/** "x² − 4", "3x + 1", "x²/2 − x" — the caption a teacher would write. */
export function prettyPoly(p: Poly, v = 'x'): string {
  const parts: string[] = [];
  for (let d = deg(p); d >= 0; d--) {
    const c = p[d];
    if (c.isZero()) continue;
    const negative = c.isNegative();
    const abs = negative ? c.neg() : c;
    const coeff = abs.equals(Frac.ONE) ? '' : abs.d === 1n ? abs.toString() : `(${abs.toString()})`;
    let body: string;
    if (d === 0) body = abs.toString();
    else if (d === 1) body = `${coeff}${v}`;
    else body = `${coeff}${v}${superscript(d)}`;
    if (parts.length === 0) parts.push(negative ? `−${body}` : body);
    else parts.push(negative ? `− ${body}` : `+ ${body}`);
  }
  return parts.length ? parts.join(' ') : '0';
}

/** Exact value of a polynomial at a rational point. */
export function valueAt(p: Poly, x: Frac): Frac {
  let acc = Frac.ZERO;
  for (let i = p.length - 1; i >= 0; i--) acc = acc.mul(x).add(p[i]);
  return acc;
}

/** Tick positions with a 1/2/5 × 10^k step. */
export function ticks(min: number, max: number, target = 6): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || target < 2) return [];
  const raw = (max - min) / target;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const normalised = raw / magnitude;
  // 1.5 / 3 / 7 keeps a "6-tick" window from collapsing to three ticks
  const step = (normalised <= 1.5 ? 1 : normalised <= 3 ? 2 : normalised <= 7 ? 5 : 10) * magnitude;
  const first = Math.ceil(min / step - 1e-9);
  const last = Math.floor(max / step + 1e-9);
  const out: number[] = [];
  for (let k = first; k <= last; k++) {
    // six decimals hide binary noise (0.30000000000000004) without moving a real tick
    out.push(Number((k * step).toFixed(6)));
  }
  return out;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Axis labels follow the language the teacher is writing in. */
export function formatTick(value: number, lang: 'bn' | 'en' | 'mixed' = 'en'): string {
  const text = String(value).replace('-', '−');
  if (lang === 'en') return text;
  return text.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

/** Frames a quadratic around its vertex, so "x² − 4" looks like the textbook picture. */
function quadraticWindow(p: Poly): { yMin: number; yMax: number } {
  const a = p[2]?.toNumber() ?? 0;
  const b = p[1]?.toNumber() ?? 0;
  const c = p[0]?.toNumber() ?? 0;
  if (!Number.isFinite(a) || a === 0) return { yMin: -5, yMax: 5 };
  const vertexX = -b / (2 * a);
  const vertexY = a * vertexX * vertexX + b * vertexX + c;
  const half = Math.min(MAX_ABS_VALUE, Math.max(5, Math.abs(vertexY) * 1.6));
  return { yMin: -half, yMax: half };
}

export function plotFunction(src: string): PlotResult {
  const source = (src ?? '').trim();
  if (!source) return { ok: false, error: 'no expression to plot' };
  // a line that starts `y <` (or `y >`) is a half-plane, not a function (ADR-144)
  const inequality = readInequality(source);
  if (inequality) {
    const region = plotFunction(inequality.body);
    if (!region.ok) return region;
    return {
      ok: true,
      plot: {
        ...region.plot,
        expression: source,
        latex: region.plot.latex,
        // the board prints ≤ / ≥, the way a textbook writes them; the stored op stays ASCII for the renderer
        pretty: `y ${inequality.op.replace('<=', '≤').replace('>=', '≥')} ${prettyPoly(
          parseExpression(inequality.body),
          region.plot.variable,
        )}`,
        inequality: inequality.op,
      },
    };
  }
  // a class writes the curve as "y = x^2 - 4"; only the y (or f(x)) form is a function, so any other equation still
  // refuses rather than drawing one side of it (ADR-155)
  const asFunction = /^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*(.+)$/iu.exec(source);
  if (asFunction && !asFunction[1].includes('=')) return plotFunction(asFunction[1]);
  if (source.includes('=')) return { ok: false, error: 'plot a single expression such as x^2 - 4, not an equation' };
  if (/[<>≤≥]/u.test(source)) {
    return { ok: false, error: 'an inequality needs y on the left, such as y < x^2 - 1' };
  }

  let poly: Poly;
  try {
    poly = parseExpression(source);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  if (deg(poly) > MAX_DEGREE) return { ok: false, error: `the graph draws polynomials up to degree ${MAX_DEGREE}` };
  const variable = variableOf(source);

  const points: Array<[number, number]> = [];
  for (let i = 0; i < PLOT_SAMPLES; i++) {
    const exact = valueAt(poly, new Frac(i - SPAN * DENOM, DENOM));
    const y = exact.toNumber();
    points.push([(i - SPAN * DENOM) / DENOM, Math.max(-MAX_ABS_VALUE, Math.min(MAX_ABS_VALUE, Number.isFinite(y) ? y : 0))]);
  }

  let yMin: number;
  let yMax: number;
  if (deg(poly) === 2) {
    ({ yMin, yMax } = quadraticWindow(poly));
  } else {
    const values = points.map(([, y]) => y);
    yMin = Math.min(0, ...values);
    yMax = Math.max(0, ...values);
    const pad = Math.max(1, (yMax - yMin) * 0.1);
    yMin -= pad;
    yMax += pad;
  }
  if (!(yMax > yMin)) {
    yMin -= 5;
    yMax += 5;
  }

  return {
    ok: true,
    plot: {
      expression: source,
      latex: polyToLatex(poly, variable),
      // "y = x² − 4" is the caption a teacher writes; for another letter the function form is honest
      pretty: variable === 'x' ? `y = ${prettyPoly(poly, variable)}` : `f(${variable}) = ${prettyPoly(poly, variable)}`,
      variable,
      xMin: -SPAN,
      xMax: SPAN,
      yMin,
      yMax,
      points,
    },
  };
}
