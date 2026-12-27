import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAiProxy } from '../ai-proxy.mjs';

/** A stand-in for the node http objects the proxy talks to. */
function fakePair({ origin, path = '/api/ai/health', method = 'GET', peer = '127.0.0.1' } = {}) {
  const chunks = [];
  const req = {
    url: path,
    method,
    headers: origin ? { origin } : {},
    socket: { remoteAddress: peer },
    [Symbol.asyncIterator]: async function* () {
      yield Buffer.from(method === 'POST' ? '{"op":"solve","input":"x^2 = 4"}' : '');
    },
  };
  const res = {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers ?? {};
    },
    end(body) {
      this.body = body ?? '';
      chunks.push(body);
    },
  };
  return { req, res };
}

test('an unknown route is left to the rest of the launcher', async () => {
  const proxy = createAiProxy({ base: 'http://127.0.0.1:8790' });
  assert.equal(await proxy.handle(...Object.values(fakePair({ path: '/api/sessions' }))), false);
});

test('with no service running the proxy stays out of the way', async () => {
  const proxy = createAiProxy({ base: null });
  assert.equal(await proxy.handle(...Object.values(fakePair())), false);
});

test('a loopback teacher gets the service answer through the launcher', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url, init });
    return { status: 200, text: async () => '{"ok":true,"service":"vclass-ai"}' };
  };
  const proxy = createAiProxy({ base: 'http://127.0.0.1:8790', fetchImpl });
  const { req, res } = fakePair({ origin: 'http://127.0.0.1:12001' });
  assert.equal(await proxy.handle(req, res), true);
  assert.equal(res.status, 200);
  assert.match(res.body, /vclass-ai/);
  assert.equal(seen[0].url, 'http://127.0.0.1:8790/health');
});

test('a student on the network is refused, and the service is never called', async () => {
  let called = false;
  const fetchImpl = async () => {
    called = true;
    return { status: 200, text: async () => '{}' };
  };
  const proxy = createAiProxy({ base: 'http://127.0.0.1:8790', fetchImpl });
  const { req, res } = fakePair({ peer: '192.168.1.44' });
  assert.equal(await proxy.handle(req, res), true);
  assert.equal(res.status, 403);
  assert.equal(called, false);
});

test('a POST body is forwarded, and an unreachable service becomes a plain 502', async () => {
  const seen = [];
  const ok = createAiProxy({
    base: 'http://127.0.0.1:8790',
    fetchImpl: async (url, init) => {
      seen.push({ url, init });
      return { status: 200, text: async () => '{"ok":true}' };
    },
  });
  const post = fakePair({ path: '/api/ai/math', method: 'POST' });
  await ok.handle(post.req, post.res);
  assert.equal(seen[0].url, 'http://127.0.0.1:8790/math');
  assert.match(String(seen[0].init.body), /x\^2 = 4/);

  const broken = createAiProxy({
    base: 'http://127.0.0.1:8790',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  const down = fakePair({ path: '/api/ai/math', method: 'POST' });
  await broken.handle(down.req, down.res);
  assert.equal(down.res.status, 502);
  assert.match(down.res.body, /not answering/);
});
