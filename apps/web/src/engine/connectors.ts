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
