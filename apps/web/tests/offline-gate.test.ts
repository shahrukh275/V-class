// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OfflineLock } from '../src/components/OfflineLock';
import { clearOfflineFailures, lockOffline, offlineUnlocked } from '../src/engine/offline-lock';

const PASSWORD = 'a test passphrase, not the teacher password';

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

function submit(form: HTMLFormElement) {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  lockOffline();
  clearOfflineFailures();
});

describe('the offline class opens only with the password', () => {
  it('shows the lock and does not open on a wrong password', () => {
    const onUnlock = vi.fn();
    const box = render(createElement(OfflineLock, { onUnlock, verify: (value) => value === PASSWORD }));
    const input = box.querySelector('input') as HTMLInputElement;
    const form = box.querySelector('form') as HTMLFormElement;

    act(() => type(input, 'wrong password'));
    act(() => submit(form));

    expect(onUnlock).not.toHaveBeenCalled();
    expect(offlineUnlocked()).toBe(false);
    expect(box.textContent).toContain('ভুল পাসওয়ার্ড');
    expect(input.value).toBe('');
  });

  it('opens for the teacher password and stores only the unlock flag', () => {
    const onUnlock = vi.fn();
    const box = render(createElement(OfflineLock, { onUnlock, verify: (value) => value === PASSWORD }));
    const input = box.querySelector('input') as HTMLInputElement;
    const form = box.querySelector('form') as HTMLFormElement;

    act(() => type(input, PASSWORD));
    act(() => submit(form));

    expect(onUnlock).toHaveBeenCalledTimes(1);
    expect(offlineUnlocked()).toBe(true);
    const stored = Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i) ?? '')).join(' ');
    expect(stored).not.toContain(PASSWORD);
  });

  it('waits for an asynchronous password check', async () => {
    const onUnlock = vi.fn();
    const box = render(
      createElement(OfflineLock, { onUnlock, verify: async (value) => value === PASSWORD }),
    );
    const input = box.querySelector('input') as HTMLInputElement;
    const form = box.querySelector('form') as HTMLFormElement;

    act(() => type(input, PASSWORD));
    await act(async () => {
      submit(form);
      await Promise.resolve();
    });

    expect(onUnlock).toHaveBeenCalledTimes(1);
    expect(offlineUnlocked()).toBe(true);
  });

  it('never shows the password that is being typed', () => {
    const box = render(createElement(OfflineLock, { onUnlock: () => {}, verify: () => false }));
    const fields = [...box.querySelectorAll('input')];
    expect(fields).toHaveLength(1);
    expect(fields[0].type).toBe('password');
    expect(fields[0].getAttribute('type')).toBe('password');
    // no reveal control: the only button is the submit button
    const buttons = [...box.querySelectorAll('button')];
    expect(buttons).toHaveLength(1);
    expect(buttons[0].type).toBe('submit');
    // a screen reader reads the label, never the value
    expect(fields[0].getAttribute('aria-label')).toBeTruthy();
  });

  it('keeps the unlock button disabled while the field is empty', () => {
    const box = render(createElement(OfflineLock, { onUnlock: () => {}, verify: (value) => value === PASSWORD }));
    const button = box.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    act(() => type(box.querySelector('input') as HTMLInputElement, 'x'));
    expect(button.disabled).toBe(false);
  });
});
