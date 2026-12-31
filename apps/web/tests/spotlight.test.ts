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

describe('spotlight', () => {
  it('clamps the circle to the board and rides in the snapshot', () => {
    const c = new Classroom();
    c.setSpotlight(-50, 900, 900);
    expect(c.spotlight).toEqual({ x: 0, y: 720, r: 600 });
    const restored = new Classroom();
    restored.load(c.snapshot());
    expect(restored.spotlight).toEqual({ x: 0, y: 720, r: 600 });
    restored.clearSpotlight();
    expect(restored.spotlight).toBeNull();
  });

  it('draws a dimming mask that both teacher and student can see', () => {
    const c = new Classroom();
    c.setSpotlight(640, 360, 180);
    const view = render(createElement(Stage, { classroom: c, interactive: false }));
    const overlay = view.querySelector('.board-spotlight');
    expect(overlay).not.toBeNull();
    expect(overlay?.querySelector('circle[fill="black"]')).not.toBeNull();
    expect(overlay?.querySelector('rect[mask]')).not.toBeNull();
  });
});
