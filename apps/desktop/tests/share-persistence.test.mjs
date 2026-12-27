import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, test } from 'node:test';
import { createShareApi } from '../share-api.mjs';

const TOKEN = 'teacher-token';
const directories = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

function request(method, url, body = {}, headers = {}) {
  const req = Readable.from(method === 'POST' ? [Buffer.from(JSON.stringify(body))] : []);
  req.method = method;
  req.url = url;
  req.headers = headers;
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}

function response() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers = {}) {
      this.status = status;
      this.headers = headers;
    },
    end(body = '') {
      this.body = body;
    },
  };
}

async function call(api, method, url, body, headers = {}) {
  const res = response();
  await api.handle(request(method, url, body, headers), res);
  return res;
}

test('share links survive launcher restart and can still be revoked', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vclass-share-store-'));
  directories.push(directory);
  const storageFile = join(directory, 'shares.json');
  const first = createShareApi({ token: TOKEN, storageFile });
  await first.ready;

  const created = await call(
    first,
    'POST',
    '/api/share',
    { mode: 'password', password: 'class-safe', title: 'Algebra lesson' },
    { 'x-vclass-token': TOKEN },
  );
  assert.equal(created.status, 201);
  const id = JSON.parse(created.body).share.id;
  const saved = JSON.parse(await readFile(storageFile, 'utf8'));
  assert.equal(saved.schema, 1);
  assert.notEqual(saved.shares[0].passwordHash, 'class-safe');
  assert.equal((await readFile(storageFile)).toString().includes('class-safe'), false);

  const afterRestart = createShareApi({ token: TOKEN, storageFile });
  await afterRestart.ready;
  const listed = await call(afterRestart, 'GET', '/api/share', {}, { 'x-vclass-token': TOKEN });
  assert.equal(JSON.parse(listed.body).shares[0].title, 'Algebra lesson');

  const wrong = await call(afterRestart, 'POST', `/api/share/${id}/open`, { password: 'incorrect' });
  assert.equal(wrong.status, 401);
  const joined = await call(afterRestart, 'POST', `/api/share/${id}/open`, { password: 'class-safe' });
  assert.equal(joined.status, 200);
  const oldCookie = joined.headers['Set-Cookie'].split(';')[0];

  const revoked = await call(afterRestart, 'DELETE', `/api/share/${id}`, {}, { 'x-vclass-token': TOKEN });
  assert.equal(revoked.status, 200);
  const thirdRun = createShareApi({ token: TOKEN, storageFile });
  await thirdRun.ready;
  assert.equal(thirdRun.authorizeViewer({ headers: { cookie: oldCookie } }, saved.shares[0].room).ok, false);
  const blocked = await call(thirdRun, 'POST', `/api/share/${id}/open`, { password: 'class-safe' });
  assert.equal(blocked.status, 403);
});

test('corrupt persisted share data fails closed instead of silently losing links', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vclass-share-store-'));
  directories.push(directory);
  const storageFile = join(directory, 'shares.json');
  await writeFile(storageFile, '{"schema":99,"shares":[]}', 'utf8');
  const api = createShareApi({ token: TOKEN, storageFile });
  await assert.rejects(api.ready, /unsupported format/);
});
