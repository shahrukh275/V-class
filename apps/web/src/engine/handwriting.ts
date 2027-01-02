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

/** A capital letter is the same matcher with a different alphabet (ADR-119 amendment). */
export interface LetterTemplate {
  letter: string;
  strokes: Stroke[];
  source: 'builtin' | 'taught';
}

export interface LetterGuess {
  letter: string;
  confidence: number;
  margin: number;
}

/** The capitals this device can read. Digits and letters never share a list: `1` is not an `I`. */
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') as readonly string[];

const RESAMPLE = 32;
/** A best match worse than this is not a digit at all. */
const MAX_DISTANCE = 0.22;
/** A best match that is not this much better than the runner-up is ambiguous. */
const MIN_MARGIN = 0.02;
/**
 * Capitals are told apart partly by how many pen lifts they take (`E` against `F`, a ring `O` against a `Q`
 * with its tail), so a template that needs a very different number of strokes is pushed away a little. Digits
 * get no such push, because a `4` is commonly drawn in one stroke or three.
 */
const LETTER_STROKE_PENALTY = 0.02;
/**
 * Twenty-six capitals crowd one small box, so two of them can be nearer together than two digits ever are (an
 * `O` and a `C` that closes on the right differ by a few points). The letters therefore weigh a closer runner-up
 * as a match, while still refusing a hand that sits between two capitals.
 */
const LETTER_MIN_MARGIN = 0.012;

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

export function cloudFor(strokes: Stroke[]): Pt[] {
  const cached = cloudCache.get(strokes);
  if (cached) return cached;
  const cloud = normalise(strokes);
  cloudCache.set(strokes, cloud);
  return cloud;
}

