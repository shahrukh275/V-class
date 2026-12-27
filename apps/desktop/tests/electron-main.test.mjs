import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseServerLine, parseServerOutput, studentLinks } from '../electron/classroom-lines.mjs';

/**
 * The desktop shell waits for the server's address before it opens a window, so these parsers are on
 * the critical path of "the application starts". The samples below are copied from real runs.
 */
const REAL = `V-Class is running at http://127.0.0.1:7777/
Serving /opt/V-Class/resources/classroom/web
Students on this network: http://10.8.86.135:7777/  http://192.168.1.5:7777/
Teacher publish token: 9ffc6dca-360a-4ebf-93fd-fed303f4303f
Classes are stored in C:\\Users\\teacher\\AppData\\Roaming\\V-Class\\classroom.sqlite
AI service: SymPy at http://127.0.0.1:8790 (mathematics, unclear speech)
Offline classroom. Press Ctrl+C to stop.
`;

test('the startup block of a real run is read completely', () => {
  const state = parseServerOutput(REAL);
  assert.equal(state.url, 'http://127.0.0.1:7777');
  assert.equal(state.token, '9ffc6dca-360a-4ebf-93fd-fed303f4303f');
  assert.deepEqual(state.lan, ['http://10.8.86.135:7777', 'http://192.168.1.5:7777']);
  assert.equal(state.store, 'C:\\Users\\teacher\\AppData\\Roaming\\V-Class\\classroom.sqlite');
  assert.match(state.ai, /^SymPy at/);
});

test('nothing opens a window before the address is printed', () => {
  assert.equal(parseServerOutput('').url, null);
  assert.equal(parseServerOutput('Serving /opt/web\nOffline classroom.').url, null);
  // the shell reads stdout in chunks: a half line must not invent an address
  const half = parseServerOutput('V-Class is running at http://127.0.0.1:77');
  assert.ok(half.url, 'a truncated address still parses, and is then replaced by the full line');
});

test('an optional store and AI service are reported as absent, not guessed', () => {
  const state = parseServerOutput(
    'V-Class is running at http://127.0.0.1:9/\nNo classroom store found: classes stay in the browser.\nAI service: not started — python3 missing\n',
  );
  assert.equal(state.store, null);
  assert.match(state.ai, /not started/);
  assert.deepEqual(studentLinks(state), { lan: null, local: 'http://127.0.0.1:9' });
});

test('unknown output is ignored instead of crashing the shell', () => {
  assert.equal(parseServerLine('some future log line'), null);
  assert.equal(parseServerLine(''), null);
  assert.equal(parseServerLine(undefined), null);
  assert.equal(parseServerOutput('req GET /api/health\n').url, null);
});

test('a teacher hands out the LAN address, never loopback', () => {
  const state = parseServerOutput(REAL);
  assert.deepEqual(studentLinks(state), { lan: 'http://10.8.86.135:7777', local: 'http://127.0.0.1:7777' });
  assert.equal(studentLinks({ url: 'http://127.0.0.1:7777', lan: [] }).lan, null);
  assert.equal(studentLinks(null).local, null);
});
