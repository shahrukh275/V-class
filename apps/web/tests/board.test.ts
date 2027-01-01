import { describe, expect, it, test } from 'vitest';
import { Board, angleTo, boardDelta, boardPoint, normaliseRect, rectsTouch, visibleObjects } from '../src/engine/board';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../src/engine/types';
import { Classroom } from '../src/engine/classroom';

describe('object board', () => {
  it('assigns stable ids and stacking order', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'ABC' });
    const c = b.add({ type: 'text', text: 'DEF' });
    expect(a.id).toBe('WB-000001');
    expect(c.id).toBe('WB-000002');
    expect(c.z).toBeGreaterThan(a.z);
  });

  it('erases by spoken label without touching neighbours', () => {
    const b = new Board();
    b.add({ type: 'text', text: 'ABC' });
    const keep = b.add({ type: 'text', text: 'DEF' });
    const { matches, ambiguous } = b.findByLabel('ABC');
    expect(ambiguous).toBe(false);
    b.eraseIds(matches.map((m) => m.id));
    expect(b.live().map((o) => o.id)).toEqual([keep.id]);
  });

  it('reports ambiguity instead of guessing', () => {
    const b = new Board();
    b.add({ type: 'text', text: 'x + y' });
    b.add({ type: 'text', text: 'x - y' });
    const { matches, ambiguous } = b.findByLabel('x');
    expect(matches.length).toBe(2);
    expect(ambiguous).toBe(true);
  });

  it('undoes and redoes exactly', () => {
    const b = new Board();
    b.add({ type: 'text', text: 'one' });
    const second = b.add({ type: 'text', text: 'two' });
    b.eraseIds([second.id]);
    expect(b.live()).toHaveLength(1);
    expect(b.undo()).toBe(true);
    expect(b.live()).toHaveLength(2);
    expect(b.redo()).toBe(true);
    expect(b.live()).toHaveLength(1);
  });

  it('survives save and restore', () => {
    const b = new Board();
    b.add({ type: 'equation', text: '2x+3=7', latex: '2x + 3 = 7' });
    b.add({ type: 'shape', shape: 'circle' });
    const state = b.toJSON();
    const restored = new Board();
    restored.load(state);
    expect(restored.live().map((o) => o.type)).toEqual(['equation', 'shape']);
    expect(restored.idCounter).toBe(2);
  });

  it('picks the last written line as the erase target', () => {
    const b = new Board();
    b.add({ type: 'text', text: 'first' });
    const last = b.add({ type: 'equation', text: 'x=1', latex: 'x = 1' });
    expect(b.lastLine()?.id).toBe(last.id);
  });
});

describe('the board budget from the hardware profile (ADR-028)', () => {
  test('a low-profile machine refuses to grow past its budget, and says why', () => {
    const c = new Classroom();
    c.setObjectLimit(2);
    expect(c.objectLimit).toBe(2);

    expect(c.say('একটা বৃত্ত আঁকো').results[0].ok).toBe(true);
    expect(c.say('একটা ত্রিভুজ আঁকো').results[0].ok).toBe(true);
    const refused = c.say('একটা রেখা আঁকো').results[0];
    expect(refused.ok).toBe(false);
    expect(refused.message).toContain('board full');
    expect(refused.message).toContain('2 objects');
    expect(c.board.live().length).toBe(2);
  });

  test('erasing a line gives the budget back', () => {
    const c = new Classroom();
    c.setObjectLimit(1);
    expect(c.say('একটা বৃত্ত আঁকো').results[0].ok).toBe(true);
    expect(c.say('একটা ত্রিভুজ আঁকো').results[0].ok).toBe(false);
    expect(c.say('বৃত্তটা মুছে দাও').results[0].ok).toBe(true);
    expect(c.say('একটা ত্রিভুজ আঁকো').results[0].ok).toBe(true);
    expect(c.board.live().length).toBe(1);
  });

  test('no profile (a plain browser) means no limit', () => {
    const c = new Classroom();
    expect(c.objectLimit).toBe(null);
    for (let i = 0; i < 30; i += 1) expect(c.say('একটা বৃত্ত আঁকো').results[0].ok).toBe(true);
    expect(c.board.live().length).toBe(30);
  });

  test('a dictated line that would overflow is refused in the activity log, not silently dropped', () => {
    const c = new Classroom();
    c.setObjectLimit(1);
    c.say('আমি লিখছি');
    expect(c.say('x = 1').results[0].ok).toBe(true);
    c.say('আমি লিখছি'); // a new writing task: the finished one does not resume itself
    c.say('y = 2');
    expect(c.log.some((entry) => entry.message.includes('board full'))).toBe(true);
    expect(c.board.live().length).toBe(1);
  });
});

