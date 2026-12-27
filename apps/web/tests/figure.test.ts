import { describe, expect, test } from 'vitest';
import { HEADS_TALL, teacherFigure } from '../src/engine/figure';

describe('the virtual teacher is drawn like a person (ADR-036)', () => {
  const height = 900;
  const f = teacherFigure(height, 1000);

  test('the figure is seven and a half heads tall', () => {
    expect(f.head).toBeCloseTo(height / HEADS_TALL, 6);
    expect(f.headCy).toBeGreaterThan(1000 - height);
    expect(f.headCy).toBeLessThan(f.shoulderY);
  });

  test('every joint sits in the order a body has: head, neck, shoulder, waist, hip, knee, ankle, foot', () => {
    const order = [f.headCy, f.neckY, f.shoulderY, f.chestY, f.waistY, f.hipY, f.kneeY, f.ankleY, f.footY];
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i], `joint ${i} must be below joint ${i - 1}`).toBeGreaterThan(order[i - 1]);
    }
  });

  test('the feet stand on the floor and the head never leaves the board', () => {
    expect(f.footY).toBe(1000);
    expect(f.headCy - f.headRadius).toBeGreaterThanOrEqual(1000 - height - 0.01);
  });

  test('the body is wider at the shoulders than the waist, and the arms hang inside the figure', () => {
    expect(f.shoulderHalf).toBeGreaterThan(f.waistHalf);
    expect(f.hipHalf).toBeGreaterThan(f.waistHalf);
    expect(f.width).toBeGreaterThan(f.shoulderHalf * 2);
  });

  test('the same proportions hold at any height, so one figure works on every screen', () => {
    const small = teacherFigure(450, 500);
    for (const key of ['head', 'headRadius', 'shoulderHalf', 'armWidth', 'legWidth', 'width'] as const) {
      expect(small[key] * 2).toBeCloseTo(teacherFigure(900, 1000)[key], 6);
    }
    expect(small.footY - small.shoulderY).toBeCloseTo((1000 - f.shoulderY) / 2, 6);
  });
});
