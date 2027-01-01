// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardDock } from '../src/components/BoardDock';
import { BoardNavigator } from '../src/components/BoardNavigator';
import { BoardToolbar } from '../src/components/BoardToolbar';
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

function longPage() {
  const c = new Classroom();
  for (let i = 0; i < 20; i += 1) {
    c.board.add({ type: 'text', text: `line ${i}`, x: 80, y: 80 + i * 90, w: 300, h: 46 });
  }
  return c;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('the teacher board is one page with menus above and a dock below', () => {
  it('shows every category above the board, once', () => {
    const host = render(createElement(BoardToolbar, { classroom: new Classroom() }));
    const labels = [...host.querySelectorAll('.board-menu summary')].map((el) => (el.textContent ?? '').replace(/^[^\u0980-\u09FFA-Za-z]+/, ''));
    expect(labels).toContain('টুল · Tools');
    expect(labels).toContain('জ্যামিতি · Geometry');
    expect(labels).toContain('লেখা · Writing on');
    expect(labels).toContain('বোর্ড · Board');
    // undo, redo, duster, pen, highlight, shape snap, laser — one row, no wrapping
    expect(host.querySelectorAll('.board-toolbar-history button')).toHaveLength(7);
  });

  it('offers a minimap only when the written page is taller than the window', () => {
    const empty = render(createElement(BoardNavigator, { classroom: new Classroom() }));
    expect(empty.querySelector('[role="slider"]')).toBeNull();
    act(() => root?.unmount());
    host?.remove();

    const c = longPage();
    const full = render(createElement(BoardNavigator, { classroom: c }));
    const slider = full.querySelector('[role="slider"]') as HTMLElement;
    expect(slider).toBeTruthy();
    expect(full.querySelectorAll('.board-nav-mark').length).toBe(20);
    c.scrollBoardTo(c.maxBoardScroll);
    act(() => root?.render(createElement(BoardNavigator, { classroom: c })));
    expect(slider.getAttribute('aria-valuenow')).not.toBe('0');
  });

  it('keeps full screen and minimize in the dock, not in the menu', () => {
    const c = longPage();
    const onFocus = vi.fn();
    const onMinimize = vi.fn();
    const host = render(createElement(BoardDock, { classroom: c, mode: 'normal', onFocus, onMinimize }));
    expect(host.textContent).toContain('পাতা · page');
    expect(host.querySelector('.board-taskbar')).toBeTruthy();
    expect(host.querySelector('.board-dock-scroll')).toBeNull();
    expect(host.querySelectorAll('.object-tools').length).toBe(0);
    c.select([c.board.live()[0].id]);
    act(() => root?.render(createElement(BoardDock, { classroom: c, mode: 'normal', onFocus, onMinimize })));
    expect(host.querySelectorAll('.object-tools').length).toBe(1);
    const buttons = [...host.querySelectorAll('button')];
    act(() => (buttons.find((b) => /Full screen/.test(b.textContent ?? '')) as HTMLButtonElement).click());
    act(() => (buttons.find((b) => /Minimize/.test(b.textContent ?? '')) as HTMLButtonElement).click());
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onMinimize).toHaveBeenCalledTimes(1);
  });
});
