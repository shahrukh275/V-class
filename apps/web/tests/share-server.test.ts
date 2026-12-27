import { describe, expect, test } from 'vitest';
import {
  ShareRequestError,
  createServerShare,
  isShareId,
  serverShareSupport,
  leaveServerShare,
  listServerShares,
  openServerShare,
  readShareIdFromHash,
  revokeServerShare,
  serverShareInfo,
  serverShareLink,
  type ServerShare,
} from '../src/share';

/**
 * The launcher share client. `fetch` is the seam: these tests prove what the page *sends* and how it
 * reads what the launcher answers — the launcher itself is covered by tests/share-api.test.mjs.
 */
const share: ServerShare = {
  id: 'a1b2c3d4e5f60718',
  // independent of the id: the room travels in the query, the id stays in the fragment
  room: 's_9988776655443322',
  mode: 'public',
  createdAt: 1,
  expiresAt: null,
  hasPassword: false,
  revoked: false,
  state: 'live',
  viewers: 2,
};

interface Seen {
  url: string;
  init?: RequestInit;
}

function fakeFetch(answers: Array<{ status?: number; body?: unknown }>) {
  const seen: Seen[] = [];
  const impl = async (url: string, init?: RequestInit) => {
    seen.push({ url, init });
    const answer = answers.shift() ?? { status: 500, body: { error: 'no answer queued' } };
    const status = answer.status ?? 200;
    return new Response(answer.body === undefined ? '' : JSON.stringify(answer.body), { status });
  };
  return { impl, seen };
}

describe('recognising a launcher link', () => {
  test('only a 16-hex id is a launcher share', () => {
    expect(isShareId('a1b2c3d4e5f60718')).toBe(true);
    expect(isShareId('A1B2C3D4E5F60718')).toBe(false);
    expect(isShareId('a1b2c3')).toBe(false);
    expect(isShareId(null)).toBe(false);
  });

  test('the id is read from the fragment, not the query', () => {
    expect(readShareIdFromHash('#s=a1b2c3d4e5f60718')).toBe('a1b2c3d4e5f60718');
    expect(readShareIdFromHash('#other=1&s=a1b2c3d4e5f60718')).toBe('a1b2c3d4e5f60718');
    // a portable payload is a longer base64url blob: it must not be mistaken for an id
    expect(readShareIdFromHash('#s=eyJ2IjoxLCJpZCI6ImFiY2RlZiJ9')).toBeNull();
    expect(readShareIdFromHash('')).toBeNull();
  });

  test('the student link keeps the id out of the query string', () => {
    const link = serverShareLink(share.id, share.room, 'http://192.168.0.12:7777/');
    const url = new URL(link);
    expect(url.searchParams.get('view')).toBe('student');
    expect(url.searchParams.get('room')).toBe(share.room);
    // a student on another device has no stored relay config; the link must carry it
    expect(url.searchParams.get('relay')).toBe('http://192.168.0.12:7777');
    expect(url.search).not.toContain(share.id);
    expect(url.hash).toBe(`#${'s='}${share.id}`);
  });
});

describe('the teacher drives the session', () => {
  test('creating a share sends the teacher token and the mode', async () => {
    const { impl, seen } = fakeFetch([{ status: 201, body: { share } }]);
    const created = await createServerShare({ mode: 'password', password: 'ক্লাস-২০২৬' }, 'tok', impl);
    expect(created).toEqual(share);
    expect(seen[0].url).toBe('/api/share');
    expect(seen[0].init?.method).toBe('POST');
    expect((seen[0].init?.headers as Record<string, string>)['x-vclass-token']).toBe('tok');
    expect(JSON.parse(String(seen[0].init?.body))).toEqual({ mode: 'password', password: 'ক্লাস-২০২৬', title: 'V-Class lesson' });
    expect(seen[0].init?.credentials).toBe('same-origin');
  });

  test('a refusal arrives as a typed error the panel can explain', async () => {
    const { impl } = fakeFetch([{ status: 403, body: { error: 'only the teacher may share this classroom' } }]);
    const failure = createServerShare({ mode: 'public' }, undefined, impl);
    await expect(failure).rejects.toBeInstanceOf(ShareRequestError);
    await expect(failure).rejects.toMatchObject({ status: 403 });
  });

  test('listing and revoking report what the launcher did', async () => {
    const { impl, seen } = fakeFetch([
      { body: { shares: [share] } },
      { body: { ok: true, revoked: true, closed: 3 } },
    ]);
    expect(await listServerShares('tok', impl)).toHaveLength(1);
    expect(await revokeServerShare(share.id, 'tok', impl)).toEqual({ ok: true, revoked: true, closed: 3 });
    expect(seen[1].url).toBe(`/api/share/${share.id}`);
    expect(seen[1].init?.method).toBe('DELETE');
  });
});

describe('the student joins through the launcher', () => {
  test('info describes the gate and whether this browser is already in', async () => {
    const { impl } = fakeFetch([{ body: { ...share, hasPassword: true, authorized: false } }]);
    const info = await serverShareInfo(share.id, impl);
    expect(info.hasPassword).toBe(true);
    expect(info.authorized).toBe(false);
  });

  test('joining posts the password exactly once and does not invent one', async () => {
    const { impl, seen } = fakeFetch([
      { body: { ok: true, room: share.room, mode: 'password', expiresAt: 99 } },
      { body: { ok: true, room: share.room, mode: 'public', expiresAt: null } },
    ]);
    expect(await openServerShare(share.id, 'গোপন', impl)).toMatchObject({ room: share.room });
    expect(JSON.parse(String(seen[0].init?.body))).toEqual({ password: 'গোপন' });

    await openServerShare(share.id, undefined, impl);
    expect(JSON.parse(String(seen[1].init?.body))).toEqual({});
  });

  test('a revoked link is distinguishable from a wrong password', async () => {
    const { impl } = fakeFetch([
      { status: 403, body: { error: 'the teacher stopped sharing this class' } },
      { status: 401, body: { error: 'wrong classroom password' } },
    ]);
    await expect(openServerShare(share.id, undefined, impl)).rejects.toMatchObject({ status: 403 });
    await expect(openServerShare(share.id, 'ভুল', impl)).rejects.toMatchObject({ status: 401 });
  });

  test('leaving is a call, not a guess', async () => {
    const { impl, seen } = fakeFetch([{ body: { ok: true } }]);
    await leaveServerShare(share.id, impl);
    expect(seen[0].url).toBe(`/api/share/${share.id}/close`);
    expect(seen[0].init?.method).toBe('POST');
  });

  test('info and open carry the room so a sharded gateway can route them', async () => {
    const { impl, seen } = fakeFetch([
      { body: { ...share } },
      { body: { ok: true, room: share.room, mode: 'public', expiresAt: null } },
    ]);
    await serverShareInfo(share.id, impl, share.room);
    await openServerShare(share.id, undefined, impl, share.room);
    expect(seen[0].url).toBe(`/api/share/${share.id}/info?room=${encodeURIComponent(share.room)}`);
    expect(seen[1].url).toBe(`/api/share/${share.id}/open?room=${encodeURIComponent(share.room)}`);
  });
});

describe('does this launcher enforce shares at all', () => {
  test('three honest answers', async () => {
    expect(await serverShareSupport(fakeFetch([{ body: { ok: true, share: 'ticket' } }]).impl)).toBe('ticket');
    expect(await serverShareSupport(fakeFetch([{ body: { ok: true } }]).impl)).toBe('none');
    expect(
      await serverShareSupport(async () => {
        throw new Error('no launcher');
      }),
    ).toBe('unreachable');
  });
});
