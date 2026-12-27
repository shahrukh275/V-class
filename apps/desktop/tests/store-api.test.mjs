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

// --- the teacher's command book -------------------------------------------------------------------

const bookCore = (overrides = {}) => ({
  async listCommands() {
    return { commands: [{ command_id: 'A.B', version: 2, enabled: true, scope: 'teacher', body: '{"command_id":"A.B"}', updated_at: 1 }] };
  },
  async putCommands(commands) {
    this.written = commands;
    return { outcomes: commands.map((c) => ({ command_id: c.command_id, status: 'stored', version: c.version })) };
  },
  async deleteCommand(id) {
    this.deleted = id;
    return { removed: true };
  },
  async commandHistory() {
    return { changes: [{ id: 1, at: 1, action: 'put', command_id: 'A.B', version: 2, detail: null }] };
  },
  ...overrides,
});

test('a student cannot read the teacher’s command book', async () => {
  const store = createStoreApi({ core: bookCore(), token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ method: 'GET', path: '/api/commands', peer: '192.168.1.44', origin: 'http://192.168.1.10:12001', host: '192.168.1.10:12001' }), res);
  assert.equal(res.status, 403);
  assert.match(res.body, /command book/);
});

test('the teacher reads the book with the token, even from another device', async () => {
  const store = createStoreApi({ core: bookCore(), token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ method: 'GET', path: '/api/commands', peer: '192.168.1.44', token: 'secret-token' }), res);
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(res.body).commands[0].command_id, 'A.B');
});

test('the loopback teacher page reads the book without a token', async () => {
  const store = createStoreApi({ core: bookCore(), token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ method: 'GET', path: '/api/commands' }), res);
  assert.equal(res.status, 200);
});

test('a write passes the records straight through, object bodies included', async () => {
  const coreStub = bookCore();
  const store = createStoreApi({ core: coreStub, token: 'secret-token' });
  const res = fakeResponse();
  const body = JSON.stringify({
    commands: [{ command_id: 'C.D', version: 3, body: { command_id: 'C.D', version: 3 } }],
  });
  await store.handle(fakeRequest({ method: 'POST', path: '/api/commands', token: 'secret-token', body }), res);
  assert.equal(res.status, 200);
  assert.equal(coreStub.written[0].command_id, 'C.D');
  assert.equal(coreStub.written[0].body, '{"command_id":"C.D","version":3}');
});

test('a write from a student is refused before it reaches the store', async () => {
  const coreStub = bookCore();
  const store = createStoreApi({ core: coreStub, token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ method: 'POST', path: '/api/commands', peer: '192.168.1.44', origin: 'http://192.168.1.10:12001', host: '192.168.1.10:12001', body: '{"commands":[]}' }), res);
  assert.equal(res.status, 403);
  assert.equal(coreStub.written, undefined, 'the store must not see a student write at all');
});

test('a malformed book is rejected with 400, not a crash', async () => {
  const store = createStoreApi({ core: bookCore(), token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ method: 'POST', path: '/api/commands', token: 'secret-token', body: '{"commands":"nope"}' }), res);
  assert.equal(res.status, 400);

  const broken = fakeResponse();
  await store.handle(fakeRequest({ method: 'POST', path: '/api/commands', token: 'secret-token', body: 'not json' }), broken);
  assert.equal(broken.status, 400);
});

test('deleting a command reaches the store, and history is readable', async () => {
  const coreStub = bookCore();
  const store = createStoreApi({ core: coreStub, token: 'secret-token' });
  const del = fakeResponse();
  await store.handle(fakeRequest({ method: 'DELETE', path: '/api/commands/A.B', token: 'secret-token', body: '' }), del);
  assert.equal(del.status, 200);
  assert.equal(coreStub.deleted, 'A.B');

  const history = fakeResponse();
  await store.handle(fakeRequest({ method: 'GET', path: '/api/commands/history', token: 'secret-token' }), history);
  assert.equal(history.status, 200);
  assert.equal(JSON.parse(history.body).changes[0].action, 'put');
});

test('with no classroom store the book endpoint says so instead of pretending', async () => {
  const store = createStoreApi({ core: null, token: 'secret-token' });
  const res = fakeResponse();
  await store.handle(fakeRequest({ method: 'GET', path: '/api/commands', token: 'secret-token' }), res);
  assert.equal(res.status, 503);
});
