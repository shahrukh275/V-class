// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASS_BOOK_MAX_BYTES, classBookTarget, forgetClassBook, loadClassBook, saveClassBook } from '../src/cloud-store';
import { saveRelayConfig } from '../src/relay';

const BOOK = { app: 'v-class', version: 1, exportedAt: 1_700_000_000_000, sessions: [{ id: 'a', title: 'ভগ্নাংশ' }] };

function answer(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
  saveRelayConfig({ base: 'https://class.example.edu', room: '7', publisher: 'teacher' } as never);
});

describe('the class book on the teacher’s own server', () => {
  it('finds the class server from the relay config', () => {
    expect(classBookTarget()).toEqual({ base: 'https://class.example.edu', room: '7' });
    saveRelayConfig(null);
    expect(classBookTarget()).toBeNull();
  });

  it('puts the book on the server and reads the answer back', async () => {
    const fetchStub = vi.fn(async () => answer({ ok: true, savedAt: 1_700_000_000_500, sessions: 1 }));
    vi.stubGlobal('fetch', fetchStub);
    const saved = await saveClassBook(BOOK);
    expect(saved).toEqual({ savedAt: 1_700_000_000_500, sessions: 1 });
    const [url, init] = fetchStub.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://class.example.edu/api/gateway/store/7');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toMatchObject({ app: 'v-class', version: 1 });
    vi.unstubAllGlobals();
  });

  it('refuses a book larger than the server accepts, before the upload', async () => {
    const fetchStub = vi.fn(async () => answer({}));
    vi.stubGlobal('fetch', fetchStub);
    const huge = { ...BOOK, sessions: [{ pad: 'x'.repeat(CLASS_BOOK_MAX_BYTES) }] };
    await expect(saveClassBook(huge)).rejects.toThrow(/বড়|larger/);
    expect(fetchStub).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('treats a server without a store as "no server to save to"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({}, 404)));
    expect(await saveClassBook(BOOK)).toBeNull();
    vi.unstubAllGlobals();
  });

  it('passes the server refusal through in the error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ error: 'the teacher token is needed' }, 401)));
    await expect(saveClassBook(BOOK)).rejects.toThrow(/teacher token/);
    vi.unstubAllGlobals();
  });

  it('reads the book back untouched, so the restore path validates it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(BOOK)));
    expect(await loadClassBook()).toEqual(BOOK);
    vi.unstubAllGlobals();
  });

  it('reads a missing book as nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ error: 'no class book' }, 404)));
    expect(await loadClassBook()).toBeNull();
    vi.unstubAllGlobals();
  });

  it('forgets the server copy, and a missing one is not an error', async () => {
    const fetchStub = vi.fn(async () => answer({ ok: true }));
    vi.stubGlobal('fetch', fetchStub);
    expect(await forgetClassBook()).toBe(true);
    expect((fetchStub.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe('DELETE');
    vi.stubGlobal('fetch', vi.fn(async () => answer({}, 404)));
    expect(await forgetClassBook()).toBe(true);
    vi.unstubAllGlobals();
  });

  it('does nothing at all without a class server', async () => {
    saveRelayConfig(null);
    const fetchStub = vi.fn();
    vi.stubGlobal('fetch', fetchStub);
    expect(await saveClassBook(BOOK)).toBeNull();
    expect(await loadClassBook()).toBeNull();
    expect(await forgetClassBook()).toBe(false);
    expect(fetchStub).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
