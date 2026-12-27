/**
 * Lesson sharing without a server.
 *
 * A share token is a self-describing, signed-by-nothing payload: access mode, optional password
 * hash and optional expiry. It is honest about its limits — anyone holding a copy of a token keeps
 * it, so revocation only works while the teacher keeps the link out of circulation. Enforcing
 * revocation and multi-device viewing needs the relay milestone.
 */
export type AccessMode = 'public' | 'password' | 'expiring';

export interface ShareSettings {
  v: 1;
  id: string;
  mode: AccessMode;
  createdAt: number;
  /** ms since epoch; set for `expiring` */
  expiresAt?: number;
  /** SHA-256 hex of `${salt}:${password}`; set for `password` */
  passwordHash?: string;
  salt?: string;
  /** teacher-visible label so the student page can name the lesson */
  title?: string;
}

export interface ShareCheck {
  ok: boolean;
  reason: string;
  /** ms left, when the link expires */
  remaining?: number;
} 

const b64 = {
  encode(json: string): string {
    return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(token: string): string {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    return atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  },
};

export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomId(bytes = 8): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface CreateShareInput {
  mode: AccessMode;
  password?: string;
  expiresInMinutes?: number;
  title?: string;
  now?: number;
}

export async function createShare(input: CreateShareInput): Promise<ShareSettings> {
  const now = input.now ?? Date.now();
  const settings: ShareSettings = {
    v: 1,
    id: randomId(6),
    mode: input.mode,
    createdAt: now,
    title: input.title,
  };
  if (input.mode === 'password') {
    const salt = randomId(8);
    settings.salt = salt;
    settings.passwordHash = await hashPassword(input.password ?? '', salt);
  }
  if (input.mode === 'expiring') {
    settings.expiresAt = now + Math.max(1, input.expiresInMinutes ?? 60) * 60_000;
  }
  return settings;
}

export function encodeShare(settings: ShareSettings): string {
  return b64.encode(JSON.stringify(settings));
}

export function readShare(token: string): ShareSettings | null {
  try {
    const parsed = JSON.parse(b64.decode(token)) as ShareSettings;
    if (parsed?.v !== 1 || typeof parsed.id !== 'string') return null;
    if (!['public', 'password', 'expiring'].includes(parsed.mode)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function shareUrl(token: string, base?: string, params?: Record<string, string>): string {
  const root = base ?? (typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}`);
  const query = new URLSearchParams({ view: 'student', ...(params ?? {}) }).toString();
  return `${root}?${query}#s=${token}`;
}

export function readShareFromHash(hash: string): ShareSettings | null {
  const match = /[#&]s=([A-Za-z0-9_-]+)/.exec(hash);
  return match ? readShare(match[1]) : null;
}

/** Validation shared by the student page and the tests. */
export async function checkShare(settings: ShareSettings, password?: string, now = Date.now()): Promise<ShareCheck> {
  if (settings.mode === 'expiring' || settings.expiresAt) {
    const expiresAt = settings.expiresAt ?? 0;
    if (now >= expiresAt) return { ok: false, reason: 'expired' };
  }
  if (settings.mode === 'password') {
    if (!settings.passwordHash || !settings.salt) return { ok: false, reason: 'malformed' };
    if (password === undefined) return { ok: false, reason: 'password-required' };
    const hash = await hashPassword(password, settings.salt);
    if (hash !== settings.passwordHash) return { ok: false, reason: 'wrong-password' };
  }
  return {
    ok: true,
    reason: settings.mode,
    remaining: settings.expiresAt ? Math.max(0, settings.expiresAt - now) : undefined,
  };
}
