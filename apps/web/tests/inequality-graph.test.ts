// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { BoardLayer } from '../src/components/BoardLayer';
import { Classroom } from '../src/engine/classroom';
import { plotFunction, readInequality } from '../src/engine/math/plot';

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

describe('an inequality is drawn as a half-plane (ADR-144)', () => {
  it('reads the operator from every way a teacher writes it', () => {
    expect(readInequality('y < x^2 - 1')).toEqual({ op: '<', body: 'x^2 - 1' });
    expect(readInequality('y<=2x+3')).toEqual({ op: '<=', body: '2x+3' });
    expect(readInequality('y ≥ x')).toEqual({ op: '>=', body: 'x' });
    expect(readInequality('y =< 4')).toEqual({ op: '<=', body: '4' });
    expect(readInequality('x < 3')).toBeNull();
    expect(readInequality('x^2 - 1')).toBeNull();
  });

  it('keeps the boundary curve and says which side is kept', () => {
    const below = plotFunction('y < x^2 - 1');
    expect(below.ok).toBe(true);
    if (!below.ok) return;
    expect(below.plot.inequality).toBe('<');
    expect(below.plot.pretty).toBe('y < x² − 1');
    expect(below.plot.points.length).toBeGreaterThan(200);
    expect(below.plot.expression).toBe('y < x^2 - 1');

    const above = plotFunction('y >= 2x + 3');
    expect(above.ok).toBe(true);
    if (!above.ok) return;
    expect(above.plot.inequality).toBe('>=');
    // the caption prints the symbol a textbook writes
    expect(above.plot.pretty).toBe('y ≥ 2x + 3');
  });

  it('a plain function keeps no inequality, so nothing is shaded', () => {
    const fn = plotFunction('x^2 - 4');
    expect(fn.ok).toBe(true);
    if (fn.ok) expect(fn.plot.inequality).toBeUndefined();
  });

  it('refuses an inequality that is not y on the left, rather than drawing something else', () => {
    const vertical = plotFunction('x < 3');
    expect(vertical.ok).toBe(false);
    if (!vertical.ok) expect(vertical.error).toContain('y on the left');
  });

  it('the teacher can say it, and one undo takes the whole graph back', () => {
    const classroom = new Classroom();
    classroom.setDictationMode(false);
    const said = classroom.say('plot y < x^2 - 1');
    expect(said.parse.actions[0]).toEqual({ kind: 'PLOT', input: 'y < x^2-1' });
    expect(said.results[0].ok).toBe(true);
    const drawn = classroom.board.live().filter((object) => object.type === 'plot');
    expect(drawn).toHaveLength(1);
    expect(drawn[0].plot?.inequality).toBe('<');
    classroom.apply({ kind: 'UNDO' });
    expect(classroom.board.live().filter((object) => object.type === 'plot')).toHaveLength(0);
  });

  it('paints the shaded region, dashed for a strict boundary and closed for >=', () => {
    const strict = plotFunction('y < x^2 - 1');
    expect(strict.ok).toBe(true);
    if (!strict.ok) return;
    const below = render(
      createElement(BoardLayer, {
        objects: [
          {
            id: 'o1',
            type: 'plot',
            plot: strict.plot,
            text: strict.plot.expression,
            label: 'graph',
            geometry: { x: 40, y: 40, w: 460, h: 340, rotation: 0 },
            style: {},
            reveal: 1,
          },
        ],
        selected: [],
        interactive: false,
      } as never),
    );
    const region = below.querySelector('.plot-region');
    expect(region).not.toBeNull();
    // a strict < is dashed; the path closes back to the window edge
    expect(region?.getAttribute('d')?.endsWith('Z')).toBe(true);
    const boundary = below.querySelector('path[stroke-dasharray="9 6"]');
    expect(boundary).not.toBeNull();

    const closed = plotFunction('y >= 2x + 3');
    expect(closed.ok).toBe(true);
    if (!closed.ok) return;
    act(() => root?.unmount());
    host?.remove();
    const above = render(
      createElement(BoardLayer, {
        objects: [
          {
            id: 'o2',
            type: 'plot',
            plot: closed.plot,
            text: closed.plot.expression,
            label: 'graph',
            geometry: { x: 40, y: 40, w: 460, h: 340, rotation: 0 },
            style: {},
            reveal: 1,
          },
        ],
        selected: [],
        interactive: false,
      } as never),
    );
    expect(above.querySelector('.plot-region')?.getAttribute('data-inequality')).toBe('>=');
    expect(above.querySelector('path[stroke-dasharray="9 6"]')).toBeNull();
  });
});
