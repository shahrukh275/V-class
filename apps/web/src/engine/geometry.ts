/**
 * Measured figures. The teacher speaks the real sizes (3, 4, 5 cm); this module solves the shape
 * exactly and scales the result to the board. The renderer never re-solves anything, so the drawing
 * and the numbers on it cannot disagree.
 */
import type { FigureSpec } from './types';

/** Target box for a figure, in board units. Big enough to read from the back of a room. */
export const FIGURE_WIDTH = 520;
export const FIGURE_HEIGHT = 380;
const PAD = 40;

/** 3.0000000000000004 is not a measurement; two decimals is what a board can show. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmt(n: number): string {
  const r = round2(n);
  return Number.isInteger(r) ? String(r) : String(r);
}

function label(value: number, unit: string): string {
  return unit ? `${fmt(value)} ${unit}` : fmt(value);
}

/** Fit the solved points into the figure box without distorting the shape. */
function fit(points: { x: number; y: number }[]): { points: { x: number; y: number }[]; scale: number } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const h = Math.max(...ys) - Math.min(...ys) || 1;
  const scale = Math.min((FIGURE_WIDTH - PAD * 2) / w, (FIGURE_HEIGHT - PAD * 2) / h);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    points: points.map((p) => ({
      x: round2((p.x - minX) * scale + PAD),
      y: round2((p.y - minY) * scale + PAD),
    })),
    scale,
  };
}

/**
 * A triangle from its three sides (law of cosines). Sides are AB, BC, CA in that order, so 3-4-5
 * puts the right angle at A — the corner a textbook marks. A set of sides that cannot close throws
 * instead of drawing a lie.
 */
export function solveTriangle(sides: number[], unit = ''): FigureSpec {
  if (sides.length !== 3 || sides.some((s) => !(s > 0))) throw new Error('triangle needs three positive sides');
  const [a, b, c] = sides; // AB = a, BC = c, CA = b
  const longest = Math.max(a, b, c);
  if (a + b + c - longest <= longest + 1e-9) throw new Error('these sides cannot close a triangle');
  const ax = 0;
  const ay = 0;
  const bx = a;
  const by = 0;
  const cx = (a * a + b * b - c * c) / (2 * a);
  const cy2 = b * b - cx * cx;
  const cy = Math.sqrt(Math.max(cy2, 0));
  const { points } = fit([
    { x: ax, y: ay },
    { x: bx, y: by },
    { x: cx, y: cy },
  ]);
  const near = (p: number, q: number) => Math.abs(p - q) < 1e-9;
  let rightAngleAt: number | null = null;
  if (near(a * a + b * b, c * c)) rightAngleAt = 0;
  else if (near(a * a + c * c, b * b)) rightAngleAt = 1;
  else if (near(b * b + c * c, a * a)) rightAngleAt = 2;
  return {
    kind: 'triangle',
    points,
    // side AB = a, BC = c, CA = b
    sideLabels: [label(a, unit), label(c, unit), label(b, unit)],
    rightAngleAt,
    sizes: [a, b, c],
  };
}

export function solveRectangle(sizes: number[], unit = ''): FigureSpec {
  if (sizes.length !== 2 || sizes.some((s) => !(s > 0))) throw new Error('rectangle needs two positive sides');
  const [w, h] = sizes;
  const { points } = fit([
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ]);
  return {
    kind: 'rectangle',
    points,
    sideLabels: [label(w, unit), label(h, unit), label(w, unit), label(h, unit)],
    rightAngleAt: 0,
    sizes: [w, h],
  };
}

export function solveCircle(sizes: number[], unit = ''): FigureSpec {
  const r = sizes[0];
  if (!(r > 0)) throw new Error('circle needs a positive radius');
  const radius = Math.min(FIGURE_WIDTH, FIGURE_HEIGHT) / 2 - PAD;
  return {
    kind: 'circle',
    points: [{ x: FIGURE_WIDTH / 2, y: FIGURE_HEIGHT / 2 }],
    sideLabels: [label(r, unit)],
    radius,
    sizes: [r],
  };
}

/** The scale a solved figure was drawn at, so a measurement on screen can be read off exactly. */
export function figureScale(figure: FigureSpec): number {
  if (figure.kind === 'circle') {
    return figure.radius && figure.sizes[0] ? figure.radius / figure.sizes[0] : 1;
  }
  const lengths = figure.points.map((p, i) => {
    const q = figure.points[(i + 1) % figure.points.length];
    return Math.hypot(q.x - p.x, q.y - p.y);
  });
  const drawn = lengths[0];
  const real = figure.sizes[0];
  return real ? drawn / real : 1;
}
