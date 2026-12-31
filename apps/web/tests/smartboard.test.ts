import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { parseUtterance } from '../src/engine/intent';

const ctx = { writingState: 'IDLE' as const, dictation: true, hasBoardContent: false, hasSelection: false, lang: 'bn' as const, lastEquation: null };

describe('the smart board', () => {
  it('a duster drag wipes what it passes over, and one undo brings it back', () => {
    const c = new Classroom();
    c.board.add({ type: 'text', text: 'ভুল লেখা', x: 100, y: 100, w: 200, h: 52 });
    c.board.add({ type: 'text', text: 'ঠিক লেখা', x: 700, y: 600, w: 200, h: 52 });
    const wiped = c.duster({ x: 90, y: 90, w: 60, h: 60 });
    expect(wiped).toBe(1);
    expect(c.board.live().map((o) => o.text)).toEqual(['ঠিক লেখা']);
    expect(c.board.undo()).toBe(true);
    expect(c.board.live()).toHaveLength(2);
  });

  it('the duster leaves the board alone when it touches nothing', () => {
    const c = new Classroom();
    c.board.add({ type: 'text', text: 'লেখা', x: 100, y: 100 });
    expect(c.duster({ x: 900, y: 700, w: 52, h: 52 })).toBe(0);
    expect(c.board.live()).toHaveLength(1);
  });

  it('chalk writes a free-hand line with its own bounding box', () => {
    const c = new Classroom();
    const obj = c.chalk([
      { x: 100, y: 200 },
      { x: 140, y: 210 },
      { x: 180, y: 260 },
    ]);
    expect(obj).not.toBeNull();
    expect(obj!.type).toBe('stroke');
    expect(obj!.stroke!.points).toHaveLength(3);
    expect(obj!.geometry.x).toBeLessThanOrEqual(100);
    expect(obj!.geometry.y + obj!.geometry.h).toBeGreaterThanOrEqual(260);
  });

  it('one point is not a line', () => {
    const c = new Classroom();
    expect(c.chalk([{ x: 10, y: 10 }])).toBeNull();
  });

  it('a measured triangle is solved, not sketched', () => {
    const c = new Classroom();
    const result = c.drawFigure('triangle', [3, 4, 5], 'cm');
    expect(result).not.toBeInstanceOf(Error);
    const obj = result as Exclude<typeof result, Error>;
    expect(obj.type).toBe('figure');
    expect(obj.figure!.rightAngleAt).toBe(0);
    expect(obj.figure!.sideLabels).toEqual(['3 cm', '5 cm', '4 cm']);
  });

  it('an impossible triangle is refused with a reason and nothing is drawn', () => {
    const c = new Classroom();
    const result = c.drawFigure('triangle', [1, 1, 9], 'cm');
    expect(result).toBeInstanceOf(Error);
    expect((result as Error).message).toMatch(/cannot close/);
    expect(c.board.live()).toHaveLength(0);
  });

  it('clearing the board is one undo step, and the voice path asks first', () => {
    const c = new Classroom();
    c.board.add({ type: 'text', text: 'এক' });
    c.board.add({ type: 'text', text: 'দুই' });
    const asked = c.say('বোর্ড পরিষ্কার করো');
    expect(asked.parse.needsConfirmation).toBe(true);
    expect(c.board.live()).toHaveLength(2);
    const done = c.say('হ্যাঁ');
    expect(done.results[0].ok).toBe(true);
    expect(c.board.live()).toHaveLength(0);
    expect(c.board.undo()).toBe(true);
    expect(c.board.live()).toHaveLength(2);
  });

  it('clearing the board slides the surface back to the top', () => {
    const c = new Classroom();
    for (let i = 0; i < 12; i += 1) c.board.add({ type: 'text', text: `লাইন ${i}` });
    expect(c.board.scroll).toBeGreaterThan(0);
    c.clearBoard();
    expect(c.board.scroll).toBe(0);
    const fresh = c.board.add({ type: 'text', text: 'নতুন' });
    expect(fresh.geometry.y).toBe(60);
  });

  it('a saved lesson keeps all four themes and drops the old dark ink', () => {
    const c = new Classroom();
    c.setBoardTheme('navy');
    c.board.add({ type: 'text', text: 'নেভি' });
    const snap = c.snapshot();
    const again = new Classroom();
    again.load(snap);
    expect(again.boardTheme).toBe('navy');
    expect(again.board.live()[0].style.ink).toBe('');

    const legacy = { ...snap, objects: snap.objects.map((o) => ({ ...o, style: { ...o.style, ink: '#12263a' } })) };
    const old = new Classroom();
    old.load(legacy);
    expect(old.board.live()[0].style.ink).toBe('');
  });

  it('the wallpaper cycles grid → ruled → dots → plain and survives a reload', () => {
    const c = new Classroom();
    expect(c.wallpaper).toBe('grid');
    expect(c.cycleWallpaper()).toBe('ruled');
    expect(c.cycleWallpaper()).toBe('dots');
    expect(c.cycleWallpaper()).toBe('plain');
    expect(c.cycleWallpaper()).toBe('grid');
    c.setWallpaper('ruled');
    const again = new Classroom();
    again.load(c.snapshot());
    expect(again.wallpaper).toBe('ruled');
    const junk = new Classroom();
    junk.load({ ...c.snapshot(), wallpaper: 'marble' as never });
    expect(junk.wallpaper).toBe('grid');
  });

  it('a side note is a text object on a card, and a second note at the same spot slides down', () => {
    const c = new Classroom();
    const first = c.placeNote(300, 120, 'আজকের পড়া:\n১. আলো');
    const second = c.placeNote(300, 120, 'বাড়ির কাজ');
    expect(first.style.note).toBe(true);
    expect(second.geometry.y).toBeGreaterThan(first.geometry.y);
    expect(c.board.live()).toHaveLength(2);
    expect(c.snapshot().objects.filter((o) => o.style.note)).toHaveLength(2);
    expect(first.text).toContain('\n');
    // the duster takes it away like any other object
    c.duster({ x: 290, y: 110, w: 40, h: 40 });
    expect(c.board.live()).toHaveLength(1);
  });

  it('discussion stops writing, write mode starts it again', () => {
    const c = new Classroom();
    c.apply({ kind: 'WRITE_MODE' });
    expect(c.writing.state).toBe('WRITING');
    expect(c.dictationMode).toBe(true);
    const r = c.apply({ kind: 'DISCUSSION' });
    expect(r.ok).toBe(true);
    expect(c.writing.state).toBe('PAUSED');
    expect(c.dictationMode).toBe(false);
    c.apply({ kind: 'WRITE_MODE' });
    expect(c.writing.state).toBe('WRITING');
    expect(c.dictationMode).toBe(true);
  });

  it('the theme cycles black → white → green → navy → black', () => {
    const c = new Classroom();
    expect(c.boardTheme).toBe('black');
    expect(c.cycleBoardTheme()).toBe('white');
    expect(c.cycleBoardTheme()).toBe('green');
    expect(c.cycleBoardTheme()).toBe('navy');
    expect(c.cycleBoardTheme()).toBe('black');
  });

  it('voice picks the tool and the figure', () => {
    expect(parseUtterance('ডাস্টার', ctx).actions[0]).toEqual({ kind: 'SET_TOOL', tool: 'duster' });
    expect(parseUtterance('চক দিয়ে লিখি', ctx).actions[0]).toEqual({ kind: 'SET_TOOL', tool: 'chalk' });
    expect(parseUtterance('থিম বদলাও', ctx).actions[0]).toEqual({ kind: 'CYCLE_BOARD_THEME' });
    const fig = parseUtterance('ত্রিভুজ আঁকো ৩, ৪, ৫ সেমি', ctx);
    expect(fig.actions[0]).toMatchObject({ kind: 'DRAW_FIGURE', figureKind: 'triangle', sizes: [3, 4, 5], unit: 'cm' });
    const rect = parseUtterance('আয়তক্ষেত্র আঁকো ৬ বাই ৪', ctx);
    expect(rect.actions[0]).toMatchObject({ kind: 'DRAW_FIGURE', figureKind: 'rectangle', sizes: [6, 4] });
    const circle = parseUtterance('বৃত্ত আঁকো ব্যাসার্ধ ৫', ctx);
    expect(circle.actions[0]).toMatchObject({ kind: 'DRAW_FIGURE', figureKind: 'circle', sizes: [5] });
    const square = parseUtterance('বর্গক্ষেত্র আঁকো ৪ সেমি', ctx);
    expect(square.actions[0]).toMatchObject({ kind: 'DRAW_FIGURE', figureKind: 'square', sizes: [4], unit: 'cm' });
    const parabola = parseUtterance('পরাবৃত্ত আঁকো', ctx);
    expect(parabola.actions[0]).toMatchObject({ kind: 'DRAW_FIGURE', figureKind: 'parabola', sizes: [1] });
    const hyperbola = parseUtterance('অধিবৃত্ত আঁকো', ctx);
    expect(hyperbola.actions[0]).toMatchObject({ kind: 'DRAW_FIGURE', figureKind: 'hyperbola', sizes: [1, 1] });
    const ellipse = parseUtterance('উপবৃত্ত আঁকো', ctx);
    expect(ellipse.actions[0]).toMatchObject({ kind: 'DRAW_FIGURE', figureKind: 'ellipse', sizes: [3, 2] });
    const table = parseUtterance('টেবিল আঁকো ৩ বাই ৪', ctx);
    expect(table.actions[0]).toMatchObject({ kind: 'DRAW_TABLE', rows: 3, cols: 4 });
  });

  it('a plain "draw a circle" still draws the shape, not a figure', () => {
    const result = parseUtterance('একটা বৃত্ত আঁকো', ctx);
    expect(result.actions[0]).toMatchObject({ kind: 'DRAW', shape: 'circle' });
  });
});
