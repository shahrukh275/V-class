import assert from 'node:assert/strict';
import test from 'node:test';
import { decidePermission, localPrefixes } from '../electron/permissions.mjs';

const allowed = localPrefixes(12005);
const classroom = 'http://127.0.0.1:12005/index.html';

test('the microphone is granted to the classroom the launcher serves', () => {
  assert.equal(decidePermission({ permission: 'media', mediaTypes: ['audio'], requestingUrl: classroom, allowedPrefixes: allowed }), 'allow');
  assert.equal(decidePermission({ permission: 'microphone', requestingUrl: 'http://localhost:12005/', allowedPrefixes: allowed }), 'allow');
});

test('the camera is refused: the classroom does not use it yet', () => {
  assert.equal(decidePermission({ permission: 'media', mediaTypes: ['video'], requestingUrl: classroom, allowedPrefixes: allowed }), 'deny');
  assert.equal(decidePermission({ permission: 'media', mediaTypes: ['audio', 'video'], requestingUrl: classroom, allowedPrefixes: allowed }), 'deny');
});

test('a page from anywhere else gets nothing', () => {
  assert.equal(decidePermission({ permission: 'media', mediaTypes: ['audio'], requestingUrl: 'https://example.com/', allowedPrefixes: allowed }), 'deny');
  assert.equal(decidePermission({ permission: 'media', mediaTypes: ['audio'], requestingUrl: 'http://127.0.0.1:9999/', allowedPrefixes: allowed }), 'deny');
});

test('every other permission is denied rather than inherited from a default', () => {
  for (const permission of ['geolocation', 'notifications', 'midi', 'clipboard-read', 'openExternal']) {
    assert.equal(decidePermission({ permission, requestingUrl: classroom, allowedPrefixes: allowed }), 'deny', permission);
  }
});

test('an empty request is denied, not allowed by accident', () => {
  assert.equal(decidePermission({ permission: 'media', mediaTypes: [], requestingUrl: '', allowedPrefixes: [] }), 'deny');
});
