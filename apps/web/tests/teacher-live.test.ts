// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { Stage } from '../src/components/Stage';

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

const STREAM = { id: 'teacher-camera', getTracks: () => [] } as unknown as MediaStream;

describe('the teacher\'s own camera on the student stage (ADR-069)', () => {
  it('shows the camera instead of any drawn figure', () => {
    const c = new Classroom();
    const el = render(createElement(Stage, { classroom: c, interactive: false, teacherLive: STREAM }));
    const live = el.querySelector('video.teacher-live');
    expect(live).not.toBeNull();
    expect(el.querySelector('.avatar')).toBeNull();
    expect(el.querySelector('.avatar-canvas')).toBeNull();
  });

  it('draws the figure again when no camera is connected', () => {
    const c = new Classroom();
    const el = render(createElement(Stage, { classroom: c, interactive: false }));
    expect(el.querySelector('video.teacher-live')).toBeNull();
    expect(el.querySelector('.avatar')).not.toBeNull();
  });

  it('keeps the stage empty when the teacher is hidden, camera or not', () => {
    const c = new Classroom();
    c.setTeacherHidden(true);
    const el = render(createElement(Stage, { classroom: c, interactive: false, teacherLive: STREAM }));
    expect(el.querySelector('video.teacher-live')).toBeNull();
    expect(el.querySelector('.avatar')).toBeNull();
    expect(el.querySelector('svg.board, .board-surface')).not.toBeNull();
  });
});
