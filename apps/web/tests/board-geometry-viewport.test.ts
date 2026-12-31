// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { BoardLayer } from '../src/components/BoardLayer';
import { Board, visibleObjects } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';
import { solveEllipse, solveHyperbola, solveParabola, solveSquare } from '../src/engine/geometry';

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(element: ReturnType<typeof createElement>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(element));
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('measured geometry the teacher can draw from the toolbar', () => {
  it('draws a square with four equal sides', () => {
    const square = solveSquare(5, 'cm');
    expect(square.kind).toBe('square');
    expect(square.sideLabels).toEqual(['5 cm', '5 cm', '5 cm', '5 cm']);
    const lengths = square.points.map((p, i) => {
      const q = square.points[(i + 1) % square.points.length];
      return Math.hypot(q.x - p.x, q.y - p.y);
    });
    expect(new Set(lengths.map((n) => Math.round(n * 100))).size).toBe(1);
  });

  it('samples a parabola once and stores the points, not a function', () => {
    const parabola = solveParabola([1], 'cm');
    expect(parabola.kind).toBe('parabola');
    expect(parabola.curves).toHaveLength(1);
    expect(parabola.curves![0].length).toBe(121);
    expect(parabola.caption).toContain('x²');
    const ys = parabola.curves![0].map((p) => p.y);
    expect(Math.max(...ys)).toBeGreaterThan(Math.min(...ys));
    // SVG y grows downward, so an upward-opening parabola has its vertex at the larger y
    expect(ys[60]).toBeGreaterThan(Math.max(ys[0], ys[120]));
  });

  it('starts a new figure below the written page instead of on top of it', () => {
    const c = new Classroom();
    const first = c.apply({ kind: 'DRAW_FIGURE', figureKind: 'square', sizes: [4], unit: '' });
    expect(first.ok).toBe(true);
    const square = c.board.live()[0];
    c.apply({ kind: 'DRAW_FIGURE', figureKind: 'parabola', sizes: [1], unit: '' });
    const parabola = c.board.live()[1];
    expect(parabola.geometry.y).toBeGreaterThanOrEqual(square.geometry.y + square.geometry.h);
    expect(parabola.geometry.x).toBe(40);
  });

  it('draws both branches of a hyperbola and an ellipse', () => {
    const hyperbola = solveHyperbola([1, 1]);
    expect(hyperbola.curves).toHaveLength(2);
    expect(hyperbola.curves![0].some((p) => p.x > 200)).toBe(true);
    expect(hyperbola.curves![1].some((p) => p.x < 200)).toBe(true);
    expect(hyperbola.caption).toContain('−');
    const ellipse = solveEllipse([3, 2]);
    expect(ellipse.curves).toHaveLength(1);
    expect(ellipse.caption).toContain('+');
  });

  it('draws each figure through the classroom action and keeps one undo step', () => {
    const c = new Classroom();
    const before = c.board.live().length;
    expect(c.apply({ kind: 'DRAW_FIGURE', figureKind: 'square', sizes: [4], unit: 'cm' }).ok).toBe(true);
    expect(c.apply({ kind: 'DRAW_FIGURE', figureKind: 'parabola', sizes: [1], unit: '' }).ok).toBe(true);
    expect(c.apply({ kind: 'DRAW_FIGURE', figureKind: 'hyperbola', sizes: [1, 1], unit: '' }).ok).toBe(true);
    expect(c.board.live().length).toBe(before + 3);
    c.apply({ kind: 'UNDO' });
    expect(c.board.live().length).toBe(before + 2);
  });
});

describe('a table is one movable block', () => {
  it('moves every cell together and one undo puts it back', () => {
    const b = new Board();
    const table = b.add({
      type: 'table',
      table: { rows: 3, cols: 3, cells: ['1', '2', '3', '', '', '', '', '', ''], header: true },
      x: 100,
      y: 100,
      w: 300,
      h: 180,
    });
    const moved = b.moveMany([table.id], 60, 80);
    expect(moved[0].geometry.x).toBe(160);
    expect(moved[0].geometry.y).toBe(180);
    expect(b.undo()).toBe(true);
    expect(b.live().find((o) => o.id === table.id)?.geometry.x).toBe(100);
  });

  it('duplicates the table without sharing its cells', () => {
    const b = new Board();
    const table = b.add({
      type: 'table',
      table: { rows: 2, cols: 2, cells: ['a', 'b', 'c', 'd'], header: false },
      x: 100,
      y: 100,
      w: 240,
      h: 140,
    });
    const copy = b.duplicate(table.id)!;
    copy.table!.cells[0] = 'changed';
    expect(table.table!.cells[0]).toBe('a');
  });

  it('renders the grid and the cell text in the board layer', () => {
    const c = new Classroom();
    const table = c.addTable(3, 3);
    const box = render(
      createElement(BoardLayer, { objects: c.board.live(), selected: [table.id], interactive: true }),
    );
    expect(box.querySelector('[data-table="3x3"]')).toBeTruthy();
    expect(box.textContent).toContain('1');
    expect(box.textContent).toContain('3');
  });
});

