import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { TEMPLATES, templateById } from '../src/engine/templates';

describe('ready-made lesson sheets', () => {
  it('ships a lesson, geometry and science sheet', () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(['lesson', 'geometry', 'science']);
    expect(templateById('geometry')?.subject).toBe('গণিত');
    expect(templateById('missing')).toBeNull();
  });

  it('inserts a sheet as ordinary objects and removes it with one undo', () => {
    const c = new Classroom();
    const made = c.applyTemplate('lesson');
    expect(made.length).toBeGreaterThan(3);
    expect(c.board.live()).toHaveLength(made.length);
    c.apply({ kind: 'UNDO' });
    expect(c.board.live()).toHaveLength(0);
  });

  it('places a new sheet below the writing already on the board', () => {
    const c = new Classroom();
    c.board.add({ type: 'text', text: 'old line', x: 60, y: 60, w: 300, h: 46 });
    const oldBottom = c.board.nextBottom(0);
    const made = c.applyTemplate('science');
    expect(Math.min(...made.map((o) => o.geometry.y))).toBeGreaterThanOrEqual(oldBottom);
  });
});
