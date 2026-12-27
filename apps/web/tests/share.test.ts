import { describe, expect, it } from 'vitest';
import { checkShare, createShare, encodeShare, hashPassword, randomId, readShare, readShareFromHash, shareUrl } from '../src/share';

const NOW = 1_700_000_000_000;

describe('share links', () => {
  it('round-trips a public link', async () => {
    const s = await createShare({ mode: 'public', title: 'Class 12', now: NOW });
    const token = encodeShare(s);
    expect(readShare(token)).toMatchObject({ mode: 'public', title: 'Class 12', createdAt: NOW });
    expect((await checkShare(readShare(token)!, undefined, NOW)).ok).toBe(true);
  });

  it('builds a student url that carries the token in the hash, not the query', async () => {
    const s = await createShare({ mode: 'public', now: NOW });
    const url = shareUrl(encodeShare(s), 'https://example.test/');
    expect(url).toContain('?view=student#s=');
    expect(readShareFromHash(new URL(url).hash)?.id).toBe(s.id);
  });

  it('requires the right password', async () => {
    const s = await createShare({ mode: 'password', password: 'kolkata42', now: NOW });
    const token = encodeShare(s);
    const stored = readShare(token)!;
    expect(stored.passwordHash).toBeTruthy();
    expect(token).not.toContain('kolkata42');
    expect((await checkShare(stored, undefined, NOW)).reason).toBe('password-required');
    expect((await checkShare(stored, 'wrong', NOW)).reason).toBe('wrong-password');
    expect((await checkShare(stored, 'kolkata42', NOW)).ok).toBe(true);
  });

  it('salts each password so equal passwords do not share a hash', async () => {
    const a = await createShare({ mode: 'password', password: 'same', now: NOW });
    const b = await createShare({ mode: 'password', password: 'same', now: NOW });
    expect(a.salt).not.toBe(b.salt);
    expect(a.passwordHash).not.toBe(b.passwordHash);
  });

  it('expires an expiring link', async () => {
    const s = await createShare({ mode: 'expiring', expiresInMinutes: 30, now: NOW });
    const stored = readShare(encodeShare(s))!;
    expect((await checkShare(stored, undefined, NOW + 29 * 60_000)).ok).toBe(true);
    const late = await checkShare(stored, undefined, NOW + 30 * 60_000);
    expect(late.ok).toBe(false);
    expect(late.reason).toBe('expired');
  });

  it('rejects a tampered or foreign token instead of crashing', () => {
    expect(readShare('not-a-token')).toBeNull();
    expect(readShare(btoa(JSON.stringify({ v: 2, id: 'x', mode: 'public' })))).toBeNull();
    expect(readShare(btoa(JSON.stringify({ v: 1, id: 'x', mode: 'root' })))).toBeNull();
    expect(readShareFromHash('#nothing=1')).toBeNull();
  });

  it('hashes deterministically for the same salt', async () => {
    const salt = randomId(8);
    expect(await hashPassword('abc', salt)).toBe(await hashPassword('abc', salt));
    expect(await hashPassword('abc', salt)).not.toBe(await hashPassword('abd', salt));
  });
});
