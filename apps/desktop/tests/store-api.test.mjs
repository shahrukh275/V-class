import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createStoreApi } from '../store-api.mjs';

/** A request the store API can read: a stream with the headers node would give it. */
function fakeRequest({ method = 'POST', path = '/api/sessions', peer = '127.0.0.1', origin, host = '127.0.0.1:12001', token, body = '{}' } = {}) {
  const stream = Readable.from(body ? [Buffer.from(body)] : []);
  stream.method = method;
  stream.url = path;
  stream.headers = { host, ...(origin ? { origin } : {}), ...(token ? { 'x-vclass-token': token } : {}) };
  stream.socket = { remoteAddress: peer };
  return stream;
}

function fakeResponse() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers ?? {};
    },
    end(body) {
      this.body = body ?? '';
    },
  };
}

const core = () => ({
  saved: [],
  async save(record) {
    this.saved.push(record);
    return { session: { id: record.id, revision: 1 } };
  },
  async list() {
    return { sessions: [] };
  },
});

const snapshot = { schema: 1, objects: [], lang: 'bn' };
const classBody = JSON.stringify({ id: 'c1', title: 'class 8', snapshot });

test('a student on the network cannot save over the teacher’s class', async () => {
  const store = createStoreApi({ core: core(), token: 'secret-token' });
  const res = fakeResponse();
  const handled = await store.handle(fakeRequest({ peer: '192.168.1.44', origin: 'http://192.168.1.10:12001', host: '192.168.1.10:12001', body: classBody }), res);
  assert.equal(handled, true);
  assert.equal(res.status, 403);
  assert.match(res.body, /only the teacher/);
});

test('a student cannot save through the teacher’s browser either: another site origin is refused', async () => {
  const store = createStoreApi({ core: core(), token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ origin: 'https://evil.example', host: '127.0.0.1:12001', body: classBody }), res);
  assert.equal(res.status, 403);
});

test('the teacher’s own machine may save without a token', async () => {
  const ghost = core();
  const store = createStoreApi({ core: ghost, token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ origin: 'http://127.0.0.1:12001', host: '127.0.0.1:12001', body: classBody }), res);
  assert.equal(res.status, 201);
  assert.equal(ghost.saved.length, 1);
});

test('the printed token lets the teacher save from another device', async () => {
  const ghost = core();
  const store = createStoreApi({ core: ghost, token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ peer: '192.168.1.44', origin: 'http://192.168.1.10:12001', host: '192.168.1.10:12001', token: 'secret-token', body: classBody }), res);
  assert.equal(res.status, 201);
  assert.equal(ghost.saved[0].id, 'c1');
});

test('a wrong token is refused', async () => {
  const store = createStoreApi({ core: core(), token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ peer: '192.168.1.44', origin: 'http://192.168.1.10:12001', host: '192.168.1.10:12001', token: 'guessed', body: classBody }), res);
  assert.equal(res.status, 403);
});

test('reading a saved class stays open, like the live board', async () => {
  const store = createStoreApi({ core: core(), token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ method: 'GET', peer: '192.168.1.44', body: '' }), res);
  assert.equal(res.status, 200);
  assert.match(res.body, /sessions/);
});
