import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_FEED_FILE,
  fetchRoomFeed,
  fileAllowed,
  postStudentPost,
  postTeacherPost,
  uploadRoomFile,
} from '../src/roomfeed';

const originalWindow = (globalThis as { window?: unknown }).window;
const originalSession = (globalThis as { sessionStorage?: unknown }).sessionStorage;

function onlineWindow() {
  const storage = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  (globalThis as { window?: unknown }).window = {
    location: { search: '?relay=https%3A%2F%2Fgateway.test&room=s_a_0123456789abcdef', hash: '', origin: 'https://gateway.test' },
    localStorage,
    setTimeout: (fn: () => void) => setTimeout(fn, 0),
  };
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (key: string) => (key === 'vclass-token' ? 'teacher-a' : null),
    setItem: () => {},
  };
}

afterEach(() => {
  (globalThis as { window?: unknown }).window = originalWindow;
  (globalThis as { sessionStorage?: unknown }).sessionStorage = originalSession;
});

describe('room feed client', () => {
  it('reads the public feed without a teacher token', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ posts: [{ id: 'p-1', kind: 'message', author: 'teacher', text: 'hello', at: 1 }] }), { status: 200 });
    }) as typeof fetch;
    const posts = await fetchRoomFeed();
    expect(posts[0].text).toBe('hello');
    expect(calls[0].url).toBe('https://gateway.test/api/gateway/room/s_a_0123456789abcdef/feed');
    expect((calls[0].init?.headers as Record<string, string> | undefined)?.['x-vclass-token']).toBeUndefined();
  });

  it('sends teacher posts with the token and student posts without it', async () => {
    onlineWindow();
    const calls: RequestInit[] = [];
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response(JSON.stringify({ post: { id: 'p-1', kind: 'message', author: 'teacher', at: 1 } }), { status: 200 });
    }) as typeof fetch;
    await postTeacherPost({ kind: 'message', text: 'class starts' });
    await postStudentPost({ kind: 'message', name: 'Rahim', text: 'present' });
    expect((calls[0].headers as Record<string, string>)['x-vclass-token']).toBe('teacher-a');
    expect((calls[1].headers as Record<string, string>)['x-vclass-token']).toBeUndefined();
    expect(JSON.parse(String(calls[1].body))).toMatchObject({ name: 'Rahim', text: 'present' });
  });

  it('uploads a file as multipart with the teacher token only for the teacher', async () => {
    onlineWindow();
    const calls: RequestInit[] = [];
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response(JSON.stringify({ post: { id: 'p-1', kind: 'file', author: 'teacher', at: 1 } }), { status: 200 });
    }) as typeof fetch;
    const pdf = new File(['%PDF-1.4'], 'sheet.pdf', { type: 'application/pdf' });
    await uploadRoomFile({ file: pdf, caption: 'worksheet', teacher: true });
    expect(calls[0].body).toBeInstanceOf(FormData);
    expect((calls[0].headers as Record<string, string>)['x-vclass-token']).toBe('teacher-a');
    expect((calls[0].body as FormData).get('file')).toBeInstanceOf(File);
  });

  it('rejects an oversized or wrong-type file before upload', () => {
    expect(fileAllowed(new File(['x'], 'x.pdf', { type: 'application/pdf' }))).toBeNull();
    expect(fileAllowed(new File([new Uint8Array(MAX_FEED_FILE + 1)], 'big.pdf', { type: 'application/pdf' }))).toContain('5 MB');
    expect(fileAllowed(new File(['x'], 'x.svg', { type: 'image/svg+xml' }))).toContain('PDF');
  });
});
