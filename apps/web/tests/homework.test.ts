import { afterEach, describe, expect, it } from 'vitest';
import {
  checkSubmission,
  closeAssignment,
  createAssignment,
  fetchAssignments,
  fetchOpenAssignments,
  submitAnswer,
} from '../src/homework';

const originalWindow = (globalThis as { window?: unknown }).window;
const originalSession = (globalThis as { sessionStorage?: unknown }).sessionStorage;
const originalLocal = (globalThis as { localStorage?: unknown }).localStorage;

function onlineWindow() {
  const storage = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    location: { search: '?relay=https%3A%2F%2Fgateway.test&room=s_a_0123456789abcdef', hash: '', origin: 'https://gateway.test' },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  };
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (key: string) => (key === 'vclass-token' ? 'teacher-a' : null),
    setItem: () => {},
  };
  (globalThis as { localStorage?: unknown }).localStorage = (globalThis as { window?: { localStorage?: unknown } }).window
    ?.localStorage;
}

afterEach(() => {
  (globalThis as { window?: unknown }).window = originalWindow;
  (globalThis as { sessionStorage?: unknown }).sessionStorage = originalSession;
  (globalThis as { localStorage?: unknown }).localStorage = originalLocal;
});

describe('the homework client', () => {
  it('reads what is set without a teacher token and without answers', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ assignments: [{ id: 'a1', title: 'অনুশীলনী', instructions: '', dueAt: 0, answers: 2 }] }), {
        status: 200,
      });
    }) as typeof fetch;

    const list = await fetchOpenAssignments();

    expect(calls[0].url).toBe('https://gateway.test/api/gateway/assignments/s_a_0123456789abcdef/open');
    expect(calls[0].init?.headers).toBeUndefined();
    expect(list?.[0].title).toBe('অনুশীলনী');
    expect(JSON.stringify(list)).not.toContain('submissions');
  });

  it('hands an answer in with the name trimmed, and says whether it replaced one', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ ok: true, replaced: true }), { status: 200 });
    }) as typeof fetch;

    const result = await submitAnswer('a1', '  রহিম   আহমেদ ', '  উত্তর  ');

    expect(calls[0].url.endsWith('/a1/submit')).toBe(true);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: 'রহিম আহমেদ', text: 'উত্তর' });
    expect(result.replaces).toBe(true);
  });

  it('refuses a blank name or a blank answer before the network', async () => {
    onlineWindow();
    globalThis.fetch = (async () => {
      throw new Error('the network must not be called');
    }) as typeof fetch;
    await expect(submitAnswer('a1', '  ', 'উত্তর')).rejects.toThrow(/name/);
    await expect(submitAnswer('a1', 'Rima', '   ')).rejects.toThrow(/answer/);
  });

  it('sets and reads homework with the teacher token', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (init?.method === 'POST') {
        return new Response(JSON.stringify({ id: 'a2', title: 'কাজ', instructions: '', dueAt: 0, closed: false }), { status: 200 });
      }
      return new Response(JSON.stringify({ assignments: [{ id: 'a2', title: 'কাজ', instructions: '', dueAt: 0, closed: false, submissions: [] }] }), {
        status: 200,
      });
    }) as typeof fetch;

    await createAssignment('  কাজ  ', ' নির্দেশনা ', 0);
    const list = await fetchAssignments();

    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ title: 'কাজ', instructions: 'নির্দেশনা', dueAt: 0 });
    expect((calls[0].init?.headers as Record<string, string>)['x-vclass-token']).toBe('teacher-a');
    expect(list?.[0].id).toBe('a2');
  });

  it('refuses a blank title before the network', async () => {
    onlineWindow();
    globalThis.fetch = (async () => {
      throw new Error('the network must not be called');
    }) as typeof fetch;
    await expect(createAssignment('   ', '')).rejects.toThrow(/title/);
  });

  it('treats a missing teacher token answer as an empty list, not a crash', async () => {
    onlineWindow();
    globalThis.fetch = (async () => new Response('teacher token required', { status: 401 })) as typeof fetch;
    await expect(fetchAssignments()).resolves.toBeNull();
  });

  it('marks a paper read and closes an assignment with the teacher token', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    await checkSubmission('a2', ' রহিম ', true);
    await closeAssignment('a2');

    expect(calls[0].url.endsWith('/a2/check')).toBe(true);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: 'রহিম', checked: true });
    expect(calls[1].url.endsWith('/a2')).toBe(true);
    expect(calls[1].init?.method).toBe('DELETE');
  });

  it('surfaces the gateway message when the deadline has passed', async () => {
    onlineWindow();
    globalThis.fetch = (async () => new Response('the deadline has passed', { status: 409 })) as typeof fetch;
    await expect(submitAnswer('a2', 'Rima', 'উত্তর')).rejects.toThrow(/deadline/);
  });
});
