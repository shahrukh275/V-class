// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { StudentHomework } from '../src/components/StudentHomework';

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
  history.replaceState({}, '', '/');
});

function openInRoom() {
  history.replaceState({}, '', '/?relay=https%3A%2F%2Fgateway.test&room=s_a_room1');
}

describe('the student homework card', () => {
  it('stays out of the way when nothing is set', async () => {
    openInRoom();
    globalThis.fetch = (async () => new Response(JSON.stringify({ assignments: [] }), { status: 200 })) as typeof fetch;
    let el: HTMLDivElement | null = null;
    await act(async () => {
      el = render(createElement(StudentHomework, { hasRelay: true }));
    });
    expect(el!.querySelector('.student-homework')).toBeNull();
  });

  it('shows the work that is open and hands an answer in', async () => {
    openInRoom();
    const bodies: unknown[] = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/open')) {
        return new Response(
          JSON.stringify({ assignments: [{ id: 'a1', title: 'অনুশীলনী ৩.২', instructions: '১-৫', dueAt: 0, answers: 2 }] }),
          { status: 200 },
        );
      }
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ ok: true, replaced: false }), { status: 200 });
    }) as unknown as typeof fetch;

    let el: HTMLDivElement | null = null;
    await act(async () => {
      el = render(createElement(StudentHomework, { hasRelay: true }));
    });
    const card = el!.querySelector('.student-homework');
    expect(card?.textContent).toContain('অনুশীলনী ৩.২');

    const open = el!.querySelector('.homework-open') as HTMLButtonElement;
    await act(async () => open.click());

    const name = el!.querySelector('.homework-answer input') as HTMLInputElement;
    const text = el!.querySelector('.homework-answer textarea') as HTMLTextAreaElement;
    const change = (node: HTMLElement, value: string) => {
      const setter = Object.getOwnPropertyDescriptor(
        node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
        'value',
      )?.set;
      setter?.call(node, value);
      node.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await act(async () => {
      change(name, 'রহিম ');
      change(text, '১। x = ২');
    });

    const submit = Array.from(el!.querySelectorAll('.homework-answer button')).at(-1) as HTMLButtonElement;
    await act(async () => {
      submit.click();
    });

    expect(bodies).toEqual([{ name: 'রহিম', text: '১। x = ২' }]);
  });
});
