/**
 * The four request guards every launcher API needs.
 *
 * They lived in three copies (store, AI proxy, relay) before share sessions arrived. A security rule
 * duplicated four times drifts, so the copies were reduced to this module and the launcher suite
 * proves each module still answers the same way.
 */
import { isIP } from 'node:net';

/** A peer on this machine. Not proof of identity — the token is — but it cannot be reached by a student. */
export function isLoopback(req) {
  const address = req.socket?.remoteAddress ?? '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

/** Same-origin means the request's Origin names the host it was sent to — our own page, not another site. */
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.host ?? '');
  } catch {
    return false;
  }
}

/** May this request act as the teacher? The token says so, or a page on this very machine. */
export function mayWrite(req, token) {
  const offered = req.headers['x-vclass-token'];
  if (typeof offered === 'string' && offered === token) return true;
  return isLoopback(req) && sameOrigin(req);
}

/** A stable-ish key for rate limiting: the peer address, normalised. */
export function peerKey(req) {
  const raw = req.socket?.remoteAddress ?? 'unknown';
  return isIP(raw) ? raw : 'unknown';
}

export function json(res, status, body, extra = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extra });
  res.end(JSON.stringify(body));
}

export function readBody(req, limit, tooLarge = 'that request is too large') {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error(tooLarge), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** One cookie out of the request's Cookie header, or undefined. */
export function cookieValue(req, name) {
  const header = req.headers?.cookie;
  if (typeof header !== 'string' || !header) return undefined;
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    if (part.slice(0, at).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(at + 1).trim());
    } catch {
      return part.slice(at + 1).trim();
    }
  }
  return undefined;
}

/** Builds a Set-Cookie value with the attributes every launcher cookie must carry. */
export function cookie(name, value, { maxAge, secure = false, path = '/api' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, 'HttpOnly', 'SameSite=Lax'];
  if (typeof maxAge === 'number') parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge / 1000))}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
