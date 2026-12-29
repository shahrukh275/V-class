import { beforeEach, describe, expect, it } from 'vitest';

import { teacherToken } from '../src/session-store';

/**
 * The Android teacher app opens `https://<school>/#token=<licence token>`: the fragment never
 * reaches the server, so it cannot land in a proxy log or the Referer of a subresource. That URL
 * shape is a contract between `apps/android` and this function — a change here breaks the app.
 */
function visit(url: string): void {
  const parsed = new URL(url);
  (globalThis as unknown as { location: unknown }).location = {
    href: url,
    hash: parsed.hash,
    search: parsed.search,
  };
}

/** One tab keeps one sessionStorage across loads, so this lives outside `visit`. */
function withStorage(): void {
  const store = new Map<string, string>();
  (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  };
}

describe('the teacher token a phone hands to the classroom', () => {
  beforeEach(() => {
    delete (globalThis as unknown as { location?: unknown }).location;
    delete (globalThis as unknown as { sessionStorage?: unknown }).sessionStorage;
  });

  it('reads the fragment form the Android app uses', () => {
    withStorage();
    visit('https://class.example.com/#token=vt_abc123');
    expect(teacherToken()).toBe('vt_abc123');
  });

  it('reads the query form a link may carry', () => {
    withStorage();
    visit('https://class.example.com/?token=vt_query');
    expect(teacherToken()).toBe('vt_query');
  });

  it('keeps the token for the next load of the same tab', () => {
    withStorage();
    visit('https://class.example.com/#token=vt_kept');
    expect(teacherToken()).toBe('vt_kept');
    visit('https://class.example.com/');
    expect(teacherToken()).toBe('vt_kept');
  });

  it('prefers the fragment over the query, so a phone never leaks the newer token', () => {
    withStorage();
    visit('https://class.example.com/?token=old#token=new');
    expect(teacherToken()).toBe('new');
  });

  it('answers null instead of throwing when there is no browser at all', () => {
    expect(teacherToken()).toBeNull();
  });
});
