import { describe, expect, it } from 'vitest';
import { Board } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../src/engine/types';

const place = (c: Classroom, text: string, x: number, y: number) =>
  c.board.add({ type: 'text', text, x, y, w: 200, h: 46 });

describe('moving several lines as one block', () => {
  it('moves every chosen line by the same delta and leaves the rest alone', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'one', x: 100, y: 100, w: 200, h: 46 });
    const c = b.add({ type: 'text', text: 'two', x: 100, y: 200, w: 200, h: 46 });
    const keep = b.add({ type: 'text', text: 'three', x: 100, y: 300, w: 200, h: 46 });

    const moved = b.moveMany([a.id, c.id], 60, 40);
    expect(moved).toHaveLength(2);
    expect(b.live().find((o) => o.id === a.id)?.geometry).toMatchObject({ x: 160, y: 140 });
    expect(b.live().find((o) => o.id === c.id)?.geometry).toMatchObject({ x: 160, y: 240 });
    expect(b.live().find((o) => o.id === keep.id)?.geometry).toMatchObject({ x: 100, y: 300 });
  });

  it('clamps the block at the board edge instead of tearing it apart', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'one', x: 40, y: 100, w: 200, h: 46 });
    const c = b.add({ type: 'text', text: 'two', x: 400, y: 100, w: 200, h: 46 });
    b.moveMany([a.id, c.id], -500, 0);
    expect(b.live().find((o) => o.id === a.id)?.geometry.x).toBe(0);
    expect(b.live().find((o) => o.id === c.id)?.geometry.x).toBe(360);
  });

  it('refuses the whole block when one chosen line is locked', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'one', x: 100, y: 100, w: 200, h: 46 });
    const c = b.add({ type: 'text', text: 'two', x: 100, y: 200, w: 200, h: 46 });
    b.update(c.id, { locked: true });
    expect(b.moveMany([a.id, c.id], 40, 0)).toEqual([]);
    expect(b.live().find((o) => o.id === a.id)?.geometry.x).toBe(100);
  });
});

describe('the teacher view drags a selected block', () => {
  it('moves the whole selection when one selected line is dragged', () => {
    const c = new Classroom();
    const a = place(c, 'one', 100, 100);
    const b = place(c, 'two', 100, 200);
    c.select([a.id, b.id]);

    expect(c.moveObject(a.id, 30, 20)).toBe(true);
    const live = c.board.live();
    expect(live.find((o) => o.id === a.id)?.geometry).toMatchObject({ x: 130, y: 120 });
    expect(live.find((o) => o.id === b.id)?.geometry).toMatchObject({ x: 130, y: 220 });
  });

  it('leaves a selection out of it when the dragged line was not selected', () => {
    const c = new Classroom();
    const a = place(c, 'one', 100, 100);
    const b = place(c, 'two', 100, 200);
    c.select([a.id]);

    expect(c.moveObject(b.id, 30, 0)).toBe(true);
    const live = c.board.live();
    expect(live.find((o) => o.id === a.id)?.geometry.x).toBe(100);
    expect(live.find((o) => o.id === b.id)?.geometry.x).toBe(130);
  });

  it('treats one drag as one undo step, not one per pointer frame', () => {
    const c = new Classroom();
    const a = place(c, 'one', 100, 100);
    const b = place(c, 'two', 100, 200);
    c.select([a.id, b.id]);

    c.beginMove();
    for (let i = 0; i < 8; i += 1) c.dragObject(a.id, 10, 5);
    c.endMove();
    const live = c.board.live();
    expect(live.find((o) => o.id === a.id)?.geometry).toMatchObject({ x: 180, y: 140 });
    expect(live.find((o) => o.id === b.id)?.geometry).toMatchObject({ x: 180, y: 240 });

    expect(c.board.undo()).toBe(true);
    const back = c.board.live();
    expect(back.find((o) => o.id === a.id)?.geometry).toMatchObject({ x: 100, y: 100 });
    expect(back.find((o) => o.id === b.id)?.geometry).toMatchObject({ x: 100, y: 200 });
  });

  it('nudges the selection by a fixed step in one undo step', () => {
    const c = new Classroom();
    const a = place(c, 'one', 100, 100);
    const b = place(c, 'two', 300, 300);
    c.select([a.id, b.id]);

    expect(c.nudgeSelection(40, -40)).toBe(2);
    expect(c.board.live().find((o) => o.id === a.id)?.geometry).toMatchObject({ x: 140, y: 60 });
    expect(c.board.undo()).toBe(true);
    expect(c.board.live().find((o) => o.id === b.id)?.geometry).toMatchObject({ x: 300, y: 300 });
  });

  it('puts the chosen block at the tapped point, keeping every line together', () => {
    const c = new Classroom();
    const a = place(c, 'one', 100, 100);
    const b = place(c, 'two', 300, 300);
    c.select([a.id, b.id]);

    expect(c.placeSelectionAt(800, 500)).toBe(false);
    expect(c.beginMoveSelection()).toBe(true);
    expect(c.placingSelection).toBe(true);
    expect(c.placeSelectionAt(800, 500)).toBe(true);
    expect(c.placingSelection).toBe(false);
    const live = c.board.live();
    expect(live.find((o) => o.id === a.id)?.geometry).toMatchObject({ x: 600, y: 377 });
    expect(live.find((o) => o.id === b.id)?.geometry).toMatchObject({ x: 800, y: 577 });

    expect(c.board.undo()).toBe(true);
    const back = c.board.live();
    expect(back.find((o) => o.id === a.id)?.geometry).toMatchObject({ x: 100, y: 100 });
    expect(back.find((o) => o.id === b.id)?.geometry).toMatchObject({ x: 300, y: 300 });
  });

  it('can cancel a move without touching the board', () => {
    const c = new Classroom();
    const a = place(c, 'one', 100, 100);
    c.select([a.id]);
    expect(c.beginMoveSelection()).toBe(true);
    c.cancelMoveSelection();
    expect(c.placingSelection).toBe(false);
    expect(c.placeSelectionAt(700, 500)).toBe(false);
    expect(c.board.live()[0].geometry).toMatchObject({ x: 100, y: 100 });
  });

  it('a tool change cancels the pending move', () => {
    const c = new Classroom();
    const a = place(c, 'one', 100, 100);
    c.select([a.id]);
    expect(c.beginMoveSelection()).toBe(true);
    c.setTool('chalk');
    expect(c.placingSelection).toBe(false);
    expect(c.placeSelectionAt(700, 500)).toBe(false);
  });

  it('does not start a move with nothing chosen', () => {
    const c = new Classroom();
    expect(c.beginMoveSelection()).toBe(false);
  });

  it('keeps a block inside the board when nudged at the edge', () => {
    const c = new Classroom();
    const a = place(c, 'one', 0, 0);
    c.select([a.id]);
    c.nudgeSelection(-40, -40);
    expect(c.board.live()[0].geometry).toMatchObject({ x: 0, y: 0 });
    expect(BOARD_WIDTH).toBeGreaterThan(0);
    expect(BOARD_HEIGHT).toBeGreaterThan(0);
  });
});
