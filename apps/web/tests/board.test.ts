import { describe, expect, it } from 'vitest';
import { Board } from '../src/engine/board';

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
