/**
 * Ink over a presented screen. The teacher's laptop is being shown to the class, and the pointer and pen
 * have to land on it. Nothing here is a board object: an annotation belongs to the presentation, is thrown
 * away when the screen stops, and is stored in a 0..1000 square so the teacher's preview and every
 * student's stage scale it the same way without either side agreeing on pixel sizes.
 */
export interface InkPoint { x: number; y: number }
export interface AnnotationStroke {
  id: string;
  points: InkPoint[];
  width: number;
  ink: string;
}

export const ANNOTATION_SPAN = 1000;
export const ANNOTATION_LIMIT = 80;

const clamp = (value: number) => Math.max(0, Math.min(ANNOTATION_SPAN, value));

/** A pointer position inside a box becomes a point in the shared 0..1000 square. */
export function normalizePoint(x: number, y: number, box: { width: number; height: number }): InkPoint {
  if (box.width <= 0 || box.height <= 0) return { x: 0, y: 0 };
  return {
    x: Math.round(clamp((x / box.width) * ANNOTATION_SPAN) * 10) / 10,
    y: Math.round(clamp((y / box.height) * ANNOTATION_SPAN) * 10) / 10,
  };
}

/**
 * One finished stroke. A dot is a stroke too (a tap has to leave a mark), a growing list keeps only the
 * newest strokes, and a two-point noise stroke is dropped.
 */
export function addStroke(
  strokes: AnnotationStroke[],
  points: InkPoint[],
  ink = '#ef4444',
  width = 6,
  id?: string,
): AnnotationStroke[] {
  if (points.length < 2) return strokes;
  const stroke: AnnotationStroke = { id: id ?? `ink-${Date.now()}-${strokes.length}`, points, width, ink };
  const next = [...strokes, stroke];
  return next.length > ANNOTATION_LIMIT ? next.slice(next.length - ANNOTATION_LIMIT) : next;
}

/** Only a shape the reader can trust is kept: numbers, in range, two ends. */
export function parseAnnotations(value: unknown): AnnotationStroke[] {
  if (!Array.isArray(value)) return [];
  const out: AnnotationStroke[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const stroke = raw as Partial<AnnotationStroke>;
    if (typeof stroke.id !== 'string' || !Array.isArray(stroke.points)) continue;
    const points = stroke.points
      .filter((p): p is InkPoint => !!p && typeof p === 'object' && Number.isFinite((p as InkPoint).x) && Number.isFinite((p as InkPoint).y))
      .map((p) => ({ x: clamp(p.x), y: clamp(p.y) }));
    if (points.length < 2) continue;
    out.push({
      id: stroke.id,
      points,
      width: typeof stroke.width === 'number' && stroke.width > 0 && stroke.width <= 40 ? stroke.width : 6,
      ink: typeof stroke.ink === 'string' ? stroke.ink : '#ef4444',
    });
  }
  return out.slice(-ANNOTATION_LIMIT);
}

/** The SVG path for one stroke in the 1000-space. */
export function strokePath(points: InkPoint[]): string {
  if (points.length === 0) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
}
