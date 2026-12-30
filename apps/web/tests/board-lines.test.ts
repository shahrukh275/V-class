import { describe, expect, it } from 'vitest';
import { Board, lineOffset, lineStep, textBoxHeight } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';

const block = (c: Classroom) =>
  c.board.add({ type: 'text', text: 'alpha\nbeta\ngamma', x: 100, y: 100, w: 360, style: { fontSize: 30 } });

describe('the painted line offsets are one shared rule', () => {
  it('matches the 1.45 / 1.42 rhythm the renderer uses', () => {
    expect(lineStep(1, 30)).toBeCloseTo(43.5);
    expect(lineStep(2, 30)).toBeCloseTo(42.6);
    expect(lineOffset(0, 30)).toBe(0);
    expect(lineOffset(1, 30)).toBeCloseTo(43.5);
    expect(lineOffset(2, 30)).toBeCloseTo(86.1);
  });
});

describe('a paragraph box follows its lines', () => {
  it('a new multiline block is taller than one line, and the height follows the font', () => {
    const b = new Board();
    const one = b.add({ type: 'text', text: 'one line', style: { fontSize: 30 } });
    const three = b.add({ type: 'text', text: 'a\nb\nc', style: { fontSize: 30 } });
    expect(one.geometry.h).toBe(46);
    expect(three.geometry.h).toBe(textBoxHeight('a\nb\nc', 30));
    expect(three.geometry.h).toBeGreaterThan(one.geometry.h);
    b.update(three.id, { style: { fontSize: 60 } });
    expect(three.geometry.h).toBe(textBoxHeight('a\nb\nc', 60));
  });

  it('grows an old one-line box when a saved class is restored', () => {
    const b = new Board();
    const old = b.add({ type: 'text', text: 'alpha\nbeta', x: 100, y: 100, w: 360, h: 46, style: { fontSize: 30 } });
    b.load({ objects: b.objects.map((o) => ({ ...o, geometry: { ...o.geometry }, style: { ...o.style } })), zCounter: b.zCounter, idCounter: b.idCounter });
    expect(b.live()[0].id).toBe(old.id);
    expect(b.live()[0].geometry.h).toBe(textBoxHeight('alpha\nbeta', 30));
  });
});

describe('a paragraph is many lines, and a teacher can move one of them', () => {
  it('splits a prose block into one object per line at the same painted positions', () => {
    const b = new Board();
    const original = b.add({ type: 'text', text: 'alpha\nbeta\ngamma', x: 100, y: 100, w: 360, h: 46, style: { fontSize: 30 } });

    const created = b.splitText(original.id);
    expect(created.map((o) => o.text)).toEqual(['alpha', 'beta', 'gamma']);
    expect(created.map((o) => o.geometry.x)).toEqual([100, 100, 100]);
    expect(created.map((o) => o.geometry.y)).toEqual([100, 144, 186]);
    expect(b.live().map((o) => o.id).includes(original.id)).toBe(false);

    // one undo brings the paragraph back exactly
    expect(b.undo()).toBe(true);
    expect(b.live()).toHaveLength(1);
    expect(b.live()[0].text).toBe('alpha\nbeta\ngamma');
  });

  it('pulls one line out without moving the lines around it', () => {
    const b = new Board();
    const original = b.add({ type: 'text', text: 'alpha\nbeta\ngamma', x: 100, y: 100, w: 360, h: 46, style: { fontSize: 30 } });

    const target = b.splitLine(original.id, 1);
    expect(target?.text).toBe('beta');
    expect(target?.geometry).toMatchObject({ x: 100, y: 144 });
    expect(b.live().map((o) => o.text)).toEqual(['alpha', 'beta', 'gamma']);
    expect(b.live().map((o) => o.geometry.y)).toEqual([100, 144, 186]);
  });

  it('refuses a note, a single line and a locked block', () => {
    const b = new Board();
    const note = b.addNote(100, 100, 'a sticky note with several wrapped words in it');
    expect(note.text.includes('\n')).toBe(true);
    expect(b.splitText(note.id)).toEqual([]);
    expect(b.splitLine(note.id, 0)).toBeNull();

    const single = b.add({ type: 'text', text: 'one line' });
    expect(b.splitText(single.id)).toEqual([]);

    const locked = b.add({ type: 'text', text: 'x\ny', style: { fontSize: 30 } });
    b.update(locked.id, { locked: true });
    expect(b.splitText(locked.id)).toEqual([]);
    expect(b.splitLine(locked.id, 0)).toBeNull();
  });
});

describe('a rubber band picks a part of a paragraph', () => {
  it('splits a partly covered block and selects only the lines the band touches', () => {
    const c = new Classroom();
    block(c);
    const rect = { x: 90, y: 150, w: 380, h: 30 };
    expect(c.selectInRect(rect)).toBe(1);
    expect(c.board.live()).toHaveLength(3);
    expect(c.selected).toHaveLength(1);
    expect(c.board.live().find((o) => o.id === c.selected[0])?.text).toBe('beta');

    expect(c.board.undo()).toBe(true);
    expect(c.board.live()).toHaveLength(1);
    expect(c.board.live()[0].text).toBe('alpha\nbeta\ngamma');
  });

  it('keeps a paragraph whole when the band covers all of it', () => {
    const c = new Classroom();
    const original = block(c);
    expect(c.selectInRect({ x: 90, y: 90, w: 380, h: 140 })).toBe(1);
    expect(c.selected).toEqual([original.id]);
    expect(c.board.live()).toHaveLength(1);
  });

  it('does not split a locked paragraph', () => {
    const c = new Classroom();
    const original = block(c);
    c.board.update(original.id, { locked: true });
    expect(c.selectInRect({ x: 90, y: 150, w: 380, h: 30 })).toBe(1);
    expect(c.selected).toEqual([original.id]);
    expect(c.board.live()).toHaveLength(1);
  });
});

describe('the classroom detaches the line the teacher drags', () => {
  it('selects and moves only that line', () => {
    const c = new Classroom();
    const original = block(c);
    const id = c.selectLine(original.id, 1);
    expect(id).toBeTruthy();
    expect(c.selected).toEqual([id]);

    expect(c.moveObject(id!, 60, 30)).toBe(true);
    const live = c.board.live();
    const beta = live.find((o) => o.text === 'beta')!;
    const alpha = live.find((o) => o.text === 'alpha')!;
    const gamma = live.find((o) => o.text === 'gamma')!;
    expect(beta.geometry).toMatchObject({ x: 160, y: 174 });
    expect(alpha.geometry).toMatchObject({ x: 100, y: 100 });
    expect(gamma.geometry).toMatchObject({ x: 100, y: 186 });
  });

  it('splits every selected block into lines in one undo step', () => {
    const c = new Classroom();
    const original = block(c);
    c.select([original.id]);
    expect(c.selectionHasMultilineText).toBe(true);

    expect(c.splitSelectionIntoLines()).toBe(3);
    expect(c.board.live().map((o) => o.text)).toEqual(['alpha', 'beta', 'gamma']);
    expect(c.selected).toHaveLength(3);

    expect(c.board.undo()).toBe(true);
    expect(c.board.live()).toHaveLength(1);
    expect(c.board.live()[0].text).toBe('alpha\nbeta\ngamma');
  });

  it('reports no multiline text to split when a single line is selected', () => {
    const c = new Classroom();
    const line = c.board.add({ type: 'text', text: 'one line' });
    c.select([line.id]);
    expect(c.selectionHasMultilineText).toBe(false);
    expect(c.splitSelectionIntoLines()).toBe(0);
  });
});