describe('painting only what the window can see (ADR-029)', () => {
  const longBoard = (lines: number) => {
    const b = new Board();
    for (let i = 0; i < lines; i += 1) b.add({ type: 'text', text: `line ${i}` });
    return b.live();
  };

  test('a long board paints a window of lines, not the whole history above it', () => {
    const all = longBoard(40);
    expect(all.length).toBe(40);

    const firstScreen = visibleObjects(all, 0);
    expect(firstScreen.length).toBeLessThan(all.length);
    expect(firstScreen[0]).toBe(all[0]);

    const last = all[all.length - 1];
    const lastScreen = visibleObjects(all, last.geometry.y - 100);
    expect(lastScreen.map((o) => o.id)).toContain(last.id);
    expect(lastScreen.map((o) => o.id)).not.toContain(all[0].id);
  });

  test('a line just past the edge is still painted, so nothing pops in at the boundary', () => {
    const [only] = longBoard(1);
    const justBelow = only.geometry.y + only.geometry.h + 60; // inside the margin
    expect(visibleObjects([only], justBelow - BOARD_HEIGHT).length).toBe(1);
    expect(visibleObjects([only], only.geometry.y + BOARD_HEIGHT + 400).length).toBe(0);
  });

  test('the cull never changes the board itself', () => {
    const before = longBoard(12).map((o) => o.id);
    expect(visibleObjects(longBoard(12), 5000).length).toBeLessThanOrEqual(before.length);
    expect(longBoard(12).map((o) => o.id)).toEqual(before);
  });
});

describe('moving and resizing an object by hand (ADR-030)', () => {
  test('a drag moves the object by the board-units delta and keeps it on the board', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x = 5' });
    const before = { x: obj.geometry.x, y: obj.geometry.y };

    expect(c.moveObject(obj.id, 100, 50)).toBe(true);
    const moved = c.board.live()[0];
    expect(moved.geometry.x).toBe(before.x + 100);
    expect(moved.geometry.y).toBe(before.y + 50);

    expect(c.moveObject(obj.id, -99999, -99999)).toBe(true);
    const clamped = c.board.live()[0];
    expect(clamped.geometry.x).toBe(0);
    expect(clamped.geometry.y).toBe(0);
  });

  test('a zero drag is not a change, so it costs no undo step', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x = 5' });
    const undoBefore = c.board.canUndo();
    expect(c.moveObject(obj.id, 0, 0)).toBe(false);
    expect(c.board.canUndo()).toBe(undoBefore);
  });

  test('a move can be undone, like every other board change', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x = 5' });
    const startX = obj.geometry.x;
    c.moveObject(obj.id, 80, 0);
    expect(c.board.live()[0].geometry.x).toBe(startX + 80);
    expect(c.board.undo()).toBe(true);
    expect(c.board.live()[0].geometry.x).toBe(startX);
  });

  test('a resize grows from the top-left and refuses to shrink below a readable size', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x = 5' });
    const corner = { x: obj.geometry.x, y: obj.geometry.y };
    expect(c.resizeObject(obj.id, 420, 140)).toBe(true);
    const bigger = c.board.live()[0];
    expect(bigger.geometry).toMatchObject({ x: corner.x, y: corner.y, w: 420, h: 140 });

    c.resizeObject(obj.id, 1, 1);
    const tiny = c.board.live()[0];
    expect(tiny.geometry.w).toBe(40);
    expect(tiny.geometry.h).toBe(24);
  });

  test('screen pixels become board units, and a zero-size stage never divides by zero', () => {
    expect(boardDelta(1280, 720, 100, 36)).toEqual({ dx: 100, dy: 36 });
    expect(boardDelta(640, 360, 100, 36)).toEqual({ dx: 200, dy: 72 });
    expect(boardDelta(0, 0, 100, 36)).toEqual({ dx: 100, dy: 36 });
  });

  test('a drag tells the class immediately: the revision moves', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x = 5' });
    const before = c.getRevision();
    c.moveObject(obj.id, 10, 0);
    expect(c.getRevision()).toBeGreaterThan(before);
  });
});

