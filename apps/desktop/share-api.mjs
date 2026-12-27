/**
 * Share sessions the launcher actually enforces.
 *
 * Before this module a share link was a payload the browser checked: whoever held a copy kept access
 * forever, and the classroom stream itself asked for no credential at all — any device on the network
 * could read `/api/classroom/<room>/stream`. Here the teacher *issues* a session, the launcher keeps it,
 * and the stream is only served to a caller holding a signed ticket for that room. Revoking ends the
 * teacher's link and closes the viewers already watching.
 *
 * The launcher may persist share definitions beside the classroom database; per-process tickets and
 * password-attempt counters remain memory-only. Restart invalidates old tickets but lets an unexpired
 * link issue a fresh one. Nothing here needs the internet.
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { cookieValue, cookie, json, mayWrite, peerKey, readBody } from './http-guards.mjs';

const MAX_BODY = 8 * 1024;
const MAX_SHARES = 32;
const TICKET_TTL = 12 * 60 * 60 * 1000;
const OPEN_WINDOW = 5 * 60 * 1000;
const MAX_OPEN_ATTEMPTS = 8;
const SCRYPT_KEYLEN = 32;

const MODES = new Set(['public', 'password']);

/** A cookie per room: one browser can hold a ticket for two classrooms at once. */
export const shareCookieName = (room) => `vclass_share_${room}`;

function hashPassword(password, salt) {
  return scryptSync(password, Buffer.from(salt, 'hex'), SCRYPT_KEYLEN).toString('hex');
}

