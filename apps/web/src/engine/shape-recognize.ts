/**
 * A chalk stroke that was meant to be a shape becomes one. This is the light half of handwriting
 * recognition: no model, no download, just geometry — a straight run, a round ring, a box or a triangle.
 * It only answers when the stroke is unambiguous; anything else returns null and stays free-hand ink.
 */
export type Recognized = 'line' | 'circle' | 'rectangle' | 'triangle';
export interface Pt { x: number; y: number }

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

function bounds(points: Pt[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** Distance from a point to the segment ab. */
function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  if (length === 0) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / length;
  t = Math.max(0, Math.min(1, t));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

export function recognizeStroke(points: Pt[]): Recognized | null {
  if (points.length < 8) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const box = bounds(points);
  const diagonal = Math.hypot(box.w, box.h);
  if (diagonal < 60) return null;

  // A straight run: every point sits on the chord from first to last.
  let straight = 0;
  for (const p of points) straight = Math.max(straight, segmentDistance(p, first, last));
  if (straight < diagonal * 0.06) return 'line';

  const closed = dist(first, last) < diagonal * 0.3;
  if (!closed) return null;

  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const radii = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const meanRadius = radii.reduce((sum, r) => sum + r, 0) / radii.length;
  const spread = Math.sqrt(radii.reduce((sum, r) => sum + (r - meanRadius) ** 2, 0) / radii.length);

  // A ring: closed, roughly square, and every point the same distance from the middle.
  const square = box.w / Math.max(1, box.h);
  if (square > 0.72 && square < 1.38 && spread < meanRadius * 0.2) return 'circle';

  // A box: nearly every point lies on one of the four sides of its own bounds.
  let onEdge = 0;
  const tolerance = Math.min(box.w, box.h) * 0.16;
  for (const p of points) {
    const nearest = Math.min(
      Math.abs(p.x - box.minX),
      Math.abs(p.x - box.maxX),
      Math.abs(p.y - box.minY),
      Math.abs(p.y - box.maxY),
    );
    if (nearest <= tolerance) onEdge += 1;
  }
  if (onEdge / points.length > 0.85 && square > 0.3 && square < 3.2) return 'rectangle';

  // A triangle: the farthest point in each third around the middle is a corner, and the three edges
  // between them must hold the whole stroke.
  const sectors: Pt[][] = [[], [], []];
  for (const p of points) {
    let angle = Math.atan2(p.y - cy, p.x - cx);
    if (angle < 0) angle += Math.PI * 2;
    sectors[Math.min(2, Math.floor((angle / (Math.PI * 2)) * 3))].push(p);
  }
  if (sectors.some((sector) => sector.length === 0)) return null;
  const corners = sectors.map((sector) =>
    sector.reduce((best, p) =>
      Math.hypot(p.x - cx, p.y - cy) > Math.hypot(best.x - cx, best.y - cy) ? p : best,
    ),
  );
  let offTriangle = 0;
  for (const p of points) {
    const nearest = Math.min(
      segmentDistance(p, corners[0], corners[1]),
      segmentDistance(p, corners[1], corners[2]),
      segmentDistance(p, corners[2], corners[0]),
    );
    offTriangle = Math.max(offTriangle, nearest);
  }
  if (offTriangle < diagonal * 0.18) return 'triangle';

  return null;
}
