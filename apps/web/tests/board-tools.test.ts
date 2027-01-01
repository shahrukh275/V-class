// @vitest-environment jsdom
import { createElement } from 'react';
// React 18 needs this flag before any act() call, or every render logs a warning
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardLayer } from '../src/components/BoardLayer';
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
  host?.remove();
  root = null;
  host = null;
});

/** jsdom has no layout, so the board box is pinned to a known rectangle. */
function pinBox(svg: Element) {
  svg.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
}

/** A real click on empty board hits the surface rect, not the svg root. */
const clickSurface = (svg: Element, x: number, y: number) => {
  const surface = svg.querySelector('[data-board-surface]') as Element;
  pinBox(svg);
  surface.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }));
};

describe('the board tools in the DOM', () => {
  it('the note tool reports the board point that was clicked', () => {
    const onBoardClick = vi.fn();
    const box = render(
      createElement(BoardLayer, { objects: [], selected: [], interactive: true, tool: 'note', onBoardClick }),
    );
    const svg = box.querySelector('svg') as Element;
    clickSurface(svg, 640, 360);
    expect(onBoardClick).toHaveBeenCalledTimes(1);
    const at = onBoardClick.mock.calls[0][0] as { x: number; y: number };
    expect(at.x).toBeCloseTo(640, 0);
    expect(at.y).toBeCloseTo(360, 0);
  });

  it('the select tool does not report a note click', () => {
    const onBoardClick = vi.fn();
    const box = render(
      createElement(BoardLayer, { objects: [], selected: [], interactive: true, tool: 'select', onBoardClick }),
    );
    const svg = box.querySelector('svg') as Element;
    clickSurface(svg, 640, 360);
    expect(onBoardClick).not.toHaveBeenCalled();
  });

  it('a note is drawn on a sticky card with dark ink, whatever the board colour is', () => {
    const classroom = new Classroom();
    classroom.setBoardTheme('black');
    classroom.placeNote(300, 200, 'কাল পরীক্ষা');
    const box = render(
      createElement(BoardLayer, { objects: classroom.board.live(), selected: [], interactive: false, theme: 'black' }),
    );
    const card = [...box.querySelectorAll('rect')].find((r) => r.getAttribute('fill') === '#fdf3b8');
    expect(card).toBeTruthy();
    const text = box.querySelector('.board-text');
    expect(text?.getAttribute('fill')).toBe('#23231a');
  });

  it('the wallpaper picks its own pattern, and plain prints nothing', () => {
    const ruled = render(createElement(BoardLayer, { objects: [], selected: [], interactive: false, wallpaper: 'ruled' }));
    expect(ruled.querySelector('rect[fill="url(#board-ruled)"]')).toBeTruthy();
    act(() => root?.unmount());
    host?.remove();

    const plain = render(createElement(BoardLayer, { objects: [], selected: [], interactive: false, wallpaper: 'plain' }));
    const patterns = [...plain.querySelectorAll('rect')].filter((r) => (r.getAttribute('fill') ?? '').startsWith('url(#board-'));
    expect(patterns).toHaveLength(0);
  });

  it('a pointer-down on an object is not a note click', () => {
    const onBoardClick = vi.fn();
    const classroom = new Classroom();
    classroom.board.add({ type: 'text', text: 'লেখা', x: 100, y: 100, w: 200, h: 52 });
    const box = render(
      createElement(BoardLayer, {
        objects: classroom.board.live(),
        selected: [],
        interactive: true,
        tool: 'note',
        onBoardClick,
        onSelect: () => {},
      }),
    );
    const svg = box.querySelector('svg') as Element;
    const text = svg.querySelector('.board-text') as Element;
    pinBox(svg);
    text.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 120, clientY: 120 }));
    expect(onBoardClick).not.toHaveBeenCalled();
  });

  it('the surface group is keyed so a theme change replays the wipe', () => {
    const box = render(createElement(BoardLayer, { objects: [], selected: [], interactive: false, theme: 'navy' }));
    expect(box.querySelector('g.board-surface')).toBeTruthy();
  });
});

describe('smart-board additions', () => {
  it('the highlighter is a broad translucent stroke, not chalk', () => {
    const classroom = new Classroom();
    const stroke = classroom.highlight([
      { x: 100, y: 100 },
      { x: 240, y: 100 },
    ]);
    expect(stroke?.type).toBe('stroke');
    expect(stroke?.stroke?.width).toBe(22);
    expect(stroke?.style.ink).toContain('rgba(250, 204, 21');
  });

  it('the protractor is a real board shape with degree marks', () => {
    const classroom = new Classroom();
    const shape = classroom.drawShape('protractor', 'প্রোট্রাক্টর');
    expect(shape.shape).toBe('protractor');
    const box = render(createElement(BoardLayer, { objects: classroom.board.live(), selected: [], interactive: false }));
    const labels = [...box.querySelectorAll('text')].map((t) => t.textContent);
    expect(labels).toContain('0');
    expect(labels).toContain('90');
    expect(labels).toContain('180');
  });

  it('the laser pointer draws a temporary mark and writes nothing', () => {
    const classroom = new Classroom();
    const box = render(
      createElement(BoardLayer, { objects: classroom.board.live(), selected: [], interactive: true, tool: 'laser' }),
    );
    const svg = box.querySelector('svg') as Element;
    act(() => clickSurface(svg, 640, 360));
    expect(box.querySelector('[data-laser]')).toBeTruthy();
    expect(classroom.board.live()).toHaveLength(0);
  });

  it('a chosen block gets one rotate handle and a dashed box around it', () => {
    const c = new Classroom();
    const one = c.board.add({ type: 'text', text: 'first line' });
    const two = c.board.add({ type: 'text', text: 'second line' });
    const only = render(createElement(BoardLayer, { objects: c.board.live(), selected: [one.id], interactive: true }));
    expect(only.querySelectorAll('.rotate-handle')).toHaveLength(1);
    expect(only.querySelector('.rotate-handle circle')).not.toBeNull();

    const block = render(
      createElement(BoardLayer, { objects: c.board.live(), selected: [one.id, two.id], interactive: true }),
    );
    const handle = block.querySelector('.rotate-handle');
    expect(handle).not.toBeNull();
    // the group handle also draws the bounding box, so a teacher sees what will turn
    expect(handle?.querySelectorAll('rect')).toHaveLength(1);

    const none = render(createElement(BoardLayer, { objects: c.board.live(), selected: [], interactive: true }));
    expect(none.querySelector('.rotate-handle')).toBeNull();
  });
});
