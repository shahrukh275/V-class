import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FREE_RUNTIME, checkRepo, manifestProblems, scanText } from '../../../scripts/check-free.mjs';

test('a paid host or credential in shipped code fails the gate', () => {
  assert.match(scanText('fetch("https://api.openai.com/v1/chat")', 'a.ts').join('\n'), /paid service host/);
  assert.match(scanText('const key = process.env.DEEPGRAM_API_KEY;', 'a.ts').join('\n'), /paid provider credential/);
  assert.deepEqual(scanText('const relay = "http://192.168.0.5:7777";', 'a.ts'), []);
});

test('a new dependency must be reviewed and added to the free list', () => {
  assert.deepEqual(manifestProblems({ react: '1' }, FREE_RUNTIME), []);
  assert.match(manifestProblems({ 'paid-sdk': '1' }, FREE_RUNTIME).join('\n'), /not on the free list/);
});

test('this repository passes its own free-only gate', () => {
  assert.deepEqual(checkRepo(fileURLToPath(new URL('../../..', import.meta.url))), []);
});
