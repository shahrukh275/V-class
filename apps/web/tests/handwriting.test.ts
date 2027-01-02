// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_TEMPLATES,
  bnDigit,
  clearTaught,
  cloudDistance,
  learnDigit,
  loadTaught,
  normalise,
  recogniseDigit,
  resample,
  type Stroke,
} from '../src/engine/handwriting';

function line(x1: number, y1: number, x2: number, y2: number, steps = 24): Stroke {
  return Array.from({ length: steps }, (_, i) => ({
    x: x1 + ((x2 - x1) * i) / (steps - 1),
    y: y1 + ((y2 - y1) * i) / (steps - 1),
  }));
}

function ring(cx: number, cy: number, rx: number, ry: number, steps = 40): Stroke {
  return Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
}

describe('the handwriting recogniser (ADR-119)', () => {
  beforeEach(() => localStorage.clear());

  it('resamples a stroke to an even count and normalises it into a unit box', () => {
    const stroke = line(10, 10, 90, 10, 5);
    expect(resample(stroke, 32)).toHaveLength(32);
    const cloud = normalise([line(10, 10, 90, 50)]);
    expect(Math.max(...cloud.map((p) => p.x))).toBeCloseTo(1, 5);
    expect(Math.min(...cloud.map((p) => p.x))).toBeCloseTo(0, 5);
  });

  it('an empty or single-point stroke is not a digit', () => {
    expect(recogniseDigit([])).toBeNull();
    expect(recogniseDigit([[{ x: 1, y: 1 }]])).toBeNull();
  });

  it('recognises a hand-drawn ring as 0 and a tall line as 1', () => {
    expect(recogniseDigit([ring(50, 50, 30, 42)])?.digit).toBe(0);
    expect(recogniseDigit([line(50, 5, 50, 95)])?.digit).toBe(1);
  });

  it('recognises two stacked rings as 8 and a bar with a diagonal as 7', () => {
    const eight = recogniseDigit([ring(50, 28, 24, 20), ring(50, 72, 27, 22)]);
    expect(eight?.digit).toBe(8);
    const seven = recogniseDigit([line(15, 8, 85, 8), line(85, 8, 40, 95)]);
    expect(seven?.digit).toBe(7);
  });

  it('refuses a stroke that is nothing like a digit instead of guessing', () => {
    const scribble: Stroke = Array.from({ length: 60 }, (_, i) => ({ x: 20 + (i % 7) * 9, y: 30 + Math.sin(i) * 25 }));
    const guess = recogniseDigit([scribble]);
    expect(guess === null || guess.confidence < 0.5).toBe(true);
  });

  it('a taught shape wins for that digit and is remembered per room', () => {
    const room = 'room-a';
    expect(loadTaught(room)).toHaveLength(0);
    // a very personal 3: two open arcs, drawn as the teacher writes them
    const myThree: Stroke[] = [
      [
        ...Array.from({ length: 20 }, (_, i) => ({ x: 30 + i * 2.2, y: 20 + Math.sin(i / 6) * 12 })),
        ...Array.from({ length: 20 }, (_, i) => ({ x: 72 - i * 1.2, y: 50 + i * 2.2 })),
      ],
    ];
    const before = recogniseDigit(myThree);
    learnDigit(room, 3, myThree);
    const taught = loadTaught(room);
    expect(taught).toHaveLength(1);
    expect(taught[0].digit).toBe(3);
    const after = recogniseDigit(myThree, [...BUILTIN_TEMPLATES, ...taught]);
    expect(after?.digit).toBe(3);
    expect(after!.confidence).toBeGreaterThanOrEqual(before?.confidence ?? 0);
    clearTaught(room);
    expect(loadTaught(room)).toHaveLength(0);
  });

  it('teaching the same digit twice replaces the earlier shape, not adds a third', () => {
    const room = 'room-b';
    learnDigit(room, 4, [line(60, 5, 20, 70)]);
    learnDigit(room, 4, [line(62, 6, 22, 72)]);
    expect(loadTaught(room)).toHaveLength(1);
  });

  it('an exact copy of a template is distance zero', () => {
    const template = BUILTIN_TEMPLATES[0];
    const cloud = normalise(template.strokes);
    expect(cloudDistance(cloud, cloud)).toBeCloseTo(0, 6);
  });

  it('prints the Bengali glyph for a digit', () => {
    expect(bnDigit(3)).toBe('৩');
    expect(bnDigit(9)).toBe('৯');
  });
});

describe('reading a digit off the board (ADR-119)', () => {
  beforeEach(() => localStorage.clear());

  it('replaces a ring stroke with the Bengali zero, and one undo brings the ink back', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    // a teacher writing a digit turns shape-snapping off, or a clean ring would become a circle object
    classroom.snapShapes = false;
    const stroke = classroom.chalk(ring(200, 200, 30, 42));
    expect(stroke).not.toBeNull();

    const read = classroom.readHandwriting(stroke!.id);
    expect(read).toEqual({ digit: 0, text: '০' });
    const texts = classroom.board.live().filter((obj) => obj.type === 'text');
    expect(texts).toHaveLength(1);
    expect(texts[0].text).toBe('০');
    expect(classroom.board.live().some((obj) => obj.id === stroke!.id)).toBe(false);

    classroom.board.undo();
    expect(classroom.board.live().some((obj) => obj.id === stroke!.id)).toBe(true);
    expect(classroom.board.live().filter((obj) => obj.type === 'text')).toHaveLength(0);
  });

  it('a Latin answer is available for an English board', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    classroom.snapShapes = false;
    const stroke = classroom.chalk(ring(300, 200, 40, 50));
    expect(classroom.readHandwriting(stroke!.id, { bengali: false })).toEqual({ digit: 0, text: '0' });
  });

  it('refuses a scribble and leaves the ink untouched', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    classroom.snapShapes = false;
    const scribble = Array.from({ length: 60 }, (_, i) => ({ x: 120 + (i % 7) * 30, y: 140 + Math.sin(i) * 70 }));
    const stroke = classroom.chalk(scribble);
    expect(classroom.readHandwriting(stroke!.id)).toBeNull();
    expect(classroom.board.live().some((obj) => obj.id === stroke!.id)).toBe(true);
  });

  it('a non-stroke object is not read', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    classroom.board.add({ type: 'text', text: 'আমরা জানি,' });
    const text = classroom.board.live()[0];
    expect(classroom.readHandwriting(text.id)).toBeNull();
    expect(classroom.teachHandwriting(text.id, 3)).toBe(false);
  });

  it('teaching a stroke makes the same hand read the same digit next time', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    classroom.room = 'room-teach';
    classroom.snapShapes = false;
    const mySeven = [...line(80, 90, 300, 90), ...line(300, 90, 160, 300)];
    const stroke = classroom.chalk(mySeven);
    expect(classroom.teachHandwriting(stroke!.id, 7)).toBe(true);
    const read = classroom.readHandwriting(stroke!.id);
    expect(read?.digit).toBe(7);
  });
});
