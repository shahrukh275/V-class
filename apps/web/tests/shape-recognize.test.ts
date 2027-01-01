import { describe, expect, it } from 'vitest';
import { recognizeStroke, type Pt } from '../src/engine/shape-recognize';

const line = (): Pt[] => Array.from({ length: 30 }, (_, i) => ({ x: 100 + i * 8, y: 200 + i * 2 }));
const circle = (): Pt[] =>
  Array.from({ length: 60 }, (_, i) => {
    const angle = (i / 59) * Math.PI * 2;
    return { x: 300 + Math.cos(angle) * 120, y: 300 + Math.sin(angle) * 120 };
  });
const rectangle = (): Pt[] => {
  const points: Pt[] = [];
  for (let x = 100; x <= 400; x += 10) points.push({ x, y: 100 });
  for (let y = 110; y <= 300; y += 10) points.push({ x: 400, y });
  for (let x = 390; x >= 100; x -= 10) points.push({ x, y: 300 });
  for (let y = 290; y >= 110; y -= 10) points.push({ x: 100, y });
  return points;
};
const triangle = (): Pt[] => {
  const corners = [{ x: 300, y: 100 }, { x: 420, y: 320 }, { x: 180, y: 320 }];
  const points: Pt[] = [];
  for (let edge = 0; edge < 3; edge += 1) {
    const a = corners[edge];
    const b = corners[(edge + 1) % 3];
    for (let t = 0; t <= 1; t += 0.05) points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return points;
};
const squiggle = (): Pt[] =>
  Array.from({ length: 40 }, (_, i) => ({ x: 100 + i * 10, y: 200 + Math.sin(i / 2) * 70 }));

describe('a chalk stroke becomes a shape only when it is unambiguous', () => {
  it('reads a straight run as a line', () => expect(recognizeStroke(line())).toBe('line'));
  it('reads a ring as a circle', () => expect(recognizeStroke(circle())).toBe('circle'));
  it('reads a closed box as a rectangle', () => expect(recognizeStroke(rectangle())).toBe('rectangle'));
  it('reads three equal corners as a triangle', () => expect(recognizeStroke(triangle())).toBe('triangle'));
  it('leaves a squiggle as free-hand ink', () => expect(recognizeStroke(squiggle())).toBeNull());
  it('refuses a stroke too short to mean anything', () =>
    expect(recognizeStroke([{ x: 0, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 2 }])).toBeNull());
  it('refuses an open arc that is not a shape', () => {
    const arc = Array.from({ length: 30 }, (_, i) => {
      const angle = (i / 29) * Math.PI;
      return { x: 300 + Math.cos(angle) * 120, y: 300 + Math.sin(angle) * 120 };
    });
    expect(recognizeStroke(arc)).toBeNull();
  });
});