describe('turning, copying and colouring an object (ADR-033)', () => {
  test('rotating keeps the angle inside 0–359 and is one undo step', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x = 5' });
    expect(c.rotateObject(obj.id, 15)).toBe(true);
    expect(c.board.live()[0].geometry.rotation).toBe(15);

    c.rotateObject(obj.id, -30);
    expect(c.board.live()[0].geometry.rotation).toBe(345);

    c.rotateObject(obj.id, 720);
    expect(c.board.live()[0].geometry.rotation).toBe(345);

    c.rotateObject(obj.id, 15); // 360 -> back to 0
    expect(c.board.live()[0].geometry.rotation).toBe(0);
    expect(c.board.undo()).toBe(true);
    // one undo takes back exactly one turn
    expect(c.board.live()[0].geometry.rotation).toBe(345);
  });

  test('a copy is a new object with the same words, offset so the teacher can see it', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x^2 + 5x + 6 = 0' });
    const before = c.board.live().length;
    const copyId = c.duplicateObject(obj.id, 40, 10);

    expect(copyId).not.toBeNull();
    expect(copyId).not.toBe(obj.id);
    const live = c.board.live();
    expect(live.length).toBe(before + 1);
    const copy = live.find((o) => o.id === copyId)!;
    expect(copy.text).toBe('x^2 + 5x + 6 = 0');
    expect(copy.geometry.x).toBe(obj.geometry.x + 40);
    expect(copy.geometry.y).toBe(obj.geometry.y + 10);
    expect(c.selected).toEqual([copyId!]);
  });

  test('paste steps away from the original each time, so two pastes do not land on each other', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'a + b' });
    c.select([obj.id]);
    const clipboard = c.copySelected();
    expect(clipboard).toBe(obj.id);

    const first = c.paste(clipboard);
    const second = c.paste(clipboard);
    const xs = c.board.live().filter((o) => o.text === 'a + b').map((o) => o.geometry.x);
    expect(new Set(xs).size).toBe(xs.length);
    expect(c.board.live().find((o) => o.id === second)!.geometry.x).toBeGreaterThan(
      c.board.live().find((o) => o.id === first)!.geometry.x,
    );
  });

  test('copy and paste refuse to exceed the hardware board budget', () => {
    const c = new Classroom();
    c.setObjectLimit(1);
    const obj = c.board.add({ type: 'text', text: 'a + b' });
    c.select([obj.id]);
    const clipboard = c.copySelected();

    expect(c.duplicateObject(obj.id)).toBeNull();
    expect(c.paste(clipboard)).toBeNull();
    expect(c.board.live()).toHaveLength(1);
    expect(c.log.filter((event) => event.kind === 'error')).toHaveLength(2);
    expect(c.log.at(-1)?.message).toContain('board full');
  });

  test('ink and highlight change only the chosen object, and a made-up colour is refused', () => {
    const c = new Classroom();
    const one = c.board.add({ type: 'text', text: 'one' });
    const two = c.board.add({ type: 'text', text: 'two' });

    expect(c.setInk(one.id, '#c2261f')).toBe(true);
    expect(c.board.live().find((o) => o.id === one.id)!.style.ink).toBe('#c2261f');
    expect(c.board.live().find((o) => o.id === two.id)!.style.ink).not.toBe('#c2261f');

    expect(c.setInk(one.id, 'red')).toBe(false);
    expect(c.setInk(one.id, 'url(javascript:alert(1))')).toBe(false);

    expect(c.setHighlight(one.id, '#fde68a')).toBe(true);
    expect(c.board.live().find((o) => o.id === one.id)!.style.highlight).toBe('#fde68a');
    expect(c.setHighlight(one.id, null)).toBe(true);
    expect(c.board.live().find((o) => o.id === one.id)!.style.highlight).toBeNull();
  });

  test('nothing selected means paste does nothing rather than guessing', () => {
    const c = new Classroom();
    expect(c.copySelected()).toBeNull();
    const before = c.board.live().length;
    expect(c.paste(null)).toBeNull();
    expect(c.board.live().length).toBe(before);
  });
});

