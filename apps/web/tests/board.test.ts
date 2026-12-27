import { describe, expect, it, test } from 'vitest';
import { Board } from '../src/engine/board';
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
