import { describe, expect, it } from 'vitest';
import { addBreak, cleanBreaks, movePagePlan, pageAt, pagesOf, removeBreak, swapPages } from '../src/engine/pages';
import { Classroom } from '../src/engine/classroom';

const box = (y: number, h = 40) => ({ geometry: { y, h } });

describe('pages over a scrolling board', () => {
  it('keeps only real, positive, whole break lines, sorted and once each', () => {
    expect(cleanBreaks([720, 0, -5, 300.4, 'x', null, 720])).toEqual([300, 720]);
    expect(cleanBreaks(undefined)).toEqual([]);
    expect(cleanBreaks('nope' as unknown)).toEqual([]);
  });

  it('counts what each page holds, the last page running to the end of the writing', () => {
    const pages = pagesOf([box(20), box(300), box(900)], [720], 1200);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toMatchObject({ index: 0, from: 0, to: 720, count: 2 });
    expect(pages[1]).toMatchObject({ index: 1, from: 720, to: 1200, count: 1 });
  });

  it('ignores a seam that sits past the end of the writing', () => {
    expect(pagesOf([box(20)], [720, 4000], 1000)).toHaveLength(2);
    expect(pageAt([4000], 1000, 800)).toBe(0);
    expect(pageAt([], 1000, 800)).toBe(0);
    expect(pageAt([], 1000, 1200)).toBe(-1);
  });

  it('cuts and drops a seam without touching the board', () => {
    expect(addBreak([720], 300)).toEqual([300, 720]);
    expect(addBreak([720], 720)).toEqual([720]);
    expect(addBreak([], -10)).toEqual([]);
    expect(removeBreak([300, 720], 0)).toEqual([720]);
    expect(removeBreak([300], 9)).toEqual([300]);
  });

  it('swaps two pages by moving both blocks, and keeps the seams in order', () => {
    // page one 0..400 (one block at 100), page two 400..900 (one block at 500), page three 900..1200
    const plan = swapPages([400, 900], 0, 1200);
    expect(plan).not.toBeNull();
    expect(plan!.shift(100)).toBe(500);
    expect(plan!.shift(500)).toBe(-400);
    expect(plan!.shift(1000)).toBe(0);
    expect(plan!.breaks).toEqual([500, 1000]);
  });

  it('refuses a swap that has nothing under it to trade with', () => {
    expect(swapPages([], 0, 1200)).toBeNull();
    expect(swapPages([400], 5, 1200)).toBeNull();
  });

  it('moves a page past two neighbours and keeps every block where its page now starts', () => {
    // page one 0..400, page two 400..900, page three 900..1200 — page one goes to the bottom
    const plan = movePagePlan([400, 900], 0, 2, 1200);
    expect(plan).not.toBeNull();
    expect(plan!.breaks).toEqual([500, 800]);
    expect(plan!.shift(100)).toBe(800);
    expect(plan!.shift(500)).toBe(-400);
    expect(plan!.shift(1000)).toBe(-400);
    expect(plan!.shift(1500)).toBe(0);
  });

  it('refuses a page move to the slot it is already in, or off either end', () => {
    expect(movePagePlan([400], 0, 0, 1200)).toBeNull();
    expect(movePagePlan([400], 0, 4, 1200)).toBeNull();
    expect(movePagePlan([400], -1, 0, 1200)).toBeNull();
    expect(movePagePlan([], 1, 0, 1200)).toBeNull();
  });
});