describe('a selection of several objects (ADR-034)', () => {
  const build = () => {
    const c = new Classroom();
    const a = c.board.add({ type: 'text', text: 'first' });
    const b = c.board.add({ type: 'text', text: 'second' });
    const keep = c.board.add({ type: 'text', text: 'untouched' });
    c.select([a.id, b.id]);
    return { c, a, b, keep };
  };

  test('shift-click adds an object, and clicking it again takes it out', () => {
    const c = new Classroom();
    const a = c.board.add({ type: 'text', text: 'a' });
    const b = c.board.add({ type: 'text', text: 'b' });
    c.select([a.id]);
    c.toggleSelection(b.id);
    expect(c.selected).toEqual([a.id, b.id]);
    c.toggleSelection(a.id);
    expect(c.selected).toEqual([b.id]);
  });

  test('one colour and one turn apply to the whole selection, and one undo takes both back', () => {
    const { c, a, b, keep } = build();

    expect(c.inkSelection('#1d7dfa')).toBe(2);
    expect(c.rotateSelection(30)).toBe(2);

    const live = c.board.live();
    for (const id of [a.id, b.id]) {
      const obj = live.find((o) => o.id === id)!;
      expect(obj.style.ink).toBe('#1d7dfa');
      expect(obj.geometry.rotation).toBe(30);
    }
    expect(live.find((o) => o.id === keep.id)!.style.ink).not.toBe('#1d7dfa');

    expect(c.board.undo()).toBe(true);
    const after = c.board.live();
    // the rotation went back, but the colour from the earlier step is still there
    expect(after.find((o) => o.id === a.id)!.geometry.rotation).toBe(0);
    expect(after.find((o) => o.id === a.id)!.style.ink).toBe('#1d7dfa');
    expect(c.board.undo()).toBe(true);
    expect(c.board.live().find((o) => o.id === a.id)!.style.ink).not.toBe('#1d7dfa');
  });

  test('text size grows and shrinks inside a readable range', () => {
    const { c, a } = build();
    const start = c.board.live().find((o) => o.id === a.id)!.style.fontSize;
    c.sizeSelection(4);
    expect(c.board.live().find((o) => o.id === a.id)!.style.fontSize).toBe(start + 4);

    for (let i = 0; i < 40; i += 1) c.sizeSelection(4);
    expect(c.board.live().find((o) => o.id === a.id)!.style.fontSize).toBe(96);

    for (let i = 0; i < 40; i += 1) c.sizeSelection(-4);
    expect(c.board.live().find((o) => o.id === a.id)!.style.fontSize).toBe(14);
  });

  test('highlight toggles per selection and never leaks into an unselected object', () => {
    const { c, a, keep } = build();
    expect(c.highlightSelection('#fde68a')).toBe(2);
    expect(c.board.live().find((o) => o.id === a.id)!.style.highlight).toBe('#fde68a');
    expect(c.board.live().find((o) => o.id === keep.id)!.style.highlight).toBeNull();
    expect(c.highlightSelection(null)).toBe(2);
    expect(c.board.live().find((o) => o.id === a.id)!.style.highlight).toBeNull();
  });

  test('an empty selection changes nothing and adds no undo step', () => {
    const c = new Classroom();
    c.board.add({ type: 'text', text: 'only' });
    c.select([]);
    expect(c.inkSelection('#c2261f')).toBe(0);
    expect(c.rotateSelection(15)).toBe(0);
    expect(c.sizeSelection(4)).toBe(0);
    expect(c.board.undo()).toBe(true); // that undoes the add, not a no-op
  });
});

