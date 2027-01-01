import { describe, expect, it } from 'vitest';
import { Board } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';
import type { Pt } from '../src/engine/shape-recognize';

const straight = (): Pt[] => Array.from({ length: 30 }, (_, i) => ({ x: 120 + i * 8, y: 300 + i * 2 }));
const ring = (): Pt[] =>
  Array.from({ length: 60 }, (_, i) => {
    const angle = (i / 59) * Math.PI * 2;
    return { x: 400 + Math.cos(angle) * 120, y: 400 + Math.sin(angle) * 120 };
  });
const squiggle = (): Pt[] =>
  Array.from({ length: 40 }, (_, i) => ({ x: 100 + i * 10, y: 300 + Math.sin(i / 2) * 70 }));

const live = (board: Board) => board.live();

describe('a stroke the pen meant as a shape is straightened, and undo gives the hand back', () => {
  it('turns a ring into a circle when snapping is on', () => {
    const board = new Board();
    const obj = board.addStroke(ring(), 6, '#fff', true);
    expect(obj?.type).toBe('shape');
    expect(obj?.shape).toBe('circle');
    expect(live(board).filter((o) => o.type === 'stroke')).toHaveLength(0);
  });

  it('keeps the chalk exactly as drawn when snapping is off', () => {
    const board = new Board();
    const obj = board.addStroke(ring(), 6, '#fff', false);
    expect(obj?.type).toBe('stroke');
    expect(live(board)).toHaveLength(1);
  });

  it('leaves an ambiguous squiggle alone even with snapping on', () => {
    const board = new Board();
    const obj = board.addStroke(squiggle(), 6, '#fff', true);
    expect(obj?.type).toBe('stroke');
  });

  it('one undo returns the teacher own hand, not an empty board', () => {
    const board = new Board();
    board.addStroke(straight(), 6, '#fff', true);
    expect(live(board).map((o) => o.type)).toEqual(['shape']);
    board.undo();
    expect(live(board).map((o) => o.type)).toEqual(['stroke']);
    board.undo();
    expect(live(board)).toHaveLength(0);
  });

  it('a square drawn by hand snaps to a square, not a rectangle', () => {
    const board = new Board();
    const side: Pt[] = [];
    for (let x = 100; x <= 300; x += 10) side.push({ x, y: 100 });
    for (let y = 110; y <= 300; y += 10) side.push({ x: 300, y });
    for (let x = 290; x >= 100; x -= 10) side.push({ x, y: 300 });
    for (let y = 290; y >= 110; y -= 10) side.push({ x: 100, y });
    const obj = board.addStroke(side, 6, '#fff', true);
    expect(obj?.shape).toBe('square');
  });
});

describe('the classroom remembers the teacher choice', () => {
  it('snaps chalk by default and keeps the highlighter raw', () => {
    const classroom = new Classroom();
    expect(classroom.snapShapes).toBe(true);
    expect(classroom.chalk(ring())?.type).toBe('shape');
    expect(classroom.highlight(ring())?.type).toBe('stroke');
  });

  it('turning it off leaves chalk alone, and the choice survives a snapshot', () => {
    const classroom = new Classroom();
    classroom.setSnapShapes(false);
    expect(classroom.chalk(ring())?.type).toBe('stroke');
    const saved = classroom.snapshot();
    expect(saved.snapShapes).toBe(false);
    const restored = new Classroom();
    restored.load(saved);
    expect(restored.snapShapes).toBe(false);
  });
});
