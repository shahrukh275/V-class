/**
 * A hand-written digit becomes the digit (ADR-119). No model ships: the recogniser is the $P point-cloud matcher
 * over built-in digit shapes, and a teacher can **teach** it their own hand — the stroke they write with a chosen
 * digit is stored as another template, so accuracy grows with use and nothing leaves the device.
 *
 * It answers only when the best match is clearly better than the runner-up; anything else returns null and the
 * stroke stays ink. That refusal is the feature: a wrong digit on a maths board is worse than no digit.
 */
export interface Pt {
  x: number;
  y: number;
}

/** A stroke is one continuous pen path; a digit may need more than one. */
export type Stroke = Pt[];

export interface Template {
  digit: number;
  strokes: Stroke[];
  /** where the template came from: a built-in shape or the teacher's own hand */
  source: 'builtin' | 'taught';
}

export interface DigitGuess {
  digit: number;
  /** 0..1, where 1 is an exact match of the normalised cloud */
  confidence: number;
  /** how far the second-best digit was, so a caller can see why it refused */
  margin: number;
}

const RESAMPLE = 32;
/** A best match worse than this is not a digit at all. */
const MAX_DISTANCE = 0.22;
/** A best match that is not this much better than the runner-up is ambiguous. */
const MIN_MARGIN = 0.02;

export const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

/** The Bengali glyph for a digit, because the board is a Bengali classroom by default. */
export function bnDigit(digit: number): string {
  return BN_DIGITS[digit] ?? String(digit);
}