describe('align and distribute a selection (ADR-040)', () => {
  const make = () => {
    const c = new Classroom();
    const a = c.board.add({ type: 'text', text: 'a', x: 100, y: 100, w: 200, h: 40 });
    const b = c.board.add({ type: 'text', text: 'b', x: 400, y: 300, w: 120, h: 60 });
    const d = c.board.add({ type: 'text', text: 'c', x: 700, y: 500, w: 80, h: 40 });
    return { c, a, b, d };
  };
  const g = (c: Classroom, id: string) => c.board.live().find((o) => o.id === id)!.geometry;

  test('left aligns every object to the leftmost edge', () => {
    const { c, a, b, d } = make();
    c.select([a.id, b.id, d.id]);
    expect(c.alignSelection('left')).toBe(3);
    expect(g(c, a.id).x).toBe(100);
    expect(g(c, b.id).x).toBe(100);
    expect(g(c, d.id).x).toBe(100);
    expect(g(c, b.id).y).toBe(300); // only x moved
  });

  test('right and centre align on the selection bounding box', () => {
    const { c, a, b, d } = make();
    c.select([a.id, b.id, d.id]);
    c.alignSelection('right');
    // right edge = max(x + w) = 700 + 80 = 780
    expect(g(c, a.id).x).toBe(580); // 780 - 200
    expect(g(c, b.id).x).toBe(660); // 780 - 120
    expect(g(c, d.id).x).toBe(700);

    c.board.undo();
    c.alignSelection('center');
    // centre = (100 + 780) / 2 = 440
    expect(g(c, a.id).x).toBe(340); // 440 - 200/2
    expect(g(c, b.id).x).toBe(380); // 440 - 120/2
  });

  test('top, middle and bottom move on the y axis only', () => {
    const { c, a, b, d } = make();
    c.select([a.id, b.id, d.id]);
    c.alignSelection('top');
    expect(g(c, a.id).y).toBe(100);
    expect(g(c, b.id).y).toBe(100);
    expect(g(c, d.id).y).toBe(100);
    expect(g(c, b.id).x).toBe(400); // x untouched

    c.board.undo();
    c.alignSelection('bottom');
    // bottom edge = max(y + h) = 500 + 40 = 540
    expect(g(c, a.id).y).toBe(500); // 540 - 40
    expect(g(c, b.id).y).toBe(480); // 540 - 60
    expect(g(c, d.id).y).toBe(500);

    c.board.undo();
    c.alignSelection('middle');
    // centre = (100 + 540) / 2 = 320
    expect(g(c, a.id).y).toBe(300); // 320 - 20
    expect(g(c, b.id).y).toBe(290); // 320 - 30
    expect(g(c, d.id).y).toBe(300);
  });

  test('one object is a no-op and adds no undo step', () => {
    const { c, a } = make();
    c.select([a.id]);
    expect(c.alignSelection('left')).toBe(0);
    // three adds were the only undo steps; the first undo still removes the last add
    expect(c.board.live()).toHaveLength(3);
    expect(c.board.undo()).toBe(true);
    expect(c.board.live()).toHaveLength(2);
  });

  test('horizontal distribute gives equal gaps and keeps the outer edges', () => {
    const c = new Classroom();
    const a = c.board.add({ type: 'text', text: 'a', x: 100, y: 100, w: 200, h: 40 });
    const b = c.board.add({ type: 'text', text: 'b', x: 250, y: 100, w: 120, h: 40 });
    const d = c.board.add({ type: 'text', text: 'c', x: 700, y: 100, w: 80, h: 40 });
    c.select([a.id, b.id, d.id]);
    expect(c.distributeSelection('horizontal')).toBe(3);
    expect(g(c, a.id).x).toBe(100);
    expect(g(c, b.id).x).toBe(440); // 100 + 200 + gap(140)
    expect(g(c, d.id).x).toBe(700);
    const gap1 = g(c, b.id).x - (g(c, a.id).x + g(c, a.id).w);
    const gap2 = g(c, d.id).x - (g(c, b.id).x + g(c, b.id).w);
    expect(gap1).toBe(gap2);
  });

  test('vertical distribute spaces rows evenly', () => {
    const c = new Classroom();
    const a = c.board.add({ type: 'text', text: 'a', x: 100, y: 100, w: 200, h: 40 });
    const b = c.board.add({ type: 'text', text: 'b', x: 100, y: 200, w: 200, h: 40 });
    const d = c.board.add({ type: 'text', text: 'c', x: 100, y: 600, w: 200, h: 40 });
    c.select([a.id, b.id, d.id]);
    expect(c.distributeSelection('vertical')).toBe(3);
    expect(g(c, a.id).y).toBe(100);
    expect(g(c, d.id).y).toBe(600);
    const gap1 = g(c, b.id).y - (g(c, a.id).y + g(c, a.id).h);
    const gap2 = g(c, d.id).y - (g(c, b.id).y + g(c, b.id).h);
    expect(gap1).toBe(gap2);
  });

  test('distribution needs three objects; a pair is left alone', () => {
    const { c, a, b } = make();
    c.select([a.id, b.id]);
    expect(c.distributeSelection('horizontal')).toBe(0);
    expect(g(c, a.id).x).toBe(100);
    expect(g(c, b.id).x).toBe(400);
  });

  test('one undo takes a whole alignment back', () => {
    const { c, a, b, d } = make();
    c.select([a.id, b.id, d.id]);
    c.alignSelection('left');
    expect(c.board.undo()).toBe(true);
    expect(g(c, b.id).x).toBe(400);
    expect(g(c, d.id).x).toBe(700);
  });
});

