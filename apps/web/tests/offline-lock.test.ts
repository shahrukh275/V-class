// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectOfflineMode,
  isOfflineEntry,
  lockOffline,
  markOfflineUnlocked,
  offlineUnlockUntil,
  offlineUnlocked,
  OFFLINE_UNLOCK_MS,
  sha256Hex,
  verifyOfflinePassword,
  verifyOfflinePasswordAgainst,
  verifyOfflinePasswordSecure,
} from '../src/engine/offline-lock';

const TEST_PASSWORD = 'a test passphrase, not the teacher password';
const TEST_DIGEST = sha256Hex(TEST_PASSWORD);

afterEach(() => {
  lockOffline();
  vi.unstubAllGlobals();
});

describe('the offline password is checked against a digest', () => {
  it('hashes like every other SHA-256', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('opens for the matching digest and refuses everything else', () => {
    expect(verifyOfflinePasswordAgainst(TEST_PASSWORD, TEST_DIGEST)).toBe(true);
    expect(verifyOfflinePasswordAgainst('', TEST_DIGEST)).toBe(false);
    expect(verifyOfflinePasswordAgainst(TEST_PASSWORD.toUpperCase(), TEST_DIGEST)).toBe(false);
    expect(verifyOfflinePasswordAgainst(TEST_PASSWORD + ' ', TEST_DIGEST)).toBe(false);
    expect(verifyOfflinePasswordAgainst('a test passphras', TEST_DIGEST)).toBe(false);
    expect(verifyOfflinePassword(TEST_PASSWORD)).toBe(false);
  });

  it('refuses a wrong password through the native digest too', async () => {
    await expect(verifyOfflinePasswordSecure(TEST_PASSWORD)).resolves.toBe(false);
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
    expect(source).toMatch(/OFFLINE_PASSWORD_SHA256 = '[0-9a-f]{64}'/);
    expect(source).not.toContain(TEST_PASSWORD);
  });
});