function distance(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(points: Pt[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) total += distance(points[i - 1], points[i]);
  return total;
}

/** Even spacing along the path, so a slow pen and a fast pen look the same. */
export function resample(points: Pt[], count = RESAMPLE): Pt[] {
  const clean = points.filter((point, index) => index === 0 || distance(point, points[index - 1]) > 0.001);
  if (clean.length < 2) return [];
  const interval = pathLength(clean) / (count - 1);
  if (!Number.isFinite(interval) || interval <= 0) return [];
  const out: Pt[] = [clean[0]];
  let carried = 0;
  let previous = clean[0];
  for (let i = 1; i < clean.length; i += 1) {
    const current = clean[i];
    let gap = distance(previous, current);
    while (gap + carried >= interval && gap > 0) {
      const t = (interval - carried) / gap;
      const next = { x: previous.x + t * (current.x - previous.x), y: previous.y + t * (current.y - previous.y) };
      out.push(next);
      previous = next;
      carried = 0;
      gap = distance(previous, current);
    }
    carried += gap;
    previous = current;
  }
  while (out.length < count) out.push(clean[clean.length - 1]);
  return out.slice(0, count);
}

/** Every stroke into one cloud, moved to the origin and scaled so the longest side is 1. */
export function normalise(strokes: Stroke[]): Pt[] {
  const points = strokes.flat().filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (points.length < 2) return [];
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const scale = Math.max(maxX - minX, maxY - minY);
  if (scale <= 0) return [];
  return points.map((point) => ({ x: (point.x - minX) / scale, y: (point.y - minY) / scale }));
}

/**
 * The $P distance: for every point of one cloud, the distance to its nearest point in the other, averaged both
 * ways. It is order-free, so a digit written clockwise matches one written anticlockwise.
 */
export function cloudDistance(a: Pt[], b: Pt[]): number {
  if (a.length === 0 || b.length === 0) return Infinity;
  const nearest = (from: Pt[], to: Pt[]) => {
    let total = 0;
    for (const point of from) {
      let best = Infinity;
      for (const other of to) {
        const d = distance(point, other);
        if (d < best) best = d;
      }
      total += best;
    }
    return total / from.length;
  };
  return (nearest(a, b) + nearest(b, a)) / 2;
}

/** The template cloud for a stroke set, cached by identity of the input array. */
const cloudCache = new WeakMap<Stroke[], Pt[]>();

export function templateCloud(template: Template): Pt[] {
  const cached = cloudCache.get(template.strokes);
  if (cached) return cached;
  const cloud = normalise(template.strokes);
  cloudCache.set(template.strokes, cloud);
  return cloud;
}

function line(x1: number, y1: number, x2: number, y2: number, steps = 12): Pt[] {
  return Array.from({ length: steps }, (_, i) => ({
    x: x1 + ((x2 - x1) * i) / (steps - 1),
    y: y1 + ((y2 - y1) * i) / (steps - 1),
  }));
}

function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 20): Pt[] {
  return Array.from({ length: steps }, (_, i) => {
    const angle = from + ((to - from) * i) / (steps - 1);
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
}

/**
 * The built-in shapes, drawn in a 0..1 box with y growing downward. They are deliberately plain: the teacher's
 * own hand is added as a template by `learnDigit`, and those win, because a taught template of the same digit
 * with a smaller distance is what the matcher returns.
 */
function builtin(digit: number, strokes: Stroke[]): Template {
  return { digit, strokes, source: 'builtin' };
}

export const BUILTIN_TEMPLATES: Template[] = [
  builtin(0, [arc(0.5, 0.5, 0.32, 0.48, 0, Math.PI * 2)]),
  builtin(1, [line(0.45, 0.05, 0.45, 0.95)]),
  builtin(2, [
    [
      ...arc(0.5, 0.28, 0.3, 0.24, Math.PI, Math.PI * 2.1),
      ...line(0.78, 0.42, 0.2, 0.95),
      ...line(0.2, 0.95, 0.85, 0.95),
    ],
  ]),
  builtin(3, [
    [...arc(0.5, 0.27, 0.28, 0.22, -Math.PI * 0.55, Math.PI * 0.55), ...arc(0.5, 0.73, 0.3, 0.24, -Math.PI * 0.55, Math.PI * 0.55)],
  ]),
  builtin(4, [line(0.62, 0.05, 0.2, 0.7), line(0.2, 0.7, 0.85, 0.7), line(0.62, 0.05, 0.62, 0.95)]),
  builtin(5, [
    [...line(0.8, 0.06, 0.3, 0.06), ...line(0.3, 0.06, 0.28, 0.45), ...arc(0.52, 0.68, 0.3, 0.26, -Math.PI * 0.6, Math.PI * 0.6)],
  ]),
  builtin(6, [[...arc(0.55, 0.62, 0.3, 0.3, Math.PI * 1.9, Math.PI * 1.05), ...line(0.25, 0.62, 0.6, 0.06)]]),
  builtin(7, [line(0.15, 0.08, 0.85, 0.08), line(0.85, 0.08, 0.4, 0.95)]),
  builtin(8, [arc(0.5, 0.28, 0.26, 0.22, 0, Math.PI * 2), arc(0.5, 0.72, 0.3, 0.24, 0, Math.PI * 2)]),
  builtin(9, [[...arc(0.5, 0.3, 0.28, 0.24, 0, Math.PI * 2)], line(0.78, 0.3, 0.6, 0.95)]),
];

/**
 * The best digit for a stroke set, or null when nothing is close enough or two digits tie.
 * `templates` is the built-in set plus whatever this device has been taught.
 */
export function recogniseDigit(strokes: Stroke[], templates: Template[] = BUILTIN_TEMPLATES): DigitGuess | null {
  const cloud = normalise(strokes);
  if (cloud.length < 4) return null;
  const scored = templates
    .map((template) => ({ digit: template.digit, distance: cloudDistance(cloud, templateCloud(template)) }))
    .filter((entry) => Number.isFinite(entry.distance))
    .sort((a, b) => a.distance - b.distance);
  if (scored.length === 0) return null;
  const [best, second] = scored;
  if (best.distance > MAX_DISTANCE) return null;
  const margin = second ? second.distance - best.distance : MAX_DISTANCE;
  if (second && second.digit !== best.digit && margin < MIN_MARGIN) return null;
  return {
    digit: best.digit,
    confidence: Math.max(0, Math.min(1, 1 - best.distance / MAX_DISTANCE)),
    margin,
  };
}

const TAUGHT_KEY = 'vclass.handwriting.taught';

interface TaughtRecord {
  digit: number;
  strokes: Stroke[];
}

/** What this device has been taught, per classroom. A taught template never leaves the device. */
export function loadTaught(room: string): Template[] {
  try {
    const raw = localStorage.getItem(`${TAUGHT_KEY}.${room}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TaughtRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((record) => Number.isInteger(record?.digit) && Array.isArray(record?.strokes))
      .map((record) => ({ digit: record.digit, strokes: record.strokes, source: 'taught' as const }));
  } catch {
    return [];
  }
}

/** Remember a stroke as this digit, and answer the templates the device now holds. */
export function learnDigit(room: string, digit: number, strokes: Stroke[]): Template[] {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) return loadTaught(room);
  const clean = strokes.map((stroke) => resample(stroke)).filter((stroke) => stroke.length >= 2);
  if (clean.length === 0) return loadTaught(room);
  const kept = loadTaught(room).filter((template) => template.digit !== digit);
  const next = [...kept, { digit, strokes: clean, source: 'taught' as const }];
  try {
    localStorage.setItem(
      `${TAUGHT_KEY}.${room}`,
      JSON.stringify(next.map((template) => ({ digit: template.digit, strokes: template.strokes }))),
    );
  } catch {
    // storage can be blocked; the digit is still recognised against the built-in shapes
  }
  return next;
}

/** Forget the taught shapes, back to the built-in ten. */
export function clearTaught(room: string): void {
  try {
    localStorage.removeItem(`${TAUGHT_KEY}.${room}`);
  } catch {
    // nothing to clear when storage is unavailable
  }
}

/** The digit a stroke object holds, if any. */
export function strokesFromPoints(points: Pt[]): Stroke[] {
  return points.length >= 2 ? [points] : [];
}
