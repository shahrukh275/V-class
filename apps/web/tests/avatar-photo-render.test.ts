// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { AvatarLayer } from '../src/components/AvatarLayer';
import { Classroom } from '../src/engine/classroom';
import { teacherFigure } from '../src/engine/figure';
import { BOARD_HEIGHT } from '../src/engine/types';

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

const PHOTO = 'data:image/jpeg;base64,' + 'A'.repeat(300);

describe('the teacher stands as their own photograph (ADR-064)', () => {
  it('draws the illustration when there is no photo', () => {
    const c = new Classroom();
    const el = render(createElement(AvatarLayer, { avatar: c.avatarView(), scale: 0.45, interactive: false, photo: '' }));
    expect(el.querySelector('image')).toBeNull();
    expect(el.querySelector('.leg')).not.toBeNull();
  });

  it('draws the photo as a standing bust sized to the figure, and keeps the drawing out', () => {
    const c = new Classroom();
    const el = render(createElement(AvatarLayer, { avatar: c.avatarView(), scale: 0.45, interactive: false, photo: PHOTO }));
    const image = el.querySelector('image');
    expect(image?.getAttribute('href')).toBe(PHOTO);
    const figure = teacherFigure(BOARD_HEIGHT * 0.8, BOARD_HEIGHT * 0.8);
    expect(Number(image?.getAttribute('height'))).toBeGreaterThan(figure.height * 0.6);
    expect(el.querySelector('.leg')).toBeNull();
    expect(el.querySelector('.teacher-photo')).not.toBeNull();
  });

  it('has no mat or frame line, and fades into the board at the bottom (ADR-067)', () => {
    const c = new Classroom();
    const el = render(createElement(AvatarLayer, { avatar: c.avatarView(), scale: 0.45, interactive: false, photo: PHOTO }));
    const group = el.querySelector('.teacher-photo');
    // the white card that made the teacher look like a propped-up photo is gone
    const mats = Array.from(group?.querySelectorAll('rect') ?? []).filter(
      (r) => r.getAttribute('fill') === 'rgba(247, 251, 255, 0.92)',
    );
    expect(mats).toHaveLength(0);
    // an oval head-and-shoulders mask, not a rounded rectangle
    expect(group?.querySelector('clipPath ellipse')).not.toBeNull();
    expect(group?.querySelector('mask')).not.toBeNull();
    expect(group?.querySelector('linearGradient, lineargradient')).not.toBeNull();
    // and a floor shadow so the bust stands on the board rather than floating
    expect(group?.querySelectorAll('ellipse').length).toBeGreaterThanOrEqual(2);
  });
});
