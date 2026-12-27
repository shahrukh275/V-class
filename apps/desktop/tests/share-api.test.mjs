import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, test } from 'node:test';
import { attachRelay } from '../relay.mjs';
import { createShareApi } from '../share-api.mjs';

/**
 * These tests speak HTTP to a real launcher, because the thing under test is a *credential*:
 * a cookie, a signature, a status code. Calling handlers directly would not prove that a student's
 * browser is refused.
 */

const TOKEN = 'teacher-token';
let relay;
let shares;
let server;
let base;

const cookieOf = (res) => {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw.map((line) => line.split(';')[0]).join('; ');
};

const call = (path, { method = 'GET', body, token, cookie, headers = {} } = {}) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { 'x-vclass-token': token } : {}),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const share = async (overrides = {}) => {
  const res = await call('/api/share', { method: 'POST', token: TOKEN, body: { mode: 'public', ...overrides } });
  const json = await res.json();
  assert.equal(res.status, 201, JSON.stringify(json));
  return json.share;
};

/** Opens a stream and returns the response plus a reader. */
const stream = (room, cookie) =>
  fetch(`${base}/api/classroom/${room}/stream`, { headers: cookie ? { cookie } : {}, signal: AbortSignal.timeout(4000) });

before(async () => {
  relay = attachRelay({ token: TOKEN, authorizeViewer: (req, room) => shares.authorizeViewer(req, room) });
  shares = createShareApi({ token: TOKEN, closeRoom: (room) => relay.closeRoom(room), viewerCount: (room) => relay.roomStats(room).viewers });
  server = createServer(async (req, res) => {
    if (await shares.handle(req, res)) return;
    if (await relay.handle(req, res)) return;
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.closeAllConnections?.();
  server.close();
});

describe('the classroom stream is a credential, not a guessable room name', () => {
  test('a room name alone is refused', async () => {
    const res = await stream('s_0123456789abcdef');
    assert.equal(res.status, 401);
    assert.match((await res.json()).error, /share link/);
  });

  test('a ticket for one room does not open another', async () => {
    const first = await share();
    const second = await share();
    const open = await call(`/api/share/${first.id}/open`, { method: 'POST', body: {} });
    assert.equal(open.status, 200);
    const cookie = cookieOf(open);

    assert.equal((await stream(first.room, cookie)).status, 200);
    // tickets are named per room, so a ticket for one classroom is simply not a ticket for another
    const wrong = await stream(second.room, cookie);
    assert.equal(wrong.status, 401);
    assert.match((await wrong.json()).error, /share link/);
  });

  test('a forged ticket is refused: right shape, wrong signature', async () => {
    const one = await share();
    const other = await share();
    const open = await call(`/api/share/${other.id}/open`, { method: 'POST', body: {} });
    const [, ticket] = cookieOf(open).split('=');
    const [, exp, sig] = ticket.split('.');
    // the real signature of another share, presented under this share's name and id
    const forged = `vclass_share_${one.room}=${one.id}.${exp}.${sig}`;
    const res = await stream(one.room, forged);
    assert.equal(res.status, 401);
  });
});

describe('a teacher issues, watches and revokes a share', () => {
  test('only the teacher may create or list share sessions', async () => {
    // a page from another site is not the teacher, even when it reaches this machine
    const foreign = { Origin: 'http://student.example' };
    const denied = await call('/api/share', { method: 'POST', body: { mode: 'public' }, headers: foreign });
    assert.equal(denied.status, 403);
    assert.equal((await call('/api/share', { headers: foreign })).status, 403);
    assert.equal((await call('/api/share', { token: 'wrong-token', headers: foreign })).status, 403);

    const ok = await call('/api/share', { token: TOKEN, headers: foreign });
    assert.equal(ok.status, 200);
    assert.ok(Array.isArray((await ok.json()).shares));

    // the teacher's own machine needs no token: loopback and no foreign origin
    const local = await call('/api/share');
    assert.equal(local.status, 200);
  });

  test('revoking ends the streams that are already open', async () => {
    const created = await share({ mode: 'public' });
    const open = await call(`/api/share/${created.id}/open`, { method: 'POST', body: {} });
    const cookie = cookieOf(open);

    await call(`/api/classroom/${created.room}/state`, { method: 'POST', token: TOKEN, body: { objects: [] } });

    const live = await stream(created.room, cookie);
    assert.equal(live.status, 200);
    const reader = live.body.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    assert.match(first, /v-class classroom stream|event: state/);

    const listed = await (await call('/api/share', { token: TOKEN })).json();
    assert.equal(listed.shares.find((s) => s.id === created.id).viewers, 1);

    const notTeacher = await call(`/api/share/${created.id}`, { method: 'DELETE', headers: { Origin: 'http://student.example' } });
    assert.equal(notTeacher.status, 403);

    const revoked = await call(`/api/share/${created.id}`, { method: 'DELETE', token: TOKEN });
    const outcome = await revoked.json();
    assert.equal(revoked.status, 200);
    assert.equal(outcome.closed, 1);

    // the open stream receives a closing frame rather than a silent hang
    let rest = new TextDecoder().decode((await reader.read()).value);
    let ended = false;
    for (let i = 0; i < 4 && !ended; i += 1) {
      if (/event: closed/.test(rest)) break;
      const next = await reader.read();
      if (next.done) ended = true;
      else rest += new TextDecoder().decode(next.value);
    }
    assert.match(rest, /event: closed/);

    // and the same ticket cannot come back
    const again = await stream(created.room, cookie);
    assert.equal(again.status, 403);
    const reopen = await call(`/api/share/${created.id}/open`, { method: 'POST', body: {} });
    assert.equal(reopen.status, 403);
  });

  test('the teacher sees the viewer count, and the student page sees the gate only', async () => {
    const created = await share({ mode: 'password', password: 'ক্লাস-২০২৬' });
    const info = await (await call(`/api/share/${created.id}/info`)).json();
    assert.equal(info.hasPassword, true);
    assert.equal(info.authorized, false);
    assert.equal(info.passwordHash, undefined);
    assert.equal(info.salt, undefined);
    assert.equal(info.room, created.room);

    const unknown = await call('/api/share/aaaaaaaaaaaaaaaa/info');
    assert.equal(unknown.status, 404);
  });
});

describe('joining a class', () => {
  test('a password share refuses the wrong password and accepts the right one', async () => {
    const created = await share({ mode: 'password', password: 'সঠিক-পাসওয়ার্ড' });
    const wrong = await call(`/api/share/${created.id}/open`, { method: 'POST', body: { password: 'ভুল' } });
    assert.equal(wrong.status, 401);
    assert.equal(cookieOf(wrong), '');

    const right = await call(`/api/share/${created.id}/open`, { method: 'POST', body: { password: 'সঠিক-পাসওয়ার্ড' } });
    assert.equal(right.status, 200);
    const cookie = cookieOf(right);
    assert.match(cookie, /vclass_share_s_[a-f0-9]{16}=/);
    assert.equal((await stream(created.room, cookie)).status, 200);
  });

  test('a public share still needs the join call before the stream opens', async () => {
    const created = await share();
    assert.equal((await stream(created.room)).status, 401);
    const open = await call(`/api/share/${created.id}/open`, { method: 'POST', body: {} });
    assert.equal(open.status, 200);
    assert.equal((await stream(created.room, cookieOf(open))).status, 200);
  });

  test('too many wrong passwords are stopped at the door', async () => {
    const created = await share({ mode: 'password', password: 'সম্পূর্ণ-পাসওয়ার্ড' });
    let last = 0;
    for (let i = 0; i < 9; i += 1) {
      last = (await call(`/api/share/${created.id}/open`, { method: 'POST', body: { password: `ভুল-${i}` } })).status;
    }
    assert.equal(last, 429);
    // even the right password waits out the window
    const right = await call(`/api/share/${created.id}/open`, { method: 'POST', body: { password: 'সম্পূর্ণ-পাসওয়ার্ড' } });
    assert.equal(right.status, 429);
  });

  test('leaving clears the cookie', async () => {
    const created = await share();
    const open = await call(`/api/share/${created.id}/open`, { method: 'POST', body: {} });
    const cookie = cookieOf(open);
    const left = await call(`/api/share/${created.id}/close`, { method: 'POST', body: {}, cookie });
    assert.equal(left.status, 200);
    assert.match(left.headers.getSetCookie().join(';'), /Max-Age=0/);
  });
});

describe('expiry is decided by the launcher clock', () => {
  test('an expiring share stops opening when its minute is up', async () => {
    const { Readable } = await import('node:stream');
    let clock = 1_000_000;
    const api = createShareApi({ token: TOKEN, now: () => clock });

    const reply = () => ({
      status: 0,
      headers: {},
      body: '',
      writeHead(status, extra = {}) {
        this.status = status;
        this.headers = extra;
      },
      end(body) {
        this.body = body ?? '';
      },
    });
    const ask = (method, url, body = '') => {
      const req = Readable.from(body ? [Buffer.from(body)] : []);
      req.method = method;
      req.url = url;
      req.headers = {};
      req.socket = { remoteAddress: '127.0.0.1' };
      return req;
    };

    const created = reply();
    await api.handle(ask('POST', '/api/share', JSON.stringify({ mode: 'public', expiresInMinutes: 1 })), created);
    assert.equal(created.status, 201);
    const { id } = JSON.parse(created.body).share;

    const early = reply();
    await api.handle(ask('POST', `/api/share/${id}/open`, '{}'), early);
    assert.equal(early.status, 200);

    clock += 61_000;
    const late = reply();
    await api.handle(ask('POST', `/api/share/${id}/open`, '{}'), late);
    assert.equal(late.status, 410);
    assert.match(JSON.parse(late.body).error, /expired/);

    // the ticket minted before the clock ran out is refused by the stream check too
    const cookieHeader = String(early.headers['Set-Cookie']).split(';')[0];
    const viewer = say(cookieHeader);
    assert.equal(api.authorizeViewer(viewer, `s_${id}`).ok, false);
  });
});

/** A request shape the authorizer needs: cookies and a peer address. */
function say(cookieHeader) {
  return { headers: { cookie: cookieHeader }, socket: { remoteAddress: '192.168.0.20' } };
}