export function templateCloud(template: Template): Pt[] {
  return cloudFor(template.strokes);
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
 * The best glyph for a stroke set, or null when nothing is close enough or two glyphs tie. The alphabet is the
 * caller's: digits and capitals are matched separately, because the same stroke is a `1` or an `I` depending on
 * what the teacher is writing.
 */
function pickGlyph(
  cloud: Pt[],
  templates: { symbol: string; strokes: Stroke[] }[],
  tune: { strokeCount: number; strokePenalty?: number; minMargin?: number },
): { symbol: string; distance: number; margin: number } | null {
  if (cloud.length < 4) return null;
  const penalty = tune.strokePenalty ?? 0;
  const scored = templates
    .map((template) => ({
      symbol: template.symbol,
      distance: cloudDistance(cloud, cloudFor(template.strokes)) + penalty * Math.abs(tune.strokeCount - template.strokes.length),
    }))
    .filter((entry) => Number.isFinite(entry.distance))
    .sort((a, b) => a.distance - b.distance);
  if (scored.length === 0) return null;
  const [best, second] = scored;
  if (best.distance > MAX_DISTANCE) return null;
  const margin = second ? second.distance - best.distance : MAX_DISTANCE;
  if (second && second.symbol !== best.symbol && margin < (tune.minMargin ?? MIN_MARGIN)) return null;
  return { symbol: best.symbol, distance: best.distance, margin };
}

/** The best digit for a stroke set, or null when nothing is close enough or two digits tie. */
export function recogniseDigit(strokes: Stroke[], templates: Template[] = BUILTIN_TEMPLATES): DigitGuess | null {
  const best = pickGlyph(
    normalise(strokes),
    templates.map((template) => ({ symbol: String(template.digit), strokes: template.strokes })),
    { strokeCount: strokes.length },
  );
  if (!best) return null;
  return {
    digit: Number(best.symbol),
    confidence: Math.max(0, Math.min(1, 1 - best.distance / MAX_DISTANCE)),
    margin: best.margin,
  };
}

/** The best capital for a stroke set, or null when the hand is not close to a letter or two letters tie. */
export function recogniseLetter(strokes: Stroke[], templates: LetterTemplate[] = BUILTIN_LETTERS): LetterGuess | null {
  const best = pickGlyph(
    normalise(strokes),
    templates.map((template) => ({ symbol: template.letter, strokes: template.strokes })),
    { strokeCount: strokes.length, strokePenalty: LETTER_STROKE_PENALTY, minMargin: LETTER_MIN_MARGIN },
  );
  if (!best) return null;
  return {
    letter: best.symbol,
    confidence: Math.max(0, Math.min(1, 1 - best.distance / MAX_DISTANCE)),
    margin: best.margin,
  };
}

/**
 * The capitals, drawn in the same 0..1 box with y growing downward and a natural width (a stem sits at x≈0.1,
 * a bowl reaches x≈0.6). They live in a list of their own: a single upright stroke is an `I` here and a `1` in
 * the digit list, and only the teacher knows which one they are writing.
 */
function capital(letter: string, strokes: Stroke[]): LetterTemplate {
  return { letter, strokes, source: 'builtin' };
}

const PI = Math.PI;

export const BUILTIN_LETTERS: LetterTemplate[] = [
  capital('A', [line(0.05, 1, 0.35, 0), line(0.35, 0, 0.65, 1), line(0.17, 0.66, 0.53, 0.66)]),
  capital('B', [line(0.1, 0, 0.1, 1), arc(0.1, 0.26, 0.28, 0.26, -PI / 2, PI / 2), arc(0.1, 0.74, 0.32, 0.26, -PI / 2, PI / 2)]),
  capital('C', [arc(0.42, 0.5, 0.3, 0.5, PI * 0.4, PI * 1.6)]),
  capital('D', [line(0.1, 0, 0.1, 1), arc(0.1, 0.5, 0.5, 0.5, -PI / 2, PI / 2)]),
  capital('E', [line(0.1, 0, 0.1, 1), line(0.1, 0, 0.55, 0), line(0.1, 0.5, 0.5, 0.5), line(0.1, 1, 0.55, 1)]),
  capital('F', [line(0.1, 0, 0.1, 1), line(0.1, 0, 0.55, 0), line(0.1, 0.5, 0.5, 0.5)]),
  capital('G', [
    [...arc(0.42, 0.5, 0.3, 0.5, PI * 0.36, PI * 1.6), ...line(0.7, 0.52, 0.44, 0.52), ...line(0.7, 0.52, 0.7, 0.78)],
  ]),
  capital('H', [line(0.1, 0, 0.1, 1), line(0.6, 0, 0.6, 1), line(0.1, 0.5, 0.6, 0.5)]),
  capital('I', [line(0.3, 0, 0.3, 1)]),
  capital('J', [[...line(0.45, 0, 0.45, 0.66), ...arc(0.28, 0.66, 0.17, 0.34, 0, PI)]]),
  capital('K', [line(0.1, 0, 0.1, 1), line(0.55, 0, 0.1, 0.55), line(0.1, 0.55, 0.6, 1)]),
  capital('L', [line(0.1, 0, 0.1, 1), line(0.1, 1, 0.55, 1)]),
  capital('M', [line(0.05, 1, 0.05, 0), line(0.05, 0, 0.35, 0.6), line(0.35, 0.6, 0.65, 0), line(0.65, 0, 0.65, 1)]),
  capital('N', [line(0.1, 1, 0.1, 0), line(0.1, 0, 0.6, 1), line(0.6, 1, 0.6, 0)]),
  capital('O', [arc(0.35, 0.5, 0.3, 0.5, 0, PI * 2)]),
  capital('P', [line(0.1, 0, 0.1, 1), arc(0.1, 0.28, 0.32, 0.28, -PI / 2, PI / 2)]),
  capital('Q', [arc(0.35, 0.5, 0.3, 0.5, 0, PI * 2), line(0.42, 0.74, 0.68, 1)]),
  capital('R', [line(0.1, 0, 0.1, 1), arc(0.1, 0.28, 0.3, 0.28, -PI / 2, PI / 2), line(0.18, 0.56, 0.6, 1)]),
  capital('S', [arc(0.38, 0.3, 0.26, 0.3, PI, PI * 2), arc(0.36, 0.7, 0.24, 0.3, 0, PI)]),
  capital('T', [line(0.05, 0, 0.65, 0), line(0.35, 0, 0.35, 1)]),
  capital('U', [line(0.1, 0, 0.1, 0.68), line(0.6, 0, 0.6, 0.68), arc(0.35, 0.68, 0.25, 0.32, 0, PI)]),
  capital('V', [line(0.05, 0, 0.35, 1), line(0.35, 1, 0.65, 0)]),
  capital('W', [line(0.05, 0, 0.2, 1), line(0.2, 1, 0.35, 0.35), line(0.35, 0.35, 0.5, 1), line(0.5, 1, 0.65, 0)]),
  capital('X', [line(0.1, 0, 0.6, 1), line(0.6, 0, 0.1, 1)]),
  capital('Y', [line(0.1, 0, 0.35, 0.5), line(0.6, 0, 0.35, 0.5), line(0.35, 0.5, 0.35, 1)]),
  capital('Z', [line(0.1, 0, 0.6, 0), line(0.6, 0, 0.1, 1), line(0.1, 1, 0.6, 1)]),
];

const TAUGHT_KEY = 'vclass.handwriting.taught';
const TAUGHT_LETTER_KEY = 'vclass.handwriting.letters';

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

interface TaughtLetterRecord {
  letter: string;
  strokes: Stroke[];
}

/** The capitals this device has been taught, per classroom. Like the digits, they never leave the device. */
export function loadTaughtLetters(room: string): LetterTemplate[] {
  try {
    const raw = localStorage.getItem(`${TAUGHT_LETTER_KEY}.${room}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TaughtLetterRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((record) => typeof record?.letter === 'string' && LETTERS.includes(record.letter) && Array.isArray(record?.strokes))
      .map((record) => ({ letter: record.letter, strokes: record.strokes, source: 'taught' as const }));
  } catch {
    return [];
  }
}

/** Remember a stroke as this capital, and answer the templates the device now holds for it. */
export function learnLetter(room: string, letter: string, strokes: Stroke[]): LetterTemplate[] {
  const wanted = letter.trim().toUpperCase();
  if (!LETTERS.includes(wanted)) return loadTaughtLetters(room);
  const clean = strokes.map((stroke) => resample(stroke)).filter((stroke) => stroke.length >= 2);
  if (clean.length === 0) return loadTaughtLetters(room);
  const kept = loadTaughtLetters(room).filter((template) => template.letter !== wanted);
  const next = [...kept, { letter: wanted, strokes: clean, source: 'taught' as const }];
  try {
    localStorage.setItem(
      `${TAUGHT_LETTER_KEY}.${room}`,
      JSON.stringify(next.map((template) => ({ letter: template.letter, strokes: template.strokes }))),
    );
  } catch {
    // storage can be blocked; the letter is still recognised against the built-in shapes
  }
  return next;
}

/** Forget the taught capitals, back to the built-in twenty-six. */
export function clearTaughtLetters(room: string): void {
  try {
    localStorage.removeItem(`${TAUGHT_LETTER_KEY}.${room}`);
  } catch {
    // nothing to clear when storage is unavailable
  }
}

/** The digit a stroke object holds, if any. */
export function strokesFromPoints(points: Pt[]): Stroke[] {
  return points.length >= 2 ? [points] : [];
}
