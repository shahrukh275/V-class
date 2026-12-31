// @vitest-environment jsdom
import { createElement } from 'react';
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

function pinBox(svg: Element) {
  svg.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
}

function pointer(type: string, x: number, y: number, pointerId = 5) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
  Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  Object.defineProperty(event, 'button', { value: 0 });
  return event;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('a tap while moving a selection places it', () => {
  it('reports the tapped point without clearing the selection', () => {
    const c = new Classroom();
    const line = c.board.add({ type: 'text', text: 'one', x: 100, y: 100, w: 200, h: 46 });
    c.select([line.id]);
    const onBoardClick = vi.fn();
    const onSelect = vi.fn();
    const box = render(
      createElement(BoardLayer, {
        objects: c.board.live(),
        selected: c.selected,
        interactive: true,
        tool: 'select',
        placing: true,
        onBoardClick,
        onSelect,
      }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);

    act(() => {
      svg.dispatchEvent(pointer('pointerdown', 640, 360));
      svg.dispatchEvent(pointer('pointerup', 640, 360));
    });

    expect(onBoardClick).toHaveBeenCalledWith({ x: 640, y: 360 });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('places at a tap over another object without changing the selection', () => {
    const c = new Classroom();
    const line = c.board.add({ type: 'text', text: 'one', x: 100, y: 100, w: 200, h: 46 });
    c.board.add({ type: 'text', text: 'other', x: 500, y: 300, w: 200, h: 46 });
    c.select([line.id]);
    const onBoardClick = vi.fn();
    const onSelect = vi.fn();
    const box = render(
      createElement(BoardLayer, {
        objects: c.board.live(),
        selected: c.selected,
        interactive: true,
        tool: 'select',
        placing: true,
        onBoardClick,
        onSelect,
      }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const other = [...box.querySelectorAll('g.board-object')].find((g) => g.textContent?.includes('other')) as Element;

    act(() => {
      other.dispatchEvent(pointer('pointerdown', 520, 320));
      other.dispatchEvent(pointer('pointerup', 520, 320));
    });

    expect(onBoardClick).toHaveBeenCalledWith({ x: 520, y: 320 });
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('dragging one line of a paragraph moves only that line', () => {
  it('detaches the line under the finger on the first movement', () => {
    const c = new Classroom();
    const original = c.board.add({
      type: 'text',
      text: 'alpha\nbeta\ngamma',
      x: 100,
      y: 100,
      w: 360,
      h: 46,
      style: { fontSize: 30 },
    });
    const onSelectLine = vi.fn((id: string, index: number) => c.selectLine(id, index));
    const onMoveObject = vi.fn((id: string, dx: number, dy: number) => c.dragObject(id, dx, dy));
    const onSelect = vi.fn((id: string | null) => c.select(id ? [id] : []));

    const box = render(
      createElement(BoardLayer, {
        objects: c.board.live(),
        selected: c.selected,
        interactive: true,
        tool: 'select',
        onSelect,
        onSelectLine,
        onMoveObject,
        onMoveStart: () => c.beginMove(),
        onMoveEnd: () => c.endMove(),
      }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const grab = box.querySelector('.board-object rect[aria-hidden]') as Element;

    act(() => {
      // line 1 ("beta") is painted at y 143.5–186.1; press inside it
      grab.dispatchEvent(pointer('pointerdown', 200, 158));
      grab.dispatchEvent(pointer('pointermove', 260, 188));
      grab.dispatchEvent(pointer('pointerup', 260, 188));
    });

    expect(onSelectLine).toHaveBeenCalledWith(original.id, 1);
    const live = c.board.live();
    const beta = live.find((o) => o.text === 'beta')!;
    expect(beta.geometry).toMatchObject({ x: 160, y: 174 });
    expect(live.find((o) => o.text === 'alpha')?.geometry).toMatchObject({ x: 100, y: 100 });
    expect(live.find((o) => o.text === 'gamma')?.geometry).toMatchObject({ x: 100, y: 186 });
    // the whole detach + drag is one undo step back to the paragraph
    expect(c.board.undo()).toBe(true);
    expect(c.board.live()).toHaveLength(1);
    expect(c.board.live()[0].text).toBe('alpha\nbeta\ngamma');
  });

  it('drags a selected paragraph as one block, without pulling a line out', () => {
    const c = new Classroom();
    const original = c.board.add({
      type: 'text',
      text: 'alpha\nbeta',
      x: 100,
      y: 100,
      w: 360,
      h: 46,
      style: { fontSize: 30 },
    });
    c.select([original.id]);
    const onSelectLine = vi.fn((id: string, index: number) => c.selectLine(id, index));

    const box = render(
      createElement(BoardLayer, {
        objects: c.board.live(),
        selected: c.selected,
        interactive: true,
        tool: 'select',
        onSelect: (id: string | null) => c.select(id ? [id] : []),
        onSelectLine,
        onMoveObject: (id: string, dx: number, dy: number) => c.dragObject(id, dx, dy),
        onMoveStart: () => c.beginMove(),
        onMoveEnd: () => c.endMove(),
      }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const grab = box.querySelector('.board-object rect[aria-hidden]') as Element;

    act(() => {
      grab.dispatchEvent(pointer('pointerdown', 200, 158));
      grab.dispatchEvent(pointer('pointermove', 260, 188));
      grab.dispatchEvent(pointer('pointerup', 260, 188));
    });

    expect(onSelectLine).not.toHaveBeenCalled();
    expect(c.board.live()).toHaveLength(1);
    expect(c.board.live()[0]).toMatchObject({ text: 'alpha\nbeta', geometry: { x: 160, y: 130 } });
    expect(c.board.undo()).toBe(true);
    expect(c.board.live()[0].geometry).toMatchObject({ x: 100, y: 100 });
  });

  it('a tap with no movement only selects the paragraph, it does not split it', () => {
    const c = new Classroom();
    const original = c.board.add({
      type: 'text',
      text: 'alpha\nbeta',
      x: 100,
      y: 100,
      w: 360,
      h: 46,
      style: { fontSize: 30 },
    });
    const onSelectLine = vi.fn((id: string, index: number) => c.selectLine(id, index));

    const box = render(
      createElement(BoardLayer, {
        objects: c.board.live(),
        selected: c.selected,
        interactive: true,
        tool: 'select',
        onSelect: (id: string | null) => c.select(id ? [id] : []),
        onSelectLine,
        onMoveObject: (id: string, dx: number, dy: number) => c.dragObject(id, dx, dy),
      }),
    );
    const svg = box.querySelector('svg') as Element;
    pinBox(svg);
    const grab = box.querySelector('.board-object rect[aria-hidden]') as Element;

    act(() => {
      grab.dispatchEvent(pointer('pointerdown', 200, 115));
      grab.dispatchEvent(pointer('pointerup', 200, 115));
    });

    expect(onSelectLine).not.toHaveBeenCalled();
    expect(c.board.live()).toHaveLength(1);
    expect(c.selected).toEqual([original.id]);
  });
});