describe('rubber-band selection (ADR-035)', () => {
  test('a rectangle is built from whichever corners the drag ends went through', () => {
    expect(normaliseRect({ x: 10, y: 20 }, { x: 60, y: 5 })).toEqual({ x: 10, y: 5, w: 50, h: 15 });
    expect(normaliseRect({ x: 60, y: 5 }, { x: 10, y: 20 })).toEqual({ x: 10, y: 5, w: 50, h: 15 });
    expect(normaliseRect({ x: 7, y: 7 }, { x: 7, y: 7 })).toEqual({ x: 7, y: 7, w: 0, h: 0 });
  });

  test('screen pixels map to board units so a band means the same on any window size', () => {
    // the board is drawn at half size here: 400 px of window is 800 board units
    const at = boardPoint({ width: BOARD_WIDTH / 2, height: BOARD_HEIGHT / 2 }, 500, 300, 300, 100, 40);
    expect(at).toEqual({ x: 400, y: 400 + 40 });
  });

  test('a band selects what it touches, and only that', () => {
    const c = new Classroom();
    const top = c.board.add({ type: 'text', text: 'line one' });
    const bottom = c.board.add({ type: 'text', text: 'line two' });
    const geometry = (id: string) => c.board.live().find((o) => o.id === id)!.geometry;

    const t = geometry(top.id);
    const b = geometry(bottom.id);
    const rect = { x: t.x - 5, y: t.y - 5, w: t.w + 10, h: t.h + 10 };
    expect(c.selectInRect(rect)).toBe(1);
    expect(c.selected).toEqual([top.id]);

    // a band across both, and the objects below are still not selected
    const both = { x: 0, y: Math.min(t.y, b.y), w: BOARD_WIDTH, h: Math.abs(b.y - t.y) + Math.max(t.h, b.h) };
    expect(c.selectInRect(both)).toBe(2);

    // a band over empty board clears the selection rather than keeping the old one
    expect(c.selectInRect({ x: 0, y: BOARD_HEIGHT - 5, w: 10, h: 4 })).toBe(0);
    expect(c.selected).toEqual([]);
  });

  test('Shift keeps what was chosen, so a band adds instead of starting over', () => {
    const c = new Classroom();
    const first = c.board.add({ type: 'text', text: 'first line' });
    const second = c.board.add({ type: 'text', text: 'second line' });
    const geometry = (id: string) => c.board.live().find((o) => o.id === id)!.geometry;
    const around = (id: string) => {
      const g = geometry(id);
      return { x: g.x - 5, y: g.y - 5, w: g.w + 10, h: g.h + 10 };
    };

    expect(c.selectInRect(around(first.id))).toBe(1);
    expect(c.selectInRect(around(second.id), true)).toBe(2);
    expect(new Set(c.selected)).toEqual(new Set([first.id, second.id]));

    // the same band without Shift replaces the selection, which is what a plain drag must do
    expect(c.selectInRect(around(second.id))).toBe(1);
    expect(c.selected).toEqual([second.id]);

    // and Shift over the object that is already chosen does not double it
    expect(c.selectInRect(around(second.id), true)).toBe(1);
  });

  test('touching an edge counts: a teacher dragging around a block expects its first line', () => {
    expect(rectsTouch({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 10, w: 5, h: 5 })).toBe(true);
    expect(rectsTouch({ x: 0, y: 0, w: 10, h: 10 }, { x: 11, y: 11, w: 5, h: 5 })).toBe(false);
    expect(rectsTouch({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 1, h: 1 })).toBe(true);
  });
});

