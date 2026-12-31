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

type Point = { x: number; y: number };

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

interface FitResult {
  curves: Point[][];
  scale: number;
  transform: (p: Point) => Point;
}

/** Fit one or more polylines into the figure box without distorting the shape. */
function fitMany(curves: Point[][], mathY = false): FitResult {
  const all = curves.flat();
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const h = Math.max(...ys) - Math.min(...ys) || 1;
  const scale = Math.min((FIGURE_WIDTH - PAD * 2) / w, (FIGURE_HEIGHT - PAD * 2) / h);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const transform = (p: Point): Point => ({
    x: round2((p.x - minX) * scale + PAD),
    // SVG y grows downward; a mathematics curve's +y belongs at the top of the figure
    y: round2((mathY ? maxY - p.y : p.y - minY) * scale + PAD),
  });
  return { curves: curves.map((curve) => curve.map(transform)), scale, transform };
}

function fit(points: Point[]): { points: Point[]; scale: number } {
  const result = fitMany([points]);
  return { points: result.curves[0], scale: result.scale };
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

/** A square is a rectangle whose four sides are the same measurement. */
export function solveSquare(size: number, unit = ''): FigureSpec {
  if (!(size > 0)) throw new Error('square needs one positive side');
  const rectangle = solveRectangle([size, size], unit);
  return {
    ...rectangle,
    kind: 'square',
    sideLabels: [label(size, unit), label(size, unit), label(size, unit), label(size, unit)],
    sizes: [size],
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

/** Sample a function once, so the stored curve is the same on every screen and in a saved file. */
function sample(count: number, at: (t: number) => Point): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= count; i += 1) points.push(at(i / count));
  return points;
}

/**
 * y = a x², sampled across x ∈ [−3, 3]. The engine stores the sampled points, so the renderer
 * never evaluates a function and a restored lesson is the same picture.
 */
export function solveParabola(params: number[] = [1], unit = ''): FigureSpec {
  const a = params[0] ?? 1;
  if (!(a !== 0)) throw new Error('parabola needs a non-zero opening');
  const curve = sample(120, (t) => {
    const x = -3 + 6 * t;
    return { x, y: a * x * x };
  });
  const { curves, transform } = fitMany([curve], true);
  const axis = transform({ x: 0, y: 0 });
  const top = transform({ x: 0, y: a * 9 });
  return {
    kind: 'parabola',
    points: [],
    sideLabels: [],
    sizes: [a],
    curves,
    guides: [
      { x1: PAD, y1: axis.y, x2: FIGURE_WIDTH - PAD, y2: axis.y },
      { x1: axis.x, y1: PAD, x2: axis.x, y2: FIGURE_HEIGHT - PAD },
      { x1: axis.x, y1: axis.y, x2: top.x, y2: top.y, dash: '4 5' },
    ],
    caption: `y = ${a === 1 ? '' : a === -1 ? '−' : fmt(a)}x²${unit ? ` (${unit})` : ''}`,
  };
}

/**
 * x²/a² − y²/b² = 1, both branches, sampled with cosh/sinh. The asymptotes are dashed guides, so a
 * student sees why the branches bend away from the axes.
 */
export function solveHyperbola(params: number[] = [1, 1], unit = ''): FigureSpec {
  const a = params[0] ?? 1;
  const b = params[1] ?? 1;
  if (!(a > 0) || !(b > 0)) throw new Error('hyperbola needs positive a and b');
  const span = 1.7;
  const right = sample(90, (t) => {
    const u = -span + 2 * span * t;
    return { x: a * Math.cosh(u), y: b * Math.sinh(u) };
  });
  const left = right.map((p) => ({ x: -p.x, y: p.y }));
  const { curves, transform } = fitMany([right, left], true);
  const xMax = Math.max(...curves.flat().map((p) => p.x));
  const xMin = Math.min(...curves.flat().map((p) => p.x));
  const yMid = transform({ x: 0, y: 0 }).y;
  const slope = b / a;
  const asymptote = (sign: number) => ({
    x1: xMin,
    y1: yMid - sign * slope * Math.abs(xMin - transform({ x: 0, y: 0 }).x),
    x2: xMax,
    y2: yMid + sign * slope * Math.abs(xMax - transform({ x: 0, y: 0 }).x),
    dash: '7 6',
  });
  return {
    kind: 'hyperbola',
    points: [],
    sideLabels: [],
    sizes: [a, b],
    curves,
    guides: [
      { x1: PAD, y1: yMid, x2: FIGURE_WIDTH - PAD, y2: yMid },
      { x1: transform({ x: 0, y: 0 }).x, y1: PAD, x2: transform({ x: 0, y: 0 }).x, y2: FIGURE_HEIGHT - PAD },
      asymptote(1),
      asymptote(-1),
    ],
    caption: `x²/${fmt(a)}² − y²/${fmt(b)}² = 1${unit ? ` (${unit})` : ''}`,
  };
}

/** x²/a² + y²/b² = 1, sampled in one closed loop. */
export function solveEllipse(params: number[] = [3, 2], unit = ''): FigureSpec {
  const a = params[0] ?? 3;
  const b = params[1] ?? 2;
  if (!(a > 0) || !(b > 0)) throw new Error('ellipse needs positive a and b');
  const curve = sample(160, (t) => {
    const angle = 2 * Math.PI * t;
    return { x: a * Math.cos(angle), y: b * Math.sin(angle) };
  });
  const { curves } = fitMany([curve], true);
  return {
    kind: 'ellipse',
    points: [],
    sideLabels: [],
    sizes: [a, b],
    curves,
    guides: [
      { x1: PAD, y1: FIGURE_HEIGHT / 2, x2: FIGURE_WIDTH - PAD, y2: FIGURE_HEIGHT / 2 },
      { x1: FIGURE_WIDTH / 2, y1: PAD, x2: FIGURE_WIDTH / 2, y2: FIGURE_HEIGHT - PAD },
    ],
    caption: `x²/${fmt(a)}² + y²/${fmt(b)}² = 1${unit ? ` (${unit})` : ''}`,
  };
}

/** The scale a solved figure was drawn at, so a measurement on screen can be read off exactly. */
export function figureScale(figure: FigureSpec): number {
  if (figure.kind === 'circle') {
    return figure.radius && figure.sizes[0] ? figure.radius / figure.sizes[0] : 1;
  }
  if (figure.curves?.length) return 1;
  const lengths = figure.points.map((p, i) => {
    const q = figure.points[(i + 1) % figure.points.length];
    return Math.hypot(q.x - p.x, q.y - p.y);
  });
  const drawn = lengths[0];
  const real = figure.sizes[0];
  return real ? drawn / real : 1;
}
