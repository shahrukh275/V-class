import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import {
  BOARD_MARGIN,
  MAX_COLUMNS,
  MAX_FONT,
  MIN_READABLE_FONT,
  fitFontSize,
  linesThatFit,
  pageLayout,
} from '../src/engine/fit';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../src/engine/types';

/** A class writes one line at a time; this is what fifty spoken lines look like on the board. */
function writeLines(classroom: Classroom, count: number) {
  for (let i = 1; i <= count; i += 1) classroom.apply({ kind: 'DICTATE', text: `line ${i} with a few words` });
}

function page(classroom: Classroom) {
  const lines = classroom.board.live().filter((obj) => obj.type === 'text');
  const top = Math.min(...lines.map((line) => line.geometry.y));
  const bottom = Math.max(...lines.map((line) => line.geometry.y + line.geometry.h));
  const left = Math.min(...lines.map((line) => line.geometry.x));
  const right = Math.max(...lines.map((line) => line.geometry.x + line.geometry.w));
  return { lines, top, bottom, left, right };
}

describe('pageLayout', () => {
  it('keeps a short page in one column at the largest font', () => {
    expect(fitFontSize(1)).toBe(MAX_FONT);
    expect(pageLayout(6).columns).toBe(1);
  });

  it('a hundred lines land in readable columns instead of tiny type', () => {
    const layout = pageLayout(100);
    expect(layout.font).toBeGreaterThanOrEqual(MIN_READABLE_FONT);
    expect(layout.columns).toBeLessThanOrEqual(MAX_COLUMNS);
    expect(layout.rows * layout.columns).toBeGreaterThanOrEqual(100);
  });

  it('never returns a font under the readable floor', () => {
    expect(fitFontSize(1000)).toBe(MIN_READABLE_FONT);
    expect(fitFontSize(0)).toBe(MAX_FONT);
    expect(fitFontSize(-3)).toBe(MAX_FONT);
  });

  it('the rows it claims really fit the board', () => {
    for (const lines of [1, 5, 12, 30, 50, 100]) {
      const layout = pageLayout(lines);
      expect(layout.rows).toBe(linesThatFit(layout.font));
      expect(layout.rows * layout.font * 1.45).toBeLessThanOrEqual(BOARD_HEIGHT - BOARD_MARGIN * 2 + 0.001);
    }
  });
});

describe('Classroom.fitBoard', () => {
  it('brings fifty spoken lines onto one visible page, in reading order, every line readable', () => {
    const classroom = new Classroom();
    writeLines(classroom, 50);
    expect(classroom.fitBoard()).toBe(pageLayout(50).columns);

    const after = page(classroom);
    expect(after.top).toBeGreaterThanOrEqual(BOARD_MARGIN - 1);
    expect(after.bottom).toBeLessThanOrEqual(BOARD_HEIGHT - BOARD_MARGIN + 1);
    expect(after.left).toBeGreaterThanOrEqual(BOARD_MARGIN - 1);
    expect(after.right).toBeLessThanOrEqual(BOARD_WIDTH - BOARD_MARGIN + 1);
    for (const line of after.lines) expect(line.style.fontSize).toBeGreaterThanOrEqual(MIN_READABLE_FONT);
    expect(after.lines.length).toBe(pageLayout(50).columns);
    const spoken = [...after.lines]
      .sort((a, b) => a.geometry.x - b.geometry.x)
      .flatMap((line) => line.text.split('\n'));
    expect(spoken).toEqual(Array.from({ length: 50 }, (_, i) => `line ${i + 1} with a few words`));
  });

  it('a hundred lines also fit the visible page', () => {
    const classroom = new Classroom();
    writeLines(classroom, 100);
    classroom.fitBoard();
    const after = page(classroom);
    expect(after.bottom).toBeLessThanOrEqual(BOARD_HEIGHT - BOARD_MARGIN + 1);
    expect(after.right).toBeLessThanOrEqual(BOARD_WIDTH - BOARD_MARGIN + 1);
    const spoken = [...after.lines]
      .sort((a, b) => a.geometry.x - b.geometry.x)
      .flatMap((line) => line.text.split('\n'));
    expect(spoken.length).toBe(100);
    for (const line of after.lines) expect(line.style.fontSize).toBeGreaterThanOrEqual(MIN_READABLE_FONT);
  });

  it('is one undo step, and the page comes back exactly', () => {
    const classroom = new Classroom();
    writeLines(classroom, 8);
    const before = classroom.board.live().map((line) => ({ y: line.geometry.y, x: line.geometry.x, font: line.style.fontSize }));
    classroom.fitBoard();
    classroom.board.undo();
    const after = classroom.board.live().map((line) => ({ y: line.geometry.y, x: line.geometry.x, font: line.style.fontSize }));
    expect(after).toEqual(before);
  });

  it('a sticky note keeps its place while the page is fitted', () => {
    const classroom = new Classroom();
    writeLines(classroom, 20);
    const note = classroom.placeNote(900, 600, 'remember this');
    classroom.fitBoard();
    const still = classroom.board.live().find((obj) => obj.id === note.id);
    expect(still?.geometry.x).toBe(note.geometry.x);
    expect(still?.geometry.y).toBe(note.geometry.y);
  });

  it('a board with nothing written reports nothing to do', () => {
    const classroom = new Classroom();
    expect(classroom.fitBoard()).toBe(0);
  });
});

describe('presenting a screen', () => {
  it('is off until the teacher presents, survives a reload, and stops again', () => {
    const classroom = new Classroom();
    expect(classroom.presenting).toBe(false);
    expect(classroom.setPresenting(true)).toBe(true);
    expect(classroom.setPresenting(true)).toBe(false);
    expect(classroom.snapshot().presenting).toBe(true);

    const restored = new Classroom();
    restored.load(classroom.snapshot());
    expect(restored.presenting).toBe(true);

    restored.setPresenting(false);
    expect(restored.snapshot().presenting).toBeUndefined();
  });

  it('a hidden silicon teacher does not hide the presented screen', () => {
    const classroom = new Classroom();
    classroom.setTeacherHidden(true);
    classroom.setPresenting(true);
    const snapshot = classroom.snapshot();
    expect(snapshot.teacherHidden).toBe(true);
    expect(snapshot.presenting).toBe(true);
  });
});

describe('the spoken fit command', () => {
  it('fits the board when the teacher says so in Bangla or English', () => {
    for (const phrase of ['সব দেখাও', 'পুরো বোর্ড দেখাও', 'fit the board', 'show everything']) {
      const classroom = new Classroom();
      writeLines(classroom, 30);
      const { results } = classroom.say(phrase);
      expect(results.some((result) => result.ok && result.action.kind === 'FIT_BOARD'), phrase).toBe(true);
    }
  });
});
