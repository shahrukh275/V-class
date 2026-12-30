// @vitest-environment jsdom
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectOfflineMode,
  isOfflineEntry,
  lockOffline,
  markOfflineUnlocked,
  offlineUnlocked,
  sha256Hex,
  verifyOfflinePassword,
} from '../src/engine/offline-lock';

import { OFFLINE_PASSWORD as PASSWORD } from './offline-password';

afterEach(() => {
  lockOffline();
  vi.unstubAllGlobals();
});

describe('the offline password is checked against a digest', () => {
  it('hashes like every other SHA-256', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex(PASSWORD)).toBe('1617c061040aac2c09789042b2370c129d25550947d14f2b9fca53e2cf85919b');
  });

  it('opens for the teacher password and refuses everything else', () => {
    expect(verifyOfflinePassword(PASSWORD)).toBe(true);
    expect(verifyOfflinePassword('')).toBe(false);
    expect(verifyOfflinePassword('shahrukh@275')).toBe(false);
    expect(verifyOfflinePassword(PASSWORD + ' ')).toBe(false);
    expect(verifyOfflinePassword('Shahrukh@27')).toBe(false);
  });

  it('unlocks this session only, and locks again on request', () => {
    sessionStorage.clear();
    expect(offlineUnlocked()).toBe(false);
    markOfflineUnlocked();
    expect(offlineUnlocked()).toBe(true);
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

describe('the password is never written into a document', () => {
  const roots = [resolve(__dirname, '../../..'), resolve(__dirname, '..')];
  const skip = new Set(['node_modules', '.git', 'dist', 'target', '.agent_tmp', 'models', 'venv', '.venv', '__pycache__']);
  const found: string[] = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 6) return;
    let entries: string[] = [];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (skip.has(name)) continue;
      const path = join(dir, name);
      let info;
      try {
        info = statSync(path);
      } catch {
        continue;
      }
      if (info.isDirectory()) {
        walk(path, depth + 1);
        continue;
      }
      if (!/\.(md|txt)$/i.test(name)) continue;
      let body = '';
      try {
        body = readFileSync(path, 'utf8');
      } catch {
        continue;
      }
      if (body.includes(PASSWORD)) found.push(path);
    }
  };

  it('finds the password in no .md or .txt file, and not in the lock module source', () => {
    for (const root of roots) walk(root, 0);
    expect(found).toEqual([]);
    const source = readFileSync(resolve(__dirname, '../src/engine/offline-lock.ts'), 'utf8');
    expect(source.includes(PASSWORD)).toBe(false);
  });
});