function sameHash(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export function createShareApi({
  token,
  closeRoom = () => 0,
  viewerCount = () => 0,
  now = () => Date.now(),
  ticketTtlMs = TICKET_TTL,
  maxShares = MAX_SHARES,
  storageFile = null,
} = {}) {
  if (!token) throw new Error('the share service needs the launcher token');
  // per-run secret: a restart invalidates every ticket, which is the safe default offline
  const secret = randomBytes(32);
  const shares = new Map();
  const attempts = new Map();
  let persistQueue = Promise.resolve();

  const ready = (async () => {
    if (!storageFile) return;
    let raw;
    try {
      raw = await readFile(storageFile, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw new Error(`could not read saved share sessions: ${error.message}`);
    }
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('saved share sessions are not valid JSON; no sessions were changed');
    }
    if (data?.schema !== 1 || !Array.isArray(data.shares)) {
      throw new Error('saved share sessions have an unsupported format; no sessions were changed');
    }
    for (const share of data.shares) {
      const valid =
        share &&
        /^[a-f0-9]{16}$/.test(share.id) &&
        /^s_[a-f0-9]{16}$/.test(share.room) &&
        MODES.has(share.mode) &&
        typeof share.title === 'string' &&
        Number.isFinite(share.createdAt) &&
        (share.expiresAt === null || Number.isFinite(share.expiresAt)) &&
        (share.revokedAt === null || Number.isFinite(share.revokedAt)) &&
        (share.salt === null || /^[a-f0-9]{32}$/.test(share.salt)) &&
        (share.passwordHash === null || /^[a-f0-9]{64}$/.test(share.passwordHash)) &&
        (share.mode !== 'password' || (share.salt && share.passwordHash));
      if (!valid || shares.has(share.id) || [...shares.values()].some((item) => item.room === share.room)) {
        throw new Error('saved share sessions contain an invalid or duplicate entry; no sessions were changed');
      }
      shares.set(share.id, {
        id: share.id,
        room: share.room,
        mode: share.mode,
        title: share.title.slice(0, 80),
        createdAt: share.createdAt,
        expiresAt: share.expiresAt,
        revokedAt: share.revokedAt,
        salt: share.salt,
        passwordHash: share.passwordHash,
      });
    }
  })();

  const persist = () => {
    if (!storageFile) return Promise.resolve();
    persistQueue = persistQueue.catch(() => {}).then(async () => {
      const snapshot = JSON.stringify({ schema: 1, shares: [...shares.values()] });
      const temp = `${storageFile}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
      await mkdir(dirname(storageFile), { recursive: true });
      try {
        await writeFile(temp, snapshot, { encoding: 'utf8', mode: 0o600 });
        await rename(temp, storageFile);
      } catch (error) {
        await unlink(temp).catch(() => {});
        throw new Error(`could not save share sessions: ${error.message}`);
      }
    });
    return persistQueue;
  };

  const mint = (shareId, exp) => {
    const sig = createHmac('sha256', secret).update(`${shareId}.${exp}`).digest('hex').slice(0, 32);
    return `${shareId}.${exp}.${sig}`;
  };

  /** Returns the share id a ticket was minted for, or null. Signature, expiry and shape all checked. */
  const openTicket = (raw) => {
    const match = /^([a-f0-9]{16})\.(\d{10,16})\.([a-f0-9]{32})$/.exec(typeof raw === 'string' ? raw : '');
    if (!match) return null;
    const [, shareId, exp, sig] = match;
    const expected = createHmac('sha256', secret).update(`${shareId}.${exp}`).digest('hex').slice(0, 32);
    if (!sameHash(sig, expected)) return null;
    if (Number(exp) < now()) return null;
    return shareId;
  };

  const live = (share) => {
    if (!share || share.revokedAt) return 'revoked';
    if (share.expiresAt && now() >= share.expiresAt) return 'expired';
    return 'live';
  };

  const describe = (share) => ({
    id: share.id,
    room: share.room,
    mode: share.mode,
    title: share.title,
    createdAt: share.createdAt,
    expiresAt: share.expiresAt ?? null,
    hasPassword: Boolean(share.passwordHash),
    revoked: Boolean(share.revokedAt),
    state: live(share),
    viewers: viewerCount(share.room),
  });

  /** The relay asks this before it streams a board. Fails closed. */
  const authorizeViewer = (req, room) => {
    const ticket = openTicket(cookieValue(req, shareCookieName(room)));
    if (!ticket) return { ok: false, status: 401, error: 'this classroom needs a share link from the teacher' };
    const share = shares.get(ticket);
    if (!share) return { ok: false, status: 403, error: 'the teacher stopped sharing this class' };
    if (share.room !== room) return { ok: false, status: 403, error: 'this link is for a different classroom' };
    const state = live(share);
    if (state === 'revoked') return { ok: false, status: 403, error: 'the teacher stopped sharing this class' };
    if (state === 'expired') return { ok: false, status: 403, error: 'this share link has expired' };
    return { ok: true, shareId: share.id };
  };

  const tooMany = (key) => {
    const entry = attempts.get(key);
    if (!entry) return false;
    if (now() - entry.at > OPEN_WINDOW) {
      attempts.delete(key);
      return false;
    }
    return entry.count >= MAX_OPEN_ATTEMPTS;
  };

  const noteAttempt = (key) => {
    const entry = attempts.get(key);
    if (!entry || now() - entry.at > OPEN_WINDOW) attempts.set(key, { count: 1, at: now() });
    else entry.count += 1;
  };

  /** Returns true when the request belonged to this module. */
  async function handle(req, res) {
    await ready;
    const url = new URL(req.url ?? '/', 'http://launcher');
    if (!url.pathname.startsWith('/api/share')) return false;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, x-vclass-token' });
      res.end();
      return true;
    }
    const parts = url.pathname.split('/').filter(Boolean); // api, share, [id], [verb]

    if (parts.length === 2) {
      if (req.method === 'GET') {
        if (!mayWrite(req, token)) {
          json(res, 403, { error: 'only the teacher may see the share sessions' });
          return true;
        }
        json(res, 200, { shares: [...shares.values()].map(describe) });
        return true;
      }
      if (req.method === 'POST') {
        if (!mayWrite(req, token)) {
          json(res, 403, { error: 'only the teacher may share this classroom' });
          return true;
        }
        let body;
        try {
          body = JSON.parse((await readBody(req, MAX_BODY, 'that share request is too large')) || '{}');
        } catch (e) {
          json(res, e.status ?? 400, { error: e.status ? e.message : 'expected a JSON share request' });
          return true;
        }
        const mode = body.mode ?? 'public';
        if (!MODES.has(mode)) {
          json(res, 400, { error: 'mode must be "public" or "password"' });
          return true;
        }
        const password = typeof body.password === 'string' ? body.password : '';
        if (mode === 'password' && password.length < 4) {
          json(res, 400, { error: 'a password share needs at least 4 characters' });
          return true;
        }
        if ([...shares.values()].filter((s) => live(s) === 'live').length >= maxShares) {
          json(res, 429, { error: 'too many live share links; stop one first' });
          return true;
        }
        const minutes = Number(body.expiresInMinutes);
        const id = randomBytes(8).toString('hex');
        const share = {
          id,
          // an independent random room: the link's query carries the room, so deriving it from the
          // share id would print the capability in the address bar, logs and Referer headers
          room: `s_${randomBytes(8).toString('hex')}`,
          mode,
          title: typeof body.title === 'string' ? body.title.slice(0, 80) : 'V-Class lesson',
          createdAt: now(),
          expiresAt: Number.isFinite(minutes) && minutes > 0 ? now() + Math.min(minutes, 24 * 60) * 60_000 : null,
          revokedAt: null,
          salt: mode === 'password' ? randomBytes(16).toString('hex') : null,
          passwordHash: null,
        };
        if (mode === 'password') share.passwordHash = hashPassword(password, share.salt);
        shares.set(id, share);
        try {
          await persist();
        } catch (error) {
          shares.delete(id);
          json(res, 500, { error: error.message });
          return true;
        }
        json(res, 201, { share: describe(share) });
        return true;
      }
      json(res, 405, { error: 'share sessions are read with GET and created with POST' }, { Allow: 'GET, POST, OPTIONS' });
      return true;
    }

    const id = parts[2];
    const verb = parts[3];
    if (!/^[a-f0-9]{16}$/.test(id ?? '')) {
      json(res, 404, { error: 'unknown share link' });
      return true;
    }
    const share = shares.get(id);

    if (verb === undefined) {
      if (req.method !== 'DELETE') {
        json(res, 405, { error: 'revoking a share link needs DELETE' }, { Allow: 'DELETE, OPTIONS' });
        return true;
      }
      if (!mayWrite(req, token)) {
        json(res, 403, { error: 'only the teacher may stop sharing' });
        return true;
      }
      if (!share) {
        json(res, 404, { error: 'unknown share link' });
        return true;
      }
      const previousRevokedAt = share.revokedAt;
      share.revokedAt = share.revokedAt ?? now();
      try {
        await persist();
      } catch (error) {
        share.revokedAt = previousRevokedAt;
        json(res, 500, { error: error.message });
        return true;
      }
      const closed = closeRoom(share.room);
      json(res, 200, { ok: true, revoked: true, closed });
      return true;
    }

    if (verb === 'info') {
      if (!share) {
        json(res, 404, { error: 'unknown share link — ask the teacher for a new one' });
        return true;
      }
      // public, but it only describes the gate: no password hash, no classroom content
      const authorized = authorizeViewer(req, share.room).ok;
      json(res, 200, { ...describe(share), authorized });
      return true;
    }

    if (verb === 'close') {
      if (req.method !== 'POST') {
        json(res, 405, { error: 'leaving a class needs POST' }, { Allow: 'POST, OPTIONS' });
        return true;
      }
      json(res, 200, { ok: true }, { 'Set-Cookie': cookie(shareCookieName(share?.room ?? `s_${id}`), '', { maxAge: 0 }) });
      return true;
    }

    if (verb === 'open') {
      if (req.method !== 'POST') {
        json(res, 405, { error: 'joining a class needs POST' }, { Allow: 'POST, OPTIONS' });
        return true;
      }
      if (!share) {
        json(res, 404, { error: 'unknown share link — ask the teacher for a new one' });
        return true;
      }
      const state = live(share);
      if (state === 'revoked') {
        json(res, 403, { error: 'the teacher stopped sharing this class' });
        return true;
      }
      if (state === 'expired') {
        json(res, 410, { error: 'this share link has expired' });
        return true;
      }
      const key = `${id}|${peerKey(req)}`;
      if (tooMany(key)) {
        json(res, 429, { error: 'too many attempts — ask the teacher for a new link' });
        return true;
      }
      let body;
      try {
        body = JSON.parse((await readBody(req, MAX_BODY, 'that join request is too large')) || '{}');
      } catch (e) {
        json(res, e.status ?? 400, { error: e.status ? e.message : 'expected a JSON join request' });
        return true;
      }
      if (share.mode === 'password') {
        const offered = typeof body.password === 'string' ? body.password : '';
        if (!sameHash(hashPassword(offered, share.salt), share.passwordHash)) {
          noteAttempt(key);
          json(res, 401, { error: 'wrong classroom password' });
          return true;
        }
      }
      attempts.delete(key);
      const exp = Math.min(now() + ticketTtlMs, share.expiresAt ?? Infinity);
      const ticket = mint(share.id, exp);
      json(
        res,
        200,
        { ok: true, room: share.room, expiresAt: Number.isFinite(exp) ? exp : null, mode: share.mode },
        { 'Set-Cookie': cookie(shareCookieName(share.room), ticket, { maxAge: exp - now() }) },
      );
      return true;
    }

    json(res, 404, { error: 'unknown share action' });
    return true;
  }

  return { handle, authorizeViewer, shares, openTicket, describe, ready };
}
