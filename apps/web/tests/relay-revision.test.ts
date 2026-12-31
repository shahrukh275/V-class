// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPublisher, relayStatus } from '../src/relay';
import type { ClassroomSnapshot } from '../src/engine/types';

const snapshot = (text: string) => ({ schema: 1, objects: [{ id: text }] } as unknown as ClassroomSnapshot);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the publisher numbers every snapshot', () => {
  it('sends an increasing x-vclass-revision header', async () => {
    const headers: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      headers.push(new Headers(init?.headers).get('x-vclass-revision') ?? '');
      return new Response(JSON.stringify({ seq: headers.length, viewers: 0 }), { status: 200 });
    }));
    const publisher = createPublisher({ base: 'http://relay.test', room: 'r', token: 't' }, 5);
    publisher.send(snapshot('one'));
    await wait(30);
    publisher.send(snapshot('two'));
    await wait(30);
    publisher.stop();

    expect(headers.slice(0, 2)).toEqual(['1', '2']);
  });

  it('treats a stale snapshot as dropped, not as another teacher', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ error: 'stale snapshot', seq: 7 }),
      { status: 409 },
    )));
    const publisher = createPublisher({ base: 'http://relay.test', room: 'r', token: 't' }, 5);
    publisher.send(snapshot('old'));
    await wait(30);

    expect(relayStatus().phase).toBe('publishing');
    expect(relayStatus().message).not.toContain('another teacher');
    publisher.stop();
  });
});
