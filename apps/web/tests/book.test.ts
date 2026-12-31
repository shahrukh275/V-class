// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { Stage } from '../src/components/Stage';
import { Board } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';
import type { BoardObject } from '../src/engine/types';

const PAGE = 'data:image/jpeg;base64,AAAA';

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});

function addBook(board: Board, dock: 'left' | 'right' | 'top' | 'bottom' | 'free', x = 40, y = 40): BoardObject {
  return board.add({
    type: 'book',
    book: { kind: 'pdf', title: 'lesson', pages: [PAGE, PAGE], page: 0, dock, auto: false },
    x,
    y,
    w: 560,
    h: 620,
  });
}

describe('a book parks on one side and writing stays on the other', () => {
  it('writes to the free right column when the book is on the left', () => {
    const board = new Board();
    const book = addBook(board, 'left');
    const spot = board.writingSpot(360);
    expect(spot.x).toBeGreaterThanOrEqual(book.geometry.x + book.geometry.w);
    expect(spot.y).toBeGreaterThanOrEqual(40);
    const line = board.add({ type: 'text', text: 'আমরা জানি' });
    expect(line.geometry.x).toBe(spot.x);
    expect(line.geometry.y).toBe(spot.y);
  });

  it('writes to the free left column when the book is on the right', () => {
    const board = new Board();
    const book = addBook(board, 'right', 680, 40);
    const spot = board.writingSpot(360);
    expect(spot.x).toBe(40);
    expect(spot.x + 360).toBeLessThanOrEqual(book.geometry.x);
  });

  it('writes below a top book and above a bottom book', () => {
    const top = new Board();
    const topBook = addBook(top, 'top');
    expect(top.writingSpot(360).y).toBeGreaterThanOrEqual(topBook.geometry.y + topBook.geometry.h);

    const bottom = new Board();
    addBook(bottom, 'bottom', 40, 360);
    const spot = bottom.writingSpot(360);
    expect(spot.x).toBe(40);
    expect(spot.y).toBeLessThan(360);
  });

  it('reads the side from a freely dragged book', () => {
    const left = new Board();
    addBook(left, 'free', 60, 40);
    expect(left.writingSpot(360).x).toBeGreaterThanOrEqual(620);

    const right = new Board();
    addBook(right, 'free', 900, 40);
    expect(right.writingSpot(360).x).toBe(40);
  });

  it('moves a wide definition below the book instead of under it', () => {
    const board = new Board();
    const book = addBook(board, 'left');
    const spot = board.writingSpot(1000);
    expect(spot.y).toBeGreaterThanOrEqual(book.geometry.y + book.geometry.h);
  });
});

describe('Classroom owns one animated book', () => {
  it('adds pages, turns them, wraps and remembers auto', () => {
    const c = new Classroom();
    const made = c.addBook('pdf', 'পাঠ ১', [PAGE, PAGE], 'right');
    expect(made).not.toBeInstanceOf(Error);
    expect(c.book?.pages.length).toBe(2);
    expect(c.bookDock).toBe('right');

    expect(c.bookNext()).toBe(true);
    expect(c.book?.page).toBe(1);
    expect(c.bookNext()).toBe(true);
    expect(c.book?.page).toBe(0);
    expect(c.bookPrev()).toBe(true);
    expect(c.book?.page).toBe(1);

    expect(c.toggleBookAuto()).toBe(true);
    expect(c.book?.auto).toBe(true);
    c.dockBook('left');
    const bookObject = c.board.activeBook();
    expect(bookObject?.geometry.x).toBe(40);
    expect(c.bookDock).toBe('left');
  });


  it('opens a new document in the middle and keeps writing below it', () => {
    const c = new Classroom();
    const made = c.addBook('docx', 'নোট', [PAGE, PAGE]);
    expect(made).not.toBeInstanceOf(Error);
    expect(c.bookDock).toBe('center');
    const book = c.board.activeBook();
    if (!book) throw new Error('the document did not open');
    expect(book.geometry.x).toBeGreaterThan(40);
    expect(book.geometry.x + book.geometry.w).toBeLessThan(1280);
    const spot = c.board.writingSpot(360);
    expect(spot.y).toBeGreaterThan(book.geometry.y + book.geometry.h);
  });

  it('replaces the document instead of stacking a second book', () => {
    const c = new Classroom();
    const first = c.addBook('pdf', 'one', [PAGE]);
    const second = c.addBook('pptx', 'two', [PAGE, PAGE]);
    expect(first).not.toBeInstanceOf(Error);
    expect(second).not.toBeInstanceOf(Error);
    expect(c.board.live().filter((o) => o.type === 'book').length).toBe(1);
    expect(c.book?.kind).toBe('pptx');
    expect(c.book?.pages.length).toBe(2);
    expect(c.book?.page).toBe(0);
  });

  it('refuses a remote image or an empty book', () => {
    const c = new Classroom();
    expect(c.addBook('pdf', 'remote', ['https://example.com/a.png'])).toBeInstanceOf(Error);
    expect(c.addBook('pdf', 'empty', [])).toBeInstanceOf(Error);
    expect(c.book).toBeNull();
  });

  it('renders the current page and its number on the stage', () => {
    const c = new Classroom();
    c.addBook('pptx', 'slides', [PAGE, PAGE]);
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root?.render(createElement(Stage, { classroom: c, interactive: false })));
    expect(host.querySelector('[data-book="pptx-1"]')).not.toBeNull();
    expect(host.textContent).toContain('1 / 2');
  });

  it('survives a save and load', () => {
    const c = new Classroom();
    c.addBook('pdf', 'সেভ', [PAGE, PAGE]);
    c.bookNext();
    const restored = new Classroom();
    restored.load(c.snapshot());
    expect(restored.book?.title).toBe('সেভ');
    expect(restored.book?.page).toBe(1);
    expect(restored.book?.pages.length).toBe(2);
  });
});
