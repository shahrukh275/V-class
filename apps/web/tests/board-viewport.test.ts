import { describe, expect, it } from 'vitest';
import { Board, boardView, objectsInView, viewDelta, viewPoint } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../src/engine/types';

describe('the zoomed board viewport', () => {
  it('maps the stage edges to the visible board rectangle at every zoom', () => {
    const box = { width: 800, height: 450 };
    const plain = viewPoint(box, 400, 225, 0, 0, boardView(0, 1));
    expect(plain).toEqual({ x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 });
    const zoomed = viewPoint(box, 400, 225, 0, 0, boardView(0, 2));
    expect(zoomed).toEqual({ x: BOARD_WIDTH / 4, y: BOARD_HEIGHT / 4 });
    expect(viewPoint(box, 800, 450, 0, 0, boardView(0, 2))).toEqual({ x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 });
  });

  it('keeps the point under the cursor while zooming in and out', () => {
    const board = new Board();
    board.add({ type: 'text', text: 'anchor', x: 900, y: 500, w: 200, h: 46 });
    const before = board.view;
    const anchorX = before.x + 0.75 * before.w;
    const anchorY = before.y + 0.6 * before.h;
    board.zoomAt(2, 0.75, 0.6);
    const after = board.view;
    expect(after.zoom).toBe(2);
    expect(after.x + 0.75 * after.w).toBeCloseTo(anchorX, 5);
    expect(after.y + 0.6 * after.h).toBeCloseTo(anchorY, 5);
  });

  it('clamps panning to the board and scroll to the written page', () => {
    const board = new Board();
    board.add({ type: 'text', text: 'line', x: 40, y: 120, w: 300, h: 46 });
    board.zoomAt(2);
    board.panBy(10000, 10000);
    expect(board.panX).toBeLessThanOrEqual(BOARD_WIDTH - board.viewWidth);
    expect(board.scroll).toBeLessThanOrEqual(board.maxScroll());
    board.panBy(-10000, -10000);
    expect(board.panX).toBeGreaterThanOrEqual(0);
    expect(board.scroll).toBeGreaterThanOrEqual(0);
  });

  it('shows a smaller part of the board when zoomed in', () => {
    const board = new Board();
    for (let i = 0; i < 20; i += 1) {
      board.add({ type: 'text', text: `line ${i}`, x: 40, y: 40 + i * 80, w: 300, h: 46 });
    }
    board.zoomAt(2);
    const zoomed = objectsInView(board.live(), board.view);
    board.resetView();
    const whole = objectsInView(board.live(), board.view);
    expect(zoomed.length).toBeLessThan(whole.length);
  });

  it('keeps 100 % scroll behaviour and restores the view from a class snapshot', () => {
    const c = new Classroom();
    c.board.add({ type: 'text', text: 'one', x: 40, y: 40, w: 300, h: 46 });
    c.setBoardZoom(2);
    c.panBoardBy(100, 0);
    const saved = c.snapshot();
    expect(saved.zoom).toBe(2);
    const restored = new Classroom();
    restored.load(saved);
    expect(restored.boardZoom).toBe(2);
    expect(restored.board.panX).toBe(c.board.panX);
    restored.resetBoardView();
    expect(restored.boardZoom).toBe(1);
    expect(restored.board.panX).toBe(0);
  });

  it('converts a screen drag with the zoomed scale', () => {
    const box = { width: 640, height: 360 };
    const atOne = viewDelta(box, 64, 36, boardView(0, 1));
    const atTwo = viewDelta(box, 64, 36, boardView(0, 2));
    expect(atOne).toEqual({ dx: 128, dy: 72 });
    expect(atTwo).toEqual({ dx: 64, dy: 36 });
  });
});
