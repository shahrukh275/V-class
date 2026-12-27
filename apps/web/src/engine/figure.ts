/**
 * Human proportions for the virtual teacher, in board units.
 *
 * A person is about seven and a half heads tall, and every measurement here is a fraction of the total
 * height rather than a fixed number of pixels: the same figure then stands correctly on a 900-unit board
 * and on a projector that draws it at half size. Sources are the standard artistic canon (7.5 heads,
 * shoulders about two head-widths, elbow at the waist, wrist at the hip).
 *
 * Nothing here is a measurement of a real person; it is arithmetic that makes the drawing look like one.
 */

export const HEADS_TALL = 7.5;

export interface Figure {
  height: number;
  /** One head, the unit the rest is built from. */
  head: number;
  headRadius: number;
  headCy: number;
  neckY: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  hipY: number;
  kneeY: number;
  ankleY: number;
  footY: number;
  shoulderHalf: number;
  waistHalf: number;
  hipHalf: number;
  neckHalf: number;
  armWidth: number;
  legWidth: number;
  handRadius: number;
  width: number;
}

/** The figure standing from `originY - height` down to `originY` (feet on the floor). */
export function teacherFigure(height: number, originY: number): Figure {
  const head = height / HEADS_TALL;
  const headRadius = head * 0.42;
  const headCy = originY - height + headRadius * 1.06;
  const neckY = originY - height + head * 0.94;
  return {
    height,
    head,
    headRadius,
    headCy,
    neckY,
    shoulderY: originY - height + head * 1.18,
    chestY: originY - height + head * 2.1,
    waistY: originY - height + head * 2.9,
    hipY: originY - height + head * 3.6,
    kneeY: originY - height + head * 5.4,
    ankleY: originY - height + head * 7.3,
    footY: originY,
    shoulderHalf: head * 0.92,
    waistHalf: head * 0.62,
    hipHalf: head * 0.72,
    neckHalf: head * 0.26,
    armWidth: head * 0.3,
    legWidth: head * 0.42,
    handRadius: head * 0.2,
    width: head * 2.1,
  };
}