describe('the rotate handle (ADR-037)', () => {
  test('a group turn moves every chosen object by the same delta, keeping each own angle', () => {
    const c = new Classroom();
    const a = c.board.add({ type: 'text', text: 'alpha' });
    const b = c.board.add({ type: 'text', text: 'beta' });
    c.board.update(a.id, { geometry: { ...c.board.live().find((o) => o.id === a.id)!.geometry, rotation: 20 } });
    c.select([a.id, b.id]);
    expect(c.rotateSelectionBy(30)).toBe(2);
    const rotation = (id: string) => c.board.live().find((o) => o.id === id)!.geometry.rotation;
    expect(rotation(a.id)).toBe(50);
    expect(rotation(b.id)).toBe(30);
    // a whole turn comes back to where it started rather than going negative
    c.rotateSelectionBy(330);
    expect(rotation(a.id)).toBe(20);
    expect(rotation(b.id)).toBe(0);
    // and one drag is one undo step, so one undo returns both angles
    c.endRotate();
    c.board.undo();
    expect(rotation(a.id)).toBe(20);
    expect(rotation(b.id)).toBe(0);
    expect(c.rotateSelectionBy(0)).toBe(0);
    expect(c.rotateSelectionBy(Number.NaN)).toBe(0);
  });

  test('a point above the centre is 0°, a point to the right is 90°', () => {
    const centre = { x: 100, y: 100 };
    expect(angleTo(centre, { x: 100, y: 40 })).toBe(0);
    expect(angleTo(centre, { x: 160, y: 100 })).toBe(90);
    expect(angleTo(centre, { x: 100, y: 160 })).toBe(180);
    expect(angleTo(centre, { x: 40, y: 100 })).toBe(270);
    expect(angleTo(centre, centre)).toBe(0);
    // diagonal up-right is 45°, and the result never leaves 0–359
    expect(angleTo(centre, { x: 130, y: 70 })).toBe(45);
  });

  test('a whole drag is one undo step, not one per pointer move', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x' });
    c.select([obj.id]);

    c.beginRotate();
    c.setRotation(15);
    c.setRotation(30);
    c.setRotation(45);
    c.endRotate();
    expect(c.board.live().find((o) => o.id === obj.id)!.geometry.rotation).toBe(45);

    // a second drag is its own step
    c.beginRotate();
    c.setRotation(90);
    c.endRotate();

    expect(c.board.undo()).toBe(true);
    expect(c.board.live().find((o) => o.id === obj.id)!.geometry.rotation).toBe(45);
    expect(c.board.undo()).toBe(true);
    expect(c.board.live().find((o) => o.id === obj.id)!.geometry.rotation).toBe(0);
  });

  test('turning several selected objects sets them all to the same angle', () => {
    const c = new Classroom();
    const a = c.board.add({ type: 'text', text: 'a' });
    const b = c.board.add({ type: 'text', text: 'b' });
    c.select([a.id, b.id]);
    c.beginRotate();
    expect(c.setRotation(270)).toBe(2);
    c.endRotate();
    const live = c.board.live();
    expect(live.find((o) => o.id === a.id)!.geometry.rotation).toBe(270);
    expect(live.find((o) => o.id === b.id)!.geometry.rotation).toBe(270);
  });

  test('an angle outside 0–359 is normalised rather than stored as given', () => {
    const c = new Classroom();
    const obj = c.board.add({ type: 'text', text: 'x' });
    c.select([obj.id]);
    c.beginRotate();
    c.setRotation(450);
    expect(c.board.live()[0].geometry.rotation).toBe(90);
    c.setRotation(-30);
    expect(c.board.live()[0].geometry.rotation).toBe(330);
    c.endRotate();
  });
});

