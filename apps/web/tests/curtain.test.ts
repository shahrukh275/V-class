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

describe('board curtain', () => {
  it('rides in the snapshot and restores closed', () => {
    const c = new Classroom();
    c.toggleCurtain();
    expect(c.curtain).toBe(true);
    const restored = new Classroom();
    restored.load(c.snapshot());
    expect(restored.curtain).toBe(true);
    restored.toggleCurtain();
    expect(restored.curtain).toBe(false);
  });

  it('covers the student board and leaves the teacher a working view', () => {
    const c = new Classroom();
    c.setCurtain(true);
    const student = render(createElement(Stage, { classroom: c, interactive: false }));
    const cover = student.querySelector('.board-curtain');
    expect(cover).not.toBeNull();
    expect(cover?.classList.contains('board-curtain-teacher')).toBe(false);
    expect(cover?.textContent).toContain('the teacher covered the board');

    act(() => root?.unmount());
    student.remove();
    const teacher = render(createElement(Stage, { classroom: c, interactive: true }));
    const teacherCover = teacher.querySelector('.board-curtain');
    expect(teacherCover?.classList.contains('board-curtain-teacher')).toBe(true);
    expect(teacherCover?.textContent).toContain('students cannot see the board');
  });
});
