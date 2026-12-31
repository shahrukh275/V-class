// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearOfflineFailures,
  detectOfflineMode,
  isOfflineEntry,
  lockOffline,
  markOfflineUnlocked,
  offlineLockRemaining,
  offlineUnlockUntil,
  offlineUnlocked,
  OFFLINE_UNLOCK_MS,
  pbkdf2Hex,
  recordOfflineFailure,
  sha256Hex,
  verifyOfflinePasswordAgainst,
  verifyOfflinePasswordPbkdf2,
  verifyOfflinePasswordSecure,
} from '../src/engine/offline-lock';

const TEST_PASSWORD = 'a test passphrase, not the teacher password';
const TEST_SALT = '00112233445566778899aabbccddeeff';
const TEST_ITERATIONS = 1000;
const TEST_HASH = '4fd4d6d5a9e04c53c85d24329063303ed7fa80bc19f823fffa7415de3d64abe3';

afterEach(() => {
  lockOffline();
  clearOfflineFailures();
  vi.unstubAllGlobals();
});

describe('the offline password is checked against a digest', () => {
  it('hashes like every other SHA-256', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('derives the same PBKDF2 digest as the standard', () => {
    expect(pbkdf2Hex(TEST_PASSWORD, TEST_SALT, TEST_ITERATIONS)).toBe(TEST_HASH);
  });

  it('opens for the matching digest and refuses everything else', () => {
    expect(verifyOfflinePasswordPbkdf2(TEST_PASSWORD, TEST_SALT, TEST_ITERATIONS, TEST_HASH)).toBe(true);
    expect(verifyOfflinePasswordPbkdf2('', TEST_SALT, TEST_ITERATIONS, TEST_HASH)).toBe(false);
    expect(verifyOfflinePasswordPbkdf2(TEST_PASSWORD.toUpperCase(), TEST_SALT, TEST_ITERATIONS, TEST_HASH)).toBe(false);
    expect(verifyOfflinePasswordPbkdf2(TEST_PASSWORD + ' ', TEST_SALT, TEST_ITERATIONS, TEST_HASH)).toBe(false);
    expect(verifyOfflinePasswordPbkdf2('a test passphras', TEST_SALT, TEST_ITERATIONS, TEST_HASH)).toBe(false);
    expect(verifyOfflinePasswordAgainst(TEST_PASSWORD, sha256Hex(TEST_PASSWORD))).toBe(true);
  });

  it('refuses a wrong password through the native digest too', async () => {
    await expect(verifyOfflinePasswordSecure(TEST_PASSWORD)).resolves.toBe(false);
  });

  it('throttles repeated wrong passwords and clears on a good one', () => {
    const now = 1_000_000;
    for (let i = 0; i < 4; i += 1) expect(recordOfflineFailure(now)).toBe(0);
    expect(recordOfflineFailure(now)).toBe(30_000);
    expect(offlineLockRemaining(now)).toBe(30_000);
    expect(recordOfflineFailure(now + 1)).toBe(29_999);
    expect(offlineLockRemaining(now + 30_000)).toBe(0);
    clearOfflineFailures();
    expect(offlineLockRemaining(now + 30_000)).toBe(0);
  });

  it('keeps the unlock for 30 days, then asks again', () => {
    localStorage.clear();
    expect(offlineUnlocked()).toBe(false);
    const now = Date.now();
    markOfflineUnlocked(now);
    expect(offlineUnlocked()).toBe(true);
    expect(offlineUnlockUntil()).toBe(now + OFFLINE_UNLOCK_MS);
    markOfflineUnlocked(Date.now() - OFFLINE_UNLOCK_MS - 1);
    expect(offlineUnlocked()).toBe(false);
    lockOffline();
    expect(offlineUnlocked()).toBe(false);
  });
});

describe('which page counts as the offline classroom', () => {
  it('treats the packed copy and an explicit flag as offline', () => {
    expect(isOfflineEntry('vclass.local', '')).toBe(true);
    expect(isOfflineEntry('127.0.0.1', '?offline=1')).toBe(true);
    expect(isOfflineEntry('127.0.0.1', '?offline=true')).toBe(true);
    expect(isOfflineEntry('school.example', '')).toBe(false);
    expect(isOfflineEntry('school.example', '?view=student')).toBe(false);
  });

  it('accepts only a classroom health answer from the page’s own origin', async () => {
    const reply = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as unknown as Response);
    vi.stubGlobal('fetch', reply({ ok: true }));
    await expect(detectOfflineMode()).resolves.toBe(false);
    vi.stubGlobal('fetch', reply({ rooms: 0 }));
    await expect(detectOfflineMode()).resolves.toBe(true);
    vi.stubGlobal('fetch', reply('<html>not an api</html>'));
    await expect(detectOfflineMode()).resolves.toBe(true);
    vi.stubGlobal('fetch', reply({}, false));
    await expect(detectOfflineMode()).resolves.toBe(true);
    vi.unstubAllGlobals();
  });
});

describe('the shipped source holds only a digest', () => {
  it('has no plaintext teacher password in the lock module', () => {
    const source = readFileSync(resolve(__dirname, '../src/engine/offline-lock.ts'), 'utf8');
    expect(source).toMatch(/OFFLINE_PASSWORD_SALT = '[0-9a-f]{32}'/);
    expect(source).toMatch(/OFFLINE_PASSWORD_ITERATIONS = 210_000/);
    expect(source).toMatch(/OFFLINE_PASSWORD_PBKDF2 = '[0-9a-f]{64}'/);
    expect(source).not.toContain(TEST_PASSWORD);
  });
});