describe('grouping, locking and stacking a diagram (ADR-045)', () => {
  it('moves a group as one and undoes the whole move in one step', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'A', x: 100, y: 100, w: 100, h: 40 });
    const c = b.add({ type: 'text', text: 'B', x: 400, y: 300, w: 100, h: 40 });
    expect(b.group([a.id, c.id])).toHaveLength(2);
    b.moveBy(a.id, 40, 20);
    expect(b.live().find((o) => o.id === a.id)?.geometry.x).toBe(140);
    expect(b.live().find((o) => o.id === c.id)?.geometry.x).toBe(440);
    b.undo();
    expect(b.live().find((o) => o.id === c.id)?.geometry.x).toBe(400);
  });

  it('stops a group at the edge instead of tearing it apart', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'A', x: 40, y: 100, w: 100, h: 40 });
    const c = b.add({ type: 'text', text: 'B', x: 400, y: 100, w: 100, h: 40 });
    b.group([a.id, c.id]);
    b.moveBy(a.id, -100, 0);
    expect(b.live().find((o) => o.id === a.id)?.geometry.x).toBe(0);
    expect(b.live().find((o) => o.id === c.id)?.geometry.x).toBe(360);
    expect(b.moveBy(a.id, -10, 0)).toBeNull();
    expect(b.live().find((o) => o.id === c.id)?.geometry.x).toBe(360);
  });

  it('ungroups so each object moves alone again', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'A', x: 100, y: 100 });
    const c = b.add({ type: 'text', text: 'B', x: 400, y: 100 });
    b.group([a.id, c.id]);
    b.ungroup([a.id, c.id]);
    b.moveBy(a.id, 30, 0);
    expect(b.live().find((o) => o.id === a.id)?.geometry.x).toBe(130);
    expect(b.live().find((o) => o.id === c.id)?.geometry.x).toBe(400);
  });

  it('a locked object refuses pointer moves, resizes and turns but can be recoloured', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'A', x: 100, y: 100, w: 120, h: 40 });
    b.update(a.id, { locked: true });
    expect(b.moveBy(a.id, 30, 0)).toBeNull();
    expect(b.resize(a.id, 200, 80)).toBeNull();
    expect(b.rotate(a.id, 15)).toBeNull();
    expect(b.update(a.id, { style: { ink: '#c2261f' } })?.style.ink).toBe('#c2261f');
    b.update(a.id, { locked: false });
    expect(b.moveBy(a.id, 30, 0)?.geometry.x).toBe(130);
  });

  it('raises and lowers a selection without losing its own order', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'A' });
    const c = b.add({ type: 'text', text: 'B' });
    b.raise([a.id]);
    expect(b.live().at(-1)?.id).toBe(a.id);
    b.lower([a.id]);
    expect(b.live()[0]?.id).toBe(a.id);
    expect(b.live().at(-1)?.id).toBe(c.id);
  });

  it('keeps groups through a snapshot and through a click', () => {
    const b = new Board();
    const a = b.add({ type: 'text', text: 'A', x: 100, y: 100 });
    const c = b.add({ type: 'text', text: 'B', x: 400, y: 100 });
    b.group([a.id, c.id]);
    const copy = new Board();
    copy.load({ objects: JSON.parse(JSON.stringify(b.objects)), zCounter: b.zCounter, idCounter: b.idCounter });
    copy.moveBy(a.id, 20, 0);
    expect(copy.live().find((o) => o.id === c.id)?.geometry.x).toBe(420);

    const classroom = new Classroom();
    const one = classroom.board.add({ type: 'text', text: 'one', x: 100, y: 100 });
    const two = classroom.board.add({ type: 'text', text: 'two', x: 400, y: 100 });
    classroom.select([one.id, two.id]);
    expect(classroom.groupSelection()).toBe(2);
    classroom.select([two.id]);
    expect(classroom.selected.sort()).toEqual([one.id, two.id].sort());
    classroom.moveObject(two.id, 10, 0);
    expect(classroom.board.live().find((o) => o.id === one.id)?.geometry.x).toBe(110);
  });
});

describe('imported pictures (P1 board gap)', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

  it('adds a local picture and keeps it through a snapshot', () => {
    const c = new Classroom();
    const obj = c.addImage(PNG, 'triangle diagram');
    expect(obj?.type).toBe('image');
    expect(obj?.image).toEqual({ src: PNG, alt: 'triangle diagram' });
    expect(c.selected).toEqual([obj?.id]);

    const restored = new Classroom();
    restored.load(c.snapshot());
    expect(restored.board.live()[0].image?.src).toBe(PNG);
    expect(restored.board.live()[0].label).toBe('triangle diagram');
  });

  it('refuses a remote URL or an SVG, so a saved lesson stays offline and script-free', () => {
    const c = new Classroom();
    expect(c.addImage('https://example.com/a.png', 'remote')).toBeNull();
    expect(c.addImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', 'svg')).toBeNull();
    expect(c.board.live()).toHaveLength(0);
  });

  it('lets the teacher erase a picture by the noun they spoke', () => {
    const c = new Classroom();
    const obj = c.addImage(PNG, 'diagram');
    expect(obj).not.toBeNull();
    const result = c.say('ছবিটা মুছে দাও');
    expect(result.results[0].ok).toBe(true);
    expect(c.board.live()).toHaveLength(0);
  });
});
