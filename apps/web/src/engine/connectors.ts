/**
 * A connector is an arrow that keeps its ends on two objects. The board already draws an arrow across its own
 * box and turns a box about its centre, so a connector is a normal `arrow` object whose box is the segment
 * between the two anchors: the maths lives here, and move, erase, undo and export keep working unchanged.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Link {
  from: string;
  to: string;
}

export interface ConnectorBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

const centre = (rect: Rect) => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });

/** Where the line from this box's centre towards a point leaves the box: on the edge, never inside. */
export function edgePoint(rect: Rect, towards: { x: number; y: number }): { x: number; y: number } {
  const mid = centre(rect);
  const dx = towards.x - mid.x;
  const dy = towards.y - mid.y;
  if (dx === 0 && dy === 0) return mid;
  const halfW = Math.max(1, rect.w / 2);
  const halfH = Math.max(1, rect.h / 2);
  const scale = Math.min(halfW / Math.abs(dx || Number.EPSILON), halfH / Math.abs(dy || Number.EPSILON));
  return { x: mid.x + dx * scale, y: mid.y + dy * scale };
}

/** The box and turn that put the arrow's own centre line exactly between the two anchors. */
export function connectorBox(from: Rect, to: Rect, thickness = 60): ConnectorBox {
  const a = edgePoint(from, centre(to));
  const b = edgePoint(to, centre(from));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.max(24, Math.round(Math.hypot(dx, dy)));
  const rotation = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
  return {
    x: Math.round((a.x + b.x) / 2 - length / 2),
    y: Math.round((a.y + b.y) / 2 - thickness / 2),
    w: length,
    h: thickness,
    rotation,
  };
}

/** The two points a connector's arrow actually runs between, for tests and for a label. */
export function connectorEnds(box: ConnectorBox): { from: { x: number; y: number }; to: { x: number; y: number } } {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const radians = (box.rotation * Math.PI) / 180;
  const dx = Math.cos(radians) * (box.w / 2);
  const dy = Math.sin(radians) * (box.w / 2);
  return { from: { x: cx - dx, y: cy - dy }, to: { x: cx + dx, y: cy + dy } };
}

/** How a connector runs between its two objects. */
export type ConnectorRoute = 'straight' | 'elbow' | 'curve';

/** A point in a connector's own box, 0..1 across it, so the painter never has to re-derive the geometry. */
export interface LocalPoint {
  x: number;
  y: number;
}

export interface ConnectorPlan {
  box: ConnectorBox;
  /** an elbow carries its own polyline; a straight arrow is the box's centre line */
  points: LocalPoint[] | null;
}

/** The elbow's corner: it leaves one box sideways and arrives at the other from above or below. */
function elbowCorner(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  // a longer run horizontally means the line goes across first and then turns; the reverse when it is taller
  return dx >= dy ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
}

const localOf = (point: { x: number; y: number }, box: ConnectorBox): LocalPoint => ({
  x: box.w === 0 ? 0 : (point.x - box.x) / box.w,
  y: box.h === 0 ? 0 : (point.y - box.y) / box.h,
});

/**
 * The box and polyline of an elbow connector: two right-angled segments that leave the first box and arrive at
 * the second. The box is axis-aligned and the arrow is **not** turned, because an L drawn inside a turned box
 * would no longer meet the two boxes it belongs to.
 */
export function elbowPlan(from: Rect, to: Rect, pad = 6): ConnectorPlan {
  const a = edgePoint(from, centre(to));
  const b = edgePoint(to, centre(from));
  const corner = elbowCorner(a, b);
  const xs = [a.x, corner.x, b.x];
  const ys = [a.y, corner.y, b.y];
  const x = Math.round(Math.min(...xs) - pad);
  const y = Math.round(Math.min(...ys) - pad);
  const w = Math.max(24, Math.round(Math.max(...xs) + pad - x));
  const h = Math.max(24, Math.round(Math.max(...ys) + pad - y));
  const box: ConnectorBox = { x, y, w, h, rotation: 0 };
  return { box, points: [a, corner, b].map((point) => localOf(point, box)) };
}

/**
 * The plan for a connector, whatever route it takes. A curve keeps the elbow's three stored points — the corner becomes
 * the control point of one quadratic, so the line bows towards it instead of cutting across — and the route tells the
 * painter to join them with `Q` rather than a polyline.
 */
export function connectorPlan(from: Rect, to: Rect, route: ConnectorRoute = 'straight'): ConnectorPlan {
  if (route === 'elbow' || route === 'curve') return elbowPlan(from, to);
  return { box: connectorBox(from, to), points: null };
}

/**
 * The point halfway along a stored curve, in the box's own units: `B(0.5) = (a + 2c + b)/4`. A caption sits here, and
 * the painter uses the same formula, so the label never drifts off the line.
 */
export function curveMidpoint(points: LocalPoint[]): LocalPoint {
  const [a, c, b] = [points[0]!, points[1] ?? points[0]!, points[points.length - 1]!];
  return { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 };
}

/** The direction the head must point: the tangent at the end of the curve, which runs from the control point to `b`. */
export function curveEndAngle(points: LocalPoint[]): number {
  const c = points[1] ?? points[0]!;
  const b = points[points.length - 1]!;
  return Math.atan2(b.y - c.y, b.x - c.x);
}

/** The absolute polyline of an elbow, for tests, captions and a future curve. */
export function elbowPoints(box: ConnectorBox, points: LocalPoint[]): { x: number; y: number }[] {
  return points.map((point) => ({ x: box.x + point.x * box.w, y: box.y + point.y * box.h }));
}
