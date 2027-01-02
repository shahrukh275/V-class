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

/**
 * The same student link with a student's join code in the query, so one scan joins the class *and* names the child.
 * The code is a query value, never a fragment: `parseShareTarget` rebuilds the link and re-applies it.
 */
export function withCode(url: string, code: string): string {
  const parsed = new URL(url);
  // a stored link is untrusted input: adding a query to `javascript:` or `data:` would hand a card a script URL
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('a card link must be an http(s) class link · কার্ডের লিংক http(s) হতে হবে');
  }
  parsed.searchParams.set('code', code);
  return parsed.toString();
}

const SHARE_LINK_KEY = 'vclass.sharelink.v1';

/** Remember the last student link this browser made, so a card sheet can print a QR that joins the same class. */
export function rememberShareLink(url: string, now = Date.now()): void {
  try {
    localStorage.setItem(SHARE_LINK_KEY, JSON.stringify({ url, savedAt: now }));
  } catch {
    // a private window keeps nothing; the card sheet then prints codes without a QR
  }
}

export function lastShareLink(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(SHARE_LINK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: unknown; savedAt?: unknown };
    if (typeof parsed.url !== 'string' || typeof parsed.savedAt !== 'number') return null;
    // a link older than a day is more likely yesterday's class than this one
    if (now - parsed.savedAt > 24 * 60 * 60 * 1000) return null;
    return parsed.url;
  } catch {
    return null;
  }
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

/**
 * Server-enforced share sessions (milestone 16).
 *
 * When the classroom server is running it keeps the share itself: the teacher issues a session,
 * the student trades the link (and password) for a short-lived ticket cookie, and the board stream
 * asks the server for that ticket. Revoking ends the link *and* the streams already open.
 *
 * The payload functions above stay for the honest offline case: no server, no revocation.
 */
export interface ServerShare {
  id: string;
  room: string;
  mode: AccessMode;
  title?: string;
  createdAt: number;
  expiresAt: number | null;
  hasPassword: boolean;
  revoked: boolean;
  state: 'live' | 'revoked' | 'expired';
  viewers: number;
  /** present on /info: does this browser already hold a valid ticket? */
  authorized?: boolean;
}

export class ShareRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ShareRequestError';
    this.status = status;
  }
}

/** A server share id: 16 lowercase hex characters. */
export function isShareId(value: string | null | undefined): boolean {
  return typeof value === 'string' && /^[a-f0-9]{16}$/.test(value);
}

export function readShareIdFromHash(hash: string): string | null {
  const match = /[#&]s=([a-f0-9]{16})(?:&|$)/.exec(hash);
  return match ? match[1] : null;
}

/** The link a student opens: the room travels in the query, the share id stays in the fragment. */
export function serverShareLink(id: string, room: string, base?: string): string {
  const root = base ?? (typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}`);
  const relay = typeof location === 'undefined' ? new URL(root).origin : new URL(root, location.href).origin;
  const query = new URLSearchParams({ view: 'student', room, relay }).toString();
  return `${root}?${query}#s=${id}`;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function ask<T>(url: string, init: RequestInit = {}, fetchImpl: FetchLike = fetch): Promise<T> {
  const res = await fetchImpl(url, { credentials: 'same-origin', ...init });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const message = (body as { error?: string } | null)?.error ?? `the classroom server answered ${res.status}`;
    throw new ShareRequestError(message, res.status);
  }
  return body as T;
}

const teacherHeaders = (token?: string): Record<string, string> =>
  token ? { 'x-vclass-token': token } : {};

/** Does the server enforce share tickets, and is it answering at all? */
export async function serverShareSupport(fetchImpl: FetchLike = fetch): Promise<'ticket' | 'none' | 'unreachable'> {
  try {
    const res = await fetchImpl('/api/health', { credentials: 'same-origin' });
    if (!res.ok) return 'unreachable';
    const body = (await res.json()) as { share?: string };
    return body?.share === 'ticket' ? 'ticket' : 'none';
  } catch {
    return 'unreachable';
  }
}

export async function createServerShare(
  input: { mode: AccessMode; password?: string; expiresInMinutes?: number; title?: string },
  token?: string,
  fetchImpl?: FetchLike,
): Promise<ServerShare> {
  const body: Record<string, unknown> = { mode: input.mode, title: input.title ?? 'V-Class lesson' };
  if (input.mode === 'password') body.password = input.password ?? '';
  if (input.expiresInMinutes && input.expiresInMinutes > 0) body.expiresInMinutes = input.expiresInMinutes;
  const reply = await ask<{ share: ServerShare }>(
    '/api/share',
    { method: 'POST', headers: { 'content-type': 'application/json', ...teacherHeaders(token) }, body: JSON.stringify(body) },
    fetchImpl,
  );
  return reply.share;
}

export async function listServerShares(token?: string, fetchImpl?: FetchLike): Promise<ServerShare[]> {
  const reply = await ask<{ shares: ServerShare[] }>('/api/share', { headers: teacherHeaders(token) }, fetchImpl);
  return reply.shares ?? [];
}

export async function revokeServerShare(id: string, token?: string, fetchImpl?: FetchLike): Promise<{ closed: number }> {
  return ask<{ closed: number }>(`/api/share/${id}`, { method: 'DELETE', headers: teacherHeaders(token) }, fetchImpl);
}

function sharePath(path: string, room?: string): string {
  return room ? `${path}?room=${encodeURIComponent(room)}` : path;
}

/** Public: the gate in front of the class, never its content. */
export async function serverShareInfo(id: string, fetchImpl?: FetchLike, room?: string): Promise<ServerShare> {
  return ask<ServerShare>(sharePath(`/api/share/${id}/info`, room), {}, fetchImpl);
}

/** Trades the link (and password) for the ticket cookie the stream needs. */
export async function openServerShare(
  id: string,
  password?: string,
  fetchImpl?: FetchLike,
  room?: string,
): Promise<{ room: string; mode: AccessMode; expiresAt: number | null }> {
  return ask<{ room: string; mode: AccessMode; expiresAt: number | null }>(
    sharePath(`/api/share/${id}/open`, room),
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(password === undefined ? {} : { password }) },
    fetchImpl,
  );
}

export async function leaveServerShare(id: string, fetchImpl?: FetchLike, room?: string): Promise<void> {
  await ask<{ ok: boolean }>(sharePath(`/api/share/${id}/close`, room), { method: 'POST' }, fetchImpl);
}