describe('the board window scrolls to the writing above and below', () => {
  it('clamps scrolling to the written page and shows the right lines', () => {
    const b = new Board();
    const first = b.add({ type: 'text', text: 'first', x: 80, y: 80, w: 300, h: 46 });
    b.add({ type: 'text', text: 'middle', x: 80, y: 1000, w: 300, h: 46 });
    const last = b.add({ type: 'text', text: 'last', x: 80, y: 1600, w: 300, h: 46 });
    expect(b.maxScroll()).toBe(1600 + 46 - 720);
    expect(b.scrollTo(99999)).toBe(926);
    expect(b.scrollTo(-50)).toBe(0);
    expect(visibleObjects(b.live(), 0).map((o) => o.id)).toEqual([first.id]);
    const atBottom = visibleObjects(b.live(), 926).map((o) => o.id);
    expect(atBottom).toContain(last.id);
    expect(atBottom).not.toContain(first.id);
  });

  it('lets the toolbar move the window and reports the position', () => {
    const c = new Classroom();
    for (let i = 0; i < 20; i += 1) {
      c.board.add({ type: 'text', text: `line ${i}`, x: 80, y: 80 + i * 90, w: 300, h: 46 });
    }
    expect(c.maxBoardScroll).toBeGreaterThan(0);
    c.scrollBoardTo(0);
    c.scrollBoardBy(300);
    expect(c.boardScroll).toBe(300);
    c.scrollBoardTo(99999);
    expect(c.boardScroll).toBe(c.maxBoardScroll);
    c.scrollBoardTo(0);
    expect(c.boardScroll).toBe(0);
  });
});

describe('the teacher chooses where the next line is written', () => {
  it('places the block at the tapped point, not below the last line', () => {
    const c = new Classroom();
    c.board.add({ type: 'text', text: 'old line', x: 80, y: 80, w: 300, h: 46 });
    c.beginWriteHere();
    expect(c.placingWriteAt).toBe(true);
    expect(c.placeWriteHere(420, 260)).toBe(true);
    expect(c.writeAt).toEqual({ x: 420, y: 260 });
    c.apply({ kind: 'WRITING_START' });
    c.apply({ kind: 'DICTATE', text: 'alpha' });
    const line = c.board.live().find((o) => o.text === 'alpha')!;
    expect(line.geometry.x).toBe(420);
    expect(line.geometry.y).toBe(260);
  });

  it('moves the caret below the block after a second dictated line', () => {
    const c = new Classroom();
    c.beginWriteHere();
    c.placeWriteHere(300, 200);
    c.apply({ kind: 'WRITING_START' });
    c.apply({ kind: 'DICTATE', text: 'one' });
    c.apply({ kind: 'DICTATE', text: 'two' });
    const block = c.board.live().find((o) => o.type === 'text')!;
    expect(block.text).toBe('one\ntwo');
    expect(c.writeAt!.y).toBeGreaterThan(200);
    expect(c.writeAt!.x).toBe(300);
  });
});

describe('a figure placed at the edge stays on the board', () => {
  it('clamps a 520-wide figure instead of drawing half of it off the page', () => {
    const c = new Classroom();
    const figure = c.drawFigure('square', [4], 'cm', { x: 1270, y: 120 }) as { geometry: { x: number; w: number } };
    expect(figure.geometry.w).toBe(520);
    expect(figure.geometry.x).toBeLessThanOrEqual(1280 - 520 - 20);
  });

  it('clamps a table and a shape too', () => {
    const c = new Classroom();
    const table = c.addTable(3, 3, { x: 1270, y: 120 });
    expect(table.geometry.x + table.geometry.w).toBeLessThanOrEqual(1260);
    const shape = c.drawShape('line', 'line', { x: 1270, y: 120 });
    expect(shape.geometry.x + shape.geometry.w).toBeLessThanOrEqual(1260);
  });
});