describe('the sorter on a real classroom', () => {
  const fresh = () => {
    const classroom = new Classroom();
    classroom.board.add({ type: 'text', text: 'প্রথম লাইন', x: 80, y: 100, w: 600, h: 48 });
    classroom.board.add({ type: 'text', text: 'দ্বিতীয় লাইন', x: 80, y: 900, w: 600, h: 48 });
    // a third block keeps the writing taller than one screen, so page two really is reachable
    classroom.board.add({ type: 'text', text: 'তৃতীয় লাইন', x: 80, y: 1600, w: 600, h: 48 });
    return classroom;
  };

  it('a seam is saved with the class and comes back on load', () => {
    const classroom = fresh();
    classroom.addPageBreak(720);
    expect(classroom.pageBreaks).toEqual([720]);
    expect(classroom.pages()).toHaveLength(2);

    const reloaded = new Classroom();
    reloaded.load(JSON.parse(JSON.stringify(classroom.snapshot())));
    expect(reloaded.pageBreaks).toEqual([720]);
    expect(reloaded.pages().map((page) => page.count)).toEqual([1, 2]);
  });

  it('rubbish in an old file is dropped instead of crashing the sorter', () => {
    const snapshot = JSON.parse(JSON.stringify(fresh().snapshot()));
    snapshot.pageBreaks = ['x', -4, 700.2, 700.3];
    const classroom = new Classroom();
    classroom.load(snapshot);
    expect(classroom.pageBreaks).toEqual([700]);
  });

  it('moving a page puts it above its neighbour and one undo puts everything back', () => {
    const classroom = fresh();
    classroom.addPageBreak(720);
    const before = classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }));

    expect(classroom.movePageUp(0)).toBe(true);
    const after = classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }));
    const first = after.find((object) => object.id === before[0].id)!;
    const second = after.find((object) => object.id === before[1].id)!;
    expect(first.y).toBeGreaterThan(second.y);

    expect(classroom.board.undo()).toBe(true);
    expect(classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }))).toEqual(before);
  });

  it('cuts a new page at the end of the writing when no place is given', () => {
    const classroom = fresh();
    const line = classroom.addPageBreak();
    expect(line).toBe(1660);
    expect(classroom.pages().map((page) => page.count)).toEqual([3, 0]);
  });

  it('drags a page onto another row, and one undo puts the blocks and the seams back', () => {
    const classroom = fresh();
    classroom.addPageBreak(720);
    const before = classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }));

    expect(classroom.movePage(0, 1)).toBe(true);
    expect(classroom.pageBreaks).toEqual([928]);
    const after = classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }));
    const first = after.find((object) => object.id === before[0].id)!;
    expect(first.y).toBe(1028);

    expect(classroom.apply({ kind: 'UNDO' }).ok).toBe(true);
    expect(classroom.pageBreaks).toEqual([720]);
    expect(classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }))).toEqual(before);
  });

  it('deletes a page with its seams, and undo brings the page back whole', () => {
    const classroom = fresh();
    classroom.addPageBreak(720);
    classroom.addPageBreak(1250);
    const before = classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }));
    expect(classroom.pages().map((page) => page.count)).toEqual([1, 1, 1]);

    expect(classroom.deletePage(1)).toBe(true);
    expect(classroom.pageBreaks).toEqual([]);
    expect(classroom.board.live().map((object) => object.geometry.y)).toEqual([100, 1070]);

    expect(classroom.apply({ kind: 'UNDO' }).ok).toBe(true);
    expect(classroom.pageBreaks).toEqual([720, 1250]);
    expect(classroom.board.live().map((object) => ({ id: object.id, y: object.geometry.y }))).toEqual(before);

    expect(classroom.apply({ kind: 'REDO' }).ok).toBe(true);
    expect(classroom.pageBreaks).toEqual([]);
    expect(classroom.board.live().map((object) => object.geometry.y)).toEqual([100, 1070]);
  });

  it('refuses to delete the only page, or a page that is not there', () => {
    const classroom = fresh();
    expect(classroom.deletePage(0)).toBe(false);
    classroom.addPageBreak(720);
    expect(classroom.deletePage(7)).toBe(false);
    expect(classroom.pages()).toHaveLength(2);
  });

  it('brings a page onto the screen', () => {
    const classroom = fresh();
    classroom.addPageBreak(720);
    classroom.goToPage(1);
    expect(classroom.board.scroll).toBe(720);
    expect(classroom.currentPage()).toBe(1);
  });

  it('the panel is mounted and the board draws the seam', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const view = fs.readFileSync('src/views/TeacherView.tsx', 'utf8');
    expect(view).toContain('<PageSorterPanel');
    const stage = fs.readFileSync('src/components/Stage.tsx', 'utf8');
    expect(stage).toContain('pageBreaks={interactive ? classroom.pageBreaks : []}');
    const layer = fs.readFileSync('src/components/BoardLayer.tsx', 'utf8');
    expect(layer).toContain('board-page-break');
  });
});
