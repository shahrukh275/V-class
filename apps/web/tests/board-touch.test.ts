// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardLayer } from '../src/components/BoardLayer';
import { Classroom } from '../src/engine/classroom';
import { readPointerHints, touchFirst } from '../src/engine/device';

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

function pinBox(svg: Element) {
  svg.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
}

/** jsdom has no PointerEvent constructor, so the fields the board reads are attached by hand. */
function pointer(type: string, x: number, y: number, pointerType = 'touch', pointerId = 7) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  Object.defineProperty(event, 'button', { value: 0 });
  return event;
}

const surfaceOf = (svg: Element) => svg.querySelector('[data-board-surface]') as Element;

describe('a finger or a pen writes on the board', () => {
  it('keeps the stroke when the browser fires pointerleave mid-drag', () => {
    const onStroke = vi.fn();
    const box = render(
      createElement(BoardLayer, { objects: [], selected: [], interactive: true, tool: 'chalk', onStroke }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const surface = surfaceOf(svg);
    act(() => {
      surface.dispatchEvent(pointer('pointerdown', 400, 300));
      for (let i = 1; i <= 5; i += 1) surface.dispatchEvent(pointer('pointermove', 400 + i * 9, 300 + i * 4));
      // Chrome fires this on a touch drag while the finger is still down; it used to throw the stroke away
      svg.dispatchEvent(pointer('pointerleave', 445, 320));
      for (let i = 6; i <= 9; i += 1) surface.dispatchEvent(pointer('pointermove', 400 + i * 9, 300 + i * 4));
      surface.dispatchEvent(pointer('pointerup', 481, 336));
    });
    expect(onStroke).toHaveBeenCalledTimes(1);
    const points = onStroke.mock.calls[0][0] as { x: number; y: number }[];
    expect(points.length).toBeGreaterThanOrEqual(9);
  });

  it('writes over an existing line: chalk starts on top of an object too', () => {
    const classroom = new Classroom();
    const written = classroom.chalk([
      { x: 100, y: 100 },
      { x: 300, y: 140 },
    ]);
    expect(written).not.toBeNull();
    const onStroke = vi.fn();
    const box = render(
      createElement(BoardLayer, {
        objects: classroom.board.live(),
        selected: [],
        interactive: true,
        tool: 'chalk',
        onStroke,
      }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const objects = box.querySelectorAll('[data-board-surface]');
    const painted = box.querySelector('.board-object, g[style*="grab"]') ?? objects[0];
    act(() => {
      painted.dispatchEvent(pointer('pointerdown', 150, 120));
      painted.dispatchEvent(pointer('pointermove', 160, 130));
      painted.dispatchEvent(pointer('pointermove', 170, 140));
      painted.dispatchEvent(pointer('pointerup', 170, 140));
    });
    expect(onStroke).toHaveBeenCalledTimes(1);
  });

  it('a second finger does not start a second stroke while one is running', () => {
    const onStroke = vi.fn();
    const box = render(
      createElement(BoardLayer, { objects: [], selected: [], interactive: true, tool: 'chalk', onStroke }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const surface = surfaceOf(svg);
    act(() => {
      surface.dispatchEvent(pointer('pointerdown', 200, 200, 'touch', 1));
      surface.dispatchEvent(pointer('pointermove', 210, 205, 'touch', 1));
      // a palm lands: it must be ignored, not end the first stroke
      surface.dispatchEvent(pointer('pointerdown', 600, 500, 'touch', 2));
      surface.dispatchEvent(pointer('pointermove', 220, 210, 'touch', 1));
      surface.dispatchEvent(pointer('pointerup', 220, 210, 'touch', 1));
    });
    expect(onStroke).toHaveBeenCalledTimes(1);
  });
});

describe('moving your own writing with a finger', () => {
  const strokeBoard = () => {
    const classroom = new Classroom();
    classroom.chalk([
      { x: 200, y: 200 },
      { x: 600, y: 260 },
    ]);
    return classroom;
  };

  it('a press anywhere in the box of a line grabs it, not just on the thin path', () => {
    const onMoveObject = vi.fn();
    const classroom = strokeBoard();
    const box = render(
      createElement(BoardLayer, {
        objects: classroom.board.live(),
        selected: [],
        interactive: true,
        tool: 'select',
        onMoveObject,
      }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const grab = box.querySelector('.board-object rect[aria-hidden]') as Element;
    expect(grab.getAttribute('pointer-events')).toBe('all');
    act(() => {
      grab.dispatchEvent(pointer('pointerdown', 400, 230, 'touch', 11));
      grab.dispatchEvent(pointer('pointermove', 430, 250, 'touch', 11));
      grab.dispatchEvent(pointer('pointermove', 460, 270, 'touch', 11));
      grab.dispatchEvent(pointer('pointerup', 460, 270, 'touch', 11));
    });
    expect(onMoveObject).toHaveBeenCalled();
  });

  it('the same box never steals the chalk', () => {
    const classroom = strokeBoard();
    const box = render(
      createElement(BoardLayer, {
        objects: classroom.board.live(),
        selected: [],
        interactive: true,
        tool: 'chalk',
        onStroke: () => {},
      }),
    );
    const grab = box.querySelector('.board-object rect[aria-hidden]') as Element;
    expect(grab.getAttribute('pointer-events')).toBe('none');
  });
});

describe('which devices write with a finger', () => {
  it('a phone is touch-first, a mouse laptop is not', () => {
    expect(touchFirst({ coarse: true, fine: false, maxTouchPoints: 5, androidWebView: false })).toBe(true);
    expect(touchFirst({ coarse: false, fine: true, maxTouchPoints: 0, androidWebView: false })).toBe(false);
    // a touchscreen laptop with a mouse attached keeps the hand tool
    expect(touchFirst({ coarse: false, fine: true, maxTouchPoints: 10, androidWebView: false })).toBe(false);
    // the Android shell is touch-first even when the WebView reports a fine pointer
    expect(touchFirst({ coarse: false, fine: true, maxTouchPoints: 10, androidWebView: true })).toBe(true);
  });

  it('reads the hints without throwing when matchMedia is missing', () => {
    const fake = {
      navigator: { maxTouchPoints: 0, userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' },
    } as unknown as Window & typeof globalThis;
    const hints = readPointerHints(fake);
    expect(hints).toEqual({ coarse: false, fine: false, maxTouchPoints: 0, androidWebView: false });
  });
});

describe('a board that never receives the event still writes', () => {
  it('rescues a stroke when the svg gets no pointerdown at all', async () => {
    const onStroke = vi.fn();
    const box = render(
      createElement(BoardLayer, { objects: [], selected: [], interactive: true, tool: 'chalk', onStroke }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    // an element lying over the board swallows the events; the window still hears them
    const cover = document.createElement('div');
    box.appendChild(cover);
    act(() => {
      cover.dispatchEvent(pointer('pointerdown', 500, 300, 'touch', 21));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 90));
    });
    act(() => {
      for (let i = 1; i <= 6; i += 1) {
        window.dispatchEvent(pointer('pointermove', 500 + i * 10, 300 + i * 5, 'touch', 21));
      }
      window.dispatchEvent(pointer('pointerup', 560, 330, 'touch', 21));
    });
    expect(onStroke).toHaveBeenCalledTimes(1);
    expect(onStroke.mock.calls[0][0].length).toBeGreaterThan(1);
  });

  it('does not draw when the ordinary handlers already took the stroke', async () => {
    const onStroke = vi.fn();
    const box = render(
      createElement(BoardLayer, { objects: [], selected: [], interactive: true, tool: 'chalk', onStroke }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const surface = surfaceOf(svg);
    act(() => {
      surface.dispatchEvent(pointer('pointerdown', 400, 300));
      surface.dispatchEvent(pointer('pointermove', 420, 310));
      surface.dispatchEvent(pointer('pointerup', 440, 320));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 90));
    });
    expect(onStroke).toHaveBeenCalledTimes(1);
  });

  it('leaves a toolbar button alone', async () => {
    const onStroke = vi.fn();
    const box = render(
      createElement(BoardLayer, { objects: [], selected: [], interactive: true, tool: 'chalk', onStroke }),
    );
    pinBox(box.querySelector('svg') as Element);
    const button = document.createElement('button');
    box.appendChild(button);
    act(() => {
      button.dispatchEvent(pointer('pointerdown', 500, 300, 'touch', 33));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 90));
    });
    expect(onStroke).not.toHaveBeenCalled();
  });
});
