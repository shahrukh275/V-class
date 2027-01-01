// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JoinView } from '../src/views/JoinView';

const SHARE = 'a1b2c3d4e5f60718';

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(element: ReturnType<typeof createElement>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(element));
  return host;
}

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('a student joins from a phone without typing anything long', () => {
  it('turns a pasted link into the student page', () => {
    const onJoin = vi.fn();
    const box = render(createElement(JoinView, { onJoin }));
    act(() =>
      type(
        box.querySelector('input') as HTMLInputElement,
        `http://192.168.0.12:12000/?view=student&room=l9#s=${SHARE}`,
      ),
    );
    const button = [...box.querySelectorAll('button')].find((b) => b.textContent?.includes('join')) as HTMLButtonElement;
    act(() => button.click());
    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(onJoin.mock.calls[0][0]).toContain(`#s=${SHARE}`);
    expect(onJoin.mock.calls[0][0]).toContain('room=l9');
  });

  it('says so instead of joining on something that is not a class link', () => {
    const onJoin = vi.fn();
    const box = render(createElement(JoinView, { onJoin }));
    act(() => type(box.querySelector('input') as HTMLInputElement, 'javascript:alert(1)'));
    const button = [...box.querySelectorAll('button')].find((b) => b.textContent?.includes('join')) as HTMLButtonElement;
    act(() => button.click());
    expect(onJoin).not.toHaveBeenCalled();
    expect(box.textContent).toContain('লিংকটা পড়া গেল না');
  });

  it('offers only pasting where the browser has no barcode scanner', () => {
    const box = render(createElement(JoinView, { onJoin: () => {} }));
    expect(box.textContent).toContain('স্ক্যানার নেই');
    expect([...box.querySelectorAll('button')].some((b) => b.textContent?.includes('QR'))).toBe(false);
    expect(box.querySelector('input')).not.toBeNull();
  });
});
