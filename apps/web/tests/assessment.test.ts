import { afterEach, describe, expect, it } from 'vitest';
import { assessmentAvailable, attendanceAvailable, feedAvailable, fetchActiveQuiz, gatewayAvailable, homeworkAvailable, marksAvailable, publishQuiz, submitAnswer } from '../src/assessment';

const originalWindow = (globalThis as { window?: unknown }).window;
const originalLocation = (globalThis as { location?: unknown }).location;
const originalSession = (globalThis as { sessionStorage?: unknown }).sessionStorage;

function onlineWindow() {
  const storage = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  (globalThis as { window?: unknown }).window = {
    location: { search: '?relay=https%3A%2F%2Fgateway.test&room=class8', hash: '', origin: 'https://gateway.test' },
    localStorage,
  };
  (globalThis as { location?: unknown }).location = { search: '', hash: '' };
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (key: string) => (key === 'vclass-token' ? 'teacher-a' : null),
    setItem: () => {},
  };
}

afterEach(() => {
  (globalThis as { window?: unknown }).window = originalWindow;
  (globalThis as { location?: unknown }).location = originalLocation;
  (globalThis as { sessionStorage?: unknown }).sessionStorage = originalSession;
});

describe('online assessment client', () => {
  it('reads the active quiz from the gateway room', async () => {
    onlineWindow();
    const calls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          quiz: { id: 'quiz-1', title: 'Fractions', mode: 'quiz', publishedAt: 1, questions: [{ id: 'q1', prompt: '?', options: ['a', 'b'] }] },
        }),
      } as Response;
    }) as typeof fetch;
    const quiz = await fetchActiveQuiz();
    expect(quiz?.id).toBe('quiz-1');
    expect(calls[0]).toBe('https://gateway.test/api/gateway/assessment/class8');
  });

  it('publishes with the teacher token and submits answers without it', async () => {
    onlineWindow();
    const calls: RequestInit[] = [];
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return { ok: true, status: 200, json: async () => ({ ok: true, quiz: { id: 'quiz-1', questions: [] } }) } as Response;
    }) as typeof fetch;
    await publishQuiz({ title: 'Quiz', mode: 'quiz', questions: [{ prompt: '?', options: ['a', 'b'], answer: 0 }] });
    await submitAnswer('Rahim', 'q1', 0, true);
    expect((calls[0].headers as Record<string, string>)['x-vclass-token']).toBe('teacher-a');
    expect((calls[1].headers as Record<string, string>)['x-vclass-token']).toBeUndefined();
    expect(JSON.parse(String(calls[1].body))).toMatchObject({ student: 'Rahim', question: 'q1', choice: 0, camera: true });
  });
});

import { remainingSeconds } from '../src/assessment';

describe('gateway and local assessment availability', () => {
  it('does not treat the Rust LAN server as the full gateway', async () => {
    onlineWindow();
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, local: true, features: ['assessment'] }),
    })) as unknown as typeof fetch;
    expect(await assessmentAvailable()).toBe(true);
    expect(await gatewayAvailable()).toBe(false);
  });

  it('keeps the full gateway available', async () => {
    onlineWindow();
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    })) as unknown as typeof fetch;
    expect(await assessmentAvailable()).toBe(true);
    expect(await gatewayAvailable()).toBe(true);
  });

  it('opens the homework book and the class feed on the local server that advertises them', async () => {
    onlineWindow();
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, local: true, features: ['assessment', 'assignments', 'feed'] }),
    })) as unknown as typeof fetch;
    expect(await homeworkAvailable()).toBe(true);
    expect(await feedAvailable()).toBe(true);
    // the LAN server is still not the multi-shard gateway
    expect(await gatewayAvailable()).toBe(false);
  });

  it('keeps a panel closed when the local server does not advertise that feature', async () => {
    onlineWindow();
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, local: true, features: ['assessment'] }),
    })) as unknown as typeof fetch;
    expect(await homeworkAvailable()).toBe(false);
    expect(await feedAvailable()).toBe(false);
  });

  it('opens the register and the mark sheet on the local server that advertises them', async () => {
    onlineWindow();
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        local: true,
        features: ['assessment', 'assignments', 'feed', 'attendance', 'marks'],
      }),
    })) as unknown as typeof fetch;
    expect(await attendanceAvailable()).toBe(true);
    expect(await marksAvailable()).toBe(true);
    // the register is not a reason to believe the multi-shard gateway is in front
    expect(await gatewayAvailable()).toBe(false);
  });

  it('keeps the register and the mark sheet closed on a server that does not advertise them', async () => {
    onlineWindow();
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, local: true, features: ['assessment', 'assignments', 'feed'] }),
    })) as unknown as typeof fetch;
    expect(await attendanceAvailable()).toBe(false);
    expect(await marksAvailable()).toBe(false);
  });

  it('says no when no server answers at all', async () => {
    onlineWindow();
    globalThis.fetch = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await homeworkAvailable()).toBe(false);
    expect(await feedAvailable()).toBe(false);
  });
});

describe('assessment timer', () => {
  it('counts whole seconds down and stops at zero', () => {
    const quiz = { durationSec: 60, expiresAt: 1_000_000 };
    expect(remainingSeconds(quiz, 940_000)).toBe(60);
    expect(remainingSeconds(quiz, 970_500)).toBe(30);
    expect(remainingSeconds(quiz, 1_000_000)).toBe(0);
    expect(remainingSeconds(quiz, 1_001_000)).toBe(0);
  });

  it('returns null for an untimed paper', () => {
    expect(remainingSeconds({ durationSec: 0, expiresAt: 0 })).toBeNull();
  });
});
