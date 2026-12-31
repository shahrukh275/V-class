// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClassTimer } from '../src/components/ClassTimer';

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(createElement(ClassTimer, { onClose: () => {} })));
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.useRealTimers();
});

describe('the classroom timer', () => {
  it('starts at five minutes, counts down and stops at zero', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T10:00:00Z'));
    const box = render();
    expect(box.querySelector('.class-timer-clock')?.textContent).toBe('5:00');
    const start = [...box.querySelectorAll('button')].find((b) => /Start/.test(b.textContent ?? '')) as HTMLButtonElement;
    act(() => start.click());
    act(() => vi.advanceTimersByTime(60_000));
    expect(box.querySelector('.class-timer-clock')?.textContent).toBe('4:00');
    act(() => vi.advanceTimersByTime(240_000));
    expect(box.querySelector('.class-timer-clock')?.textContent).toContain('Time up');
  });

  it('a preset changes the starting time', () => {
    const box = render();
    const ten = [...box.querySelectorAll('.class-timer-presets button')].find((b) => /10/.test(b.textContent ?? '')) as HTMLButtonElement;
    act(() => ten.click());
    expect(box.querySelector('.class-timer-clock')?.textContent).toBe('10:00');
  });
});
