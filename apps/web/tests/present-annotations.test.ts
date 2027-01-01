import { describe, expect, it } from 'vitest';
import { addStroke, ANNOTATION_LIMIT, normalizePoint, parseAnnotations, strokePath } from '../src/engine/annotate';
import { Classroom } from '../src/engine/classroom';

const line = (offset = 0) => [
  { x: 100 + offset, y: 100 },
  { x: 200 + offset, y: 200 },
];

describe('ink over a presented screen', () => {
  it('maps a pointer to the shared 0..1000 square', () => {
    expect(normalizePoint(50, 25, { width: 100, height: 100 })).toEqual({ x: 500, y: 250 });
    expect(normalizePoint(-10, 999, { width: 100, height: 50 })).toEqual({ x: 0, y: 1000 });
    expect(normalizePoint(10, 10, { width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('keeps a stroke, drops a dot, and never grows past the limit', () => {
    expect(addStroke([], [{ x: 1, y: 1 }])).toHaveLength(0);
    let strokes = addStroke([], line(), '#fff', 6, 'a');
    expect(strokes).toHaveLength(1);
    expect(strokes[0].id).toBe('a');
    for (let i = 0; i < ANNOTATION_LIMIT + 5; i += 1) strokes = addStroke(strokes, line(i), '#fff', 6, `s${i}`);
    expect(strokes).toHaveLength(ANNOTATION_LIMIT);
  });

  it('refuses anything a saved file could smuggle in', () => {
    expect(parseAnnotations(null)).toHaveLength(0);
    expect(parseAnnotations([{ id: 'x', points: [{ x: 1, y: 1 }] }])).toHaveLength(0);
    const kept = parseAnnotations([{ id: 'ok', points: [{ x: -50, y: 20 }, { x: 2000, y: 30 }], width: 900, ink: 7 }]);
    expect(kept).toHaveLength(1);
    expect(kept[0].points[0].x).toBe(0);
    expect(kept[0].points[1].x).toBe(1000);
    expect(kept[0].width).toBe(6);
    expect(kept[0].ink).toBe('#ef4444');
  });

  it('draws a path a student can render', () => {
    expect(strokePath([])).toBe('');
    expect(strokePath([{ x: 0, y: 0 }, { x: 10, y: 20 }])).toBe('M0 0 L10 20');
  });

  it('the classroom keeps the ink, clears it, and carries it in the snapshot', () => {
    const classroom = new Classroom();
    classroom.annotate(line());
    expect(classroom.annotations).toHaveLength(1);
    const saved = classroom.snapshot();
    expect(saved.annotations).toHaveLength(1);
    const restored = new Classroom();
    restored.load(saved);
    expect(restored.annotations).toHaveLength(1);
    restored.clearAnnotations();
    expect(restored.annotations).toHaveLength(0);
  });
});
