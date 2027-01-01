import { describe, expect, it } from 'vitest';
import { connectorBox, connectorEnds, edgePoint } from '../src/engine/connectors';
import { Board } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';

const at = (x: number, y: number, w = 200, h = 100) => ({ x, y, w, h });

describe('a connector between two boxes', () => {
  it('leaves the box on the edge that faces the other box, never from the centre', () => {
    const left = at(0, 0, 100, 100);
    const point = edgePoint(left, { x: 400, y: 50 });
    expect(point).toEqual({ x: 100, y: 50 });
    expect(edgePoint(left, { x: 50, y: 900 }).y).toBe(100);
  });

  it('runs flat between two boxes that sit side by side', () => {
    const box = connectorBox(at(0, 0, 100, 100), at(300, 0, 100, 100));
    expect(box.rotation).toBe(0);
    expect(box.w).toBe(200);
    const ends = connectorEnds(box);
    expect(ends.from.x).toBeCloseTo(100, 0);
    expect(ends.to.x).toBeCloseTo(300, 0);
    expect(ends.from.y).toBeCloseTo(50, 0);
  });

  it('stands upright between two boxes stacked one above the other', () => {
    const box = connectorBox(at(0, 0, 100, 100), at(0, 400, 100, 100));
    expect(box.rotation).toBe(90);
    const ends = connectorEnds(box);
    expect(ends.from.y).toBeCloseTo(100, 0);
    expect(ends.to.y).toBeCloseTo(400, 0);
  });
});

describe('connectors on the board', () => {
  const two = () => {
    const board = new Board();
    const a = board.add({ type: 'text', text: 'A', x: 40, y: 100, w: 200, h: 100 });
    const b = board.add({ type: 'text', text: 'B', x: 500, y: 100, w: 200, h: 100 });
    return { board, a, b };
  };

  it('creates an arrow that remembers both ends', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id)!;
    expect(arrow.shape).toBe('arrow');
    expect(arrow.connector).toEqual({ from: a.id, to: b.id });
    expect(arrow.geometry.rotation).toBe(0);
  });

  it('refuses to join an object to itself or to something that is gone', () => {
    const { board, a } = two();
    expect(board.connectObjects(a.id, a.id)).toBeNull();
    expect(board.connectObjects(a.id, 'nope')).toBeNull();
  });

  it('follows a box that moves, and one undo puts both back', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id)!;
    const before = { ...arrow.geometry };

    board.moveBy(a.id, 0, 300);
    const moved = board.live().find((object) => object.id === arrow.id)!;
    expect(moved.geometry.rotation).not.toBe(0);
    expect(moved.geometry.y).not.toBe(before.y);

    expect(board.undo()).toBe(true);
    const restored = board.live().find((object) => object.id === arrow.id)!;
    const restoredA = board.live().find((object) => object.id === a.id)!;
    expect(restoredA.geometry.y).toBe(100);
    expect(restored.geometry.rotation).toBe(before.rotation);
    expect(restored.geometry.y).toBe(before.y);
  });

  it('an erased end leaves the arrow where it was drawn, as a plain arrow', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id)!;
    const drawn = { ...arrow.geometry };
    board.eraseIds([b.id]);
    const kept = board.live().find((object) => object.id === arrow.id)!;
    expect(kept.connector).toBeNull();
    expect(kept.geometry).toEqual(drawn);
  });

  it('the teacher joins a selection of exactly two, and anything else is refused', () => {
    const classroom = new Classroom();
    const a = classroom.board.add({ type: 'text', text: 'A', x: 40, y: 100, w: 200, h: 100 });
    const b = classroom.board.add({ type: 'text', text: 'B', x: 500, y: 100, w: 200, h: 100 });
    expect(classroom.connectSelection().ok).toBe(false);

    classroom.select([a.id, b.id]);
    expect(classroom.connectSelection().ok).toBe(true);
    const arrows = classroom.board.live().filter((object) => object.connector);
    expect(arrows).toHaveLength(1);
    expect(arrows[0].connector).toEqual({ from: a.id, to: b.id });
  });

  it('the control is on the object tools', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const tools = fs.readFileSync('src/components/ObjectTools.tsx', 'utf8');
    expect(tools).toContain('জোড়ো · Connect');
  });
});
