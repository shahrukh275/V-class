// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { Stage } from '../src/components/Stage';
import { Classroom } from '../src/engine/classroom';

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
  root = null;
  host?.remove();
  host = null;
});

describe('the silicon teacher can be hidden (ADR-066)', () => {
  it('is shown by default and only reports a real change', () => {
    const c = new Classroom();
    expect(c.teacherHidden).toBe(false);
    expect(c.setTeacherHidden(true)).toBe(true);
    expect(c.teacherHidden).toBe(true);
    expect(c.setTeacherHidden(true)).toBe(false);
    expect(c.setTeacherHidden(false)).toBe(true);
  });

  it('rides in the snapshot and comes back with a saved class', () => {
    const c = new Classroom();
    c.setTeacherHidden(true);
    expect(c.snapshot().teacherHidden).toBe(true);
    const restored = new Classroom();
    restored.load(c.snapshot());
    expect(restored.teacherHidden).toBe(true);
    // an old file without the flag shows the teacher, because that is what it was saved with
    const old = new Classroom();
    old.load({ ...c.snapshot(), teacherHidden: undefined });
    expect(old.teacherHidden).toBe(false);
  });

  it('never draws a figure, and keeps the board in both states', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('ABC');
    const shown = render(createElement(Stage, { classroom: c, interactive: false }));
    expect(shown.querySelector('.teacher-photo, .leg, canvas, .avatar')).toBeNull();
    expect(shown.querySelector('svg text, svg path')).not.toBeNull();
    act(() => root?.unmount());
    root = null;

    c.setTeacherHidden(true);
    const hidden = render(createElement(Stage, { classroom: c, interactive: false }));
    expect(hidden.querySelector('.teacher-photo, .leg, canvas, .avatar')).toBeNull();
    expect(hidden.querySelector('svg text, svg path')).not.toBeNull();
  });

  it('still writes to the board while the teacher is hidden', () => {
    const c = new Classroom();
    c.setTeacherHidden(true);
    const before = c.board.live().length;
    c.say('লিখছি।');
    c.say('2x + 3 = 7');
    expect(c.board.live().length).toBeGreaterThan(before);
  });
});
