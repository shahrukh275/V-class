import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { attachRelay } from '../relay.mjs';

function request({ method = 'POST', path = '/api/classroom/class8/state', token, publisher, body = '{"objects":[]}' } = {}) {
  const stream = Readable.from(body ? [Buffer.from(body)] : []);
  stream.method = method;
  stream.url = path;
  stream.headers = {
    host: '127.0.0.1:12001',
    ...(token ? { 'x-vclass-token': token } : {}),
    ...(publisher ? { 'x-vclass-publisher': publisher } : {}),
  };
  stream.socket = { remoteAddress: '127.0.0.1' };
  return stream;
}

function response() {
  return {
    status: 0,
    body: '',
    writeHead(status) {
      this.status = status;
    },
    write() {},
    end(body) {
      this.body = body ?? '';
    },
    on() {},
  };
}

const publish = async (relay, { token = 'teacher', publisher, body } = {}) => {
  const res = response();
  await relay.handle(request({ token, publisher, body }), res);
  return res;
};

test('one teacher window owns a classroom', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const first = await publish(relay, { publisher: 'window-a' });
  assert.equal(first.status, 200);
  const again = await publish(relay, { publisher: 'window-a' });
  assert.equal(again.status, 200);
});

test('a second teacher window is refused instead of overwriting the live board', async () => {
  const relay = attachRelay({ token: 'teacher' });
  await publish(relay, { publisher: 'window-a' });
  const second = await publish(relay, { publisher: 'window-b' });
  assert.equal(second.status, 409);
  assert.match(second.body, /another teacher window/);
  assert.equal(relay.rooms.get('class8').seq, 1, 'the refused publish must not advance the class');
  assert.deepEqual(relay.rooms.get('class8').state, { objects: [] });
});

test('the owner can keep publishing after a refusal', async () => {
  const relay = attachRelay({ token: 'teacher' });
  await publish(relay, { publisher: 'window-a' });
  await publish(relay, { publisher: 'window-b' });
  const owner = await publish(relay, { publisher: 'window-a' });
  assert.equal(owner.status, 200);
  assert.equal(relay.rooms.get('class8').seq, 2);
});

test('a token is still required: a student looking at the room cannot publish', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const res = await publish(relay, { token: 'guessed', publisher: 'window-a' });
  assert.equal(res.status, 401);
});

test('without a publisher header the relay behaves as before (manual and scripted publishes)', async () => {
  const relay = attachRelay({ token: 'teacher' });
  assert.equal((await publish(relay, {})).status, 200);
  assert.equal((await publish(relay, {})).status, 200);
});

test('rooms are independent: the same window may publish to two classrooms', async () => {
  const relay = attachRelay({ token: 'teacher' });
  await publish(relay, { publisher: 'window-a' });
  const other = response();
  await relay.handle(request({ path: '/api/classroom/class9/state', token: 'teacher', publisher: 'window-a' }), other);
  assert.equal(other.status, 200);
});
