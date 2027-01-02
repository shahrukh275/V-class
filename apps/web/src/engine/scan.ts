import { serverShareLink, withCode } from '../share';

/**
 * Reading the teacher's QR — or a link a student pasted — without trusting it.
 *
 * A scanned code is untrusted input: it can say `javascript:…`, point at another origin, or carry a
 * share id that is not a share id. So nothing here navigates to the scanned text. The room and the
 * share id are validated, and the student URL is rebuilt by `serverShareLink`, which means the only
 * thing a code can choose is *which classroom* a student joins, never *what code runs*.
 */
export interface ShareTarget {
  /** Where the classroom server is: the scanned page's own origin, or the link's `relay` parameter. */
  origin: string;
  room: string;
  /** A server share id (16 hex) or a self-contained share token. */
  share: string;
  /** The URL to open — always built here, never taken from the code. */
  url: string;
  /** A student's join code, when the card carried one; validated, never a token the code chose. */
  code?: string;
}

/** The roll's alphabet: no 0/O/1/I/L, because a code is read aloud and copied off a card. */
const CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

const ROOM = /^[A-Za-z0-9_-]{1,64}$/;
const SHARE = /^[A-Za-z0-9_-]{16,4096}$/;

function httpOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null;
  } catch {
    return null;
  }
}

function shareFromHash(hash: string): string | null {
  const match = /[#&]s=([A-Za-z0-9_-]+)/.exec(hash);
  return match ? match[1] : null;
}

/**
 * @param text what the camera read or the student pasted
 * @param fallback a base for a partial link such as `?room=…`; the page's own origin by default
 */
export function parseShareTarget(text: string, fallback?: string): ShareTarget | null {
  const raw = text.trim();
  if (!raw) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    const base = fallback ?? (typeof location === 'undefined' ? undefined : location.origin);
    if (!base) return null;
    try {
      parsed = new URL(raw.startsWith('?') || raw.startsWith('#') ? `/${raw}` : raw, base);
    } catch {
      return null;
    }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const room = parsed.searchParams.get('room') ?? '';
  if (!ROOM.test(room)) return null;
  const share = shareFromHash(parsed.hash) ?? parsed.searchParams.get('s') ?? '';
  if (!SHARE.test(share)) return null;

  const relay = httpOrigin(parsed.searchParams.get('relay')) ?? httpOrigin(parsed.origin);
  if (!relay) return null;
  const base = parsed.searchParams.get('relay') ? relay : `${parsed.origin}${parsed.pathname}`;
  const url = serverShareLink(share, room, base);
  // exactly six characters, never a prefix: a truncated code would name the wrong child
  const rawCode = (parsed.searchParams.get('code') ?? '').trim().toUpperCase();
  // the query a class link carries is rebuilt above, so a code is re-applied here rather than trusted through
  if (CODE.test(rawCode)) return { origin: relay, room, share, url: withCode(url, rawCode), code: rawCode };
  return { origin: relay, room, share, url };
}

/** A camera scanner exists only where the browser ships the barcode API (Chrome and the Android WebView). */
export function barcodeSupport(scope: unknown = globalThis): boolean {
  return typeof (scope as { BarcodeDetector?: unknown }).BarcodeDetector === 'function';
}
