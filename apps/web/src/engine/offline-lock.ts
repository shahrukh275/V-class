/**
 * The offline classroom is the copy packed inside the app (the APK's `vclass.local` origin) or any
 * static build opened with no school server. It must not open without the teacher's password.
 *
 * Only a PBKDF2-SHA-256 digest, its salt and the round count are stored here. The password itself is
 * deliberately not written into this file, into the docs, or into any text file in the repository.
 * To change the password, derive a new digest with `pbkdf2Hex` and replace the three constants;
 * never commit the password. The digest still ships in the bundle, so this is a teacher lock, not
 * encryption: it slows a brute-force guess and keeps a student out, but a page editor can bypass it.
 */
const OFFLINE_PASSWORD_SALT = '4400f5b9596f2f42399983e399382a73';
const OFFLINE_PASSWORD_ITERATIONS = 210_000;
const OFFLINE_PASSWORD_PBKDF2 = '443bac0a646394a6fc4393638677cabb4cfe4b906b131b142420bef3167907b5';

const UNLOCK_KEY = 'vclass.offline.unlockedUntil';
const UNLOCK_DAYS = 30;
export const OFFLINE_UNLOCK_MS = UNLOCK_DAYS * 24 * 60 * 60 * 1000;
const OFFLINE_HOST = 'vclass.local';

const FAILURE_KEY = 'vclass.offline.failures';
const LOCK_KEY = 'vclass.offline.lockedUntil';
const MAX_FAILURES = 5;
const BASE_LOCK_MS = 30_000;
const MAX_LOCK_MS = 15 * 60_000;

/** Plain SHA-256 as hex, kept for the board and for old tests. Passwords use PBKDF2 below. */
export function sha256Hex(text: string): string {
  return bytesToHex(sha256Bytes(new TextEncoder().encode(text.normalize('NFC'))));
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]*$/i.test(hex) || hex.length % 2 !== 0) throw new Error('bad hex');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function concatBytes(first: Uint8Array, second: Uint8Array): Uint8Array {
  const out = new Uint8Array(first.length + second.length);
  out.set(first);
  out.set(second, first.length);
  return out;
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bits = data.length * 8;
  const size = (((data.length + 9) + 63) >> 6) << 6;
  const buffer = new Uint8Array(size);
  buffer.set(data);
  buffer[data.length] = 0x80;
  const view = new DataView(buffer.buffer);
  view.setUint32(size - 8, Math.floor(bits / 0x100000000));
  view.setUint32(size - 4, bits >>> 0);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const k = SHA256_K;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < size; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + ch + k[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) outView.setUint32(i * 4, h[i]);
  return out;
}

function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const block = 64;
  const padded = new Uint8Array(block);
  padded.set(key.length > block ? sha256Bytes(key) : key);
  const inner = new Uint8Array(block);
  const outer = new Uint8Array(block);
  for (let i = 0; i < block; i += 1) {
    inner[i] = padded[i] ^ 0x36;
    outer[i] = padded[i] ^ 0x5c;
  }
  return sha256Bytes(concatBytes(outer, sha256Bytes(concatBytes(inner, message))));
}

/** PBKDF2-HMAC-SHA-256, one 32-byte block. Used when WebCrypto is unavailable. */
export function pbkdf2Hex(password: string, saltHex: string, iterations: number): string {
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('bad iteration count');
  const pass = new TextEncoder().encode(password.normalize('NFC'));
  const salt = hexToBytes(saltHex);
  const block = new Uint8Array(4);
  new DataView(block.buffer).setUint32(0, 1);
  let u = hmacSha256(pass, concatBytes(salt, block));
  const out = u.slice();
  for (let i = 1; i < iterations; i += 1) {
    u = hmacSha256(pass, u);
    for (let j = 0; j < out.length; j += 1) out[j] ^= u[j];
  }
  return bytesToHex(out);
}

function sameHex(first: string, second: string): boolean {
  if (first.length !== second.length) return false;
  let diff = 0;
  for (let i = 0; i < first.length; i += 1) diff |= first.charCodeAt(i) ^ second.charCodeAt(i);
  return diff === 0;
}

/** Compares one input with a legacy SHA-256 digest; exact and case-sensitive. */
export function verifyOfflinePasswordAgainst(input: string, digest: string): boolean {
  return sameHex(sha256Hex(input), digest);
}

/** PBKDF2 check with an explicit salt and round count; the tests use a disposable passphrase. */
export function verifyOfflinePasswordPbkdf2(
  input: string,
  saltHex: string,
  iterations: number,
  digest: string,
): boolean {
  return sameHex(pbkdf2Hex(input, saltHex, iterations), digest);
}

/** True only for the teacher's password; comparison is exact and case-sensitive. */
export function verifyOfflinePassword(input: string): boolean {
  return verifyOfflinePasswordPbkdf2(
    input,
    OFFLINE_PASSWORD_SALT,
    OFFLINE_PASSWORD_ITERATIONS,
    OFFLINE_PASSWORD_PBKDF2,
  );
}

function rotr(value: number, shift: number): number {
  return (value >>> shift) | (value << (32 - shift));
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** The offline classroom itself, or an explicit `?offline=1` for testing a static copy. */
export function isOfflineEntry(hostname: string, search: string): boolean {
  if (hostname === OFFLINE_HOST) return true;
  const forced = new URLSearchParams(search).get('offline');
  return forced === '1' || forced === 'true';
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * One password entry keeps the offline class open for 30 days on this installation. The flag is a
 * timestamp, never the password; uninstalling the app clears localStorage, so a fresh install asks
 * again. A clock moved backwards cannot extend the window.
 */
export function offlineUnlockUntil(): number | null {
  const raw = storage()?.getItem(UNLOCK_KEY);
  if (!raw) return null;
  const until = Number(raw);
  if (!Number.isFinite(until) || until <= Date.now()) {
    storage()?.removeItem(UNLOCK_KEY);
    return null;
  }
  return until;
}

export function offlineUnlocked(): boolean {
  return offlineUnlockUntil() !== null;
}

export function markOfflineUnlocked(now = Date.now()): void {
  storage()?.setItem(UNLOCK_KEY, String(now + OFFLINE_UNLOCK_MS));
}

export function lockOffline(): void {
  storage()?.removeItem(UNLOCK_KEY);
}

function readNumber(key: string): number {
  const raw = storage()?.getItem(key);
  const value = raw ? Number(raw) : 0;
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Milliseconds left on the failed-attempt throttle; 0 when the teacher may try again. */
export function offlineLockRemaining(now = Date.now()): number {
  const until = readNumber(LOCK_KEY);
  if (!until) return 0;
  if (until <= now) {
    storage()?.removeItem(LOCK_KEY);
    return 0;
  }
  return until - now;
}

/**
 * Count one wrong password. The first four tries are free; the fifth starts a 30 s pause and each
 * further miss doubles it up to 15 minutes. A correct password clears the count.
 */
export function recordOfflineFailure(now = Date.now()): number {
  const remaining = offlineLockRemaining(now);
  if (remaining > 0) return remaining;
  const count = Math.min(readNumber(FAILURE_KEY) + 1, 1000);
  storage()?.setItem(FAILURE_KEY, String(count));
  if (count < MAX_FAILURES) return 0;
  const wait = Math.min(BASE_LOCK_MS * 2 ** (count - MAX_FAILURES), MAX_LOCK_MS);
  storage()?.setItem(LOCK_KEY, String(now + wait));
  return wait;
}

export function clearOfflineFailures(): void {
  storage()?.removeItem(FAILURE_KEY);
  storage()?.removeItem(LOCK_KEY);
}

/**
 * Ask this page's own origin whether a classroom server answers. A static host or the APK's packed
 * copy fails (or answers HTML), so the page is offline; the Rust server answers `{"ok":true}`.
 */
export async function detectOfflineMode(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isOfflineEntry(window.location.hostname, window.location.search)) return true;
  if (typeof fetch !== 'function') return true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch('/api/health', { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) return true;
    const body = (await response.json().catch(() => null)) as { ok?: unknown } | null;
    return body?.ok !== true;
  } catch {
    return true;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Native PBKDF2 when the page has WebCrypto. Some Android WebViews mis-optimise the pure-JS
 * SHA-256 (the virtual-device run returned 0x7fffffff words), so the UI prefers this path and
 * falls back to `verifyOfflinePassword` only when `crypto.subtle` is unavailable.
 */
export async function verifyOfflinePasswordSecure(input: string): Promise<boolean> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return verifyOfflinePassword(input);
  try {
    const key = await subtle.importKey(
      'raw',
      new TextEncoder().encode(input.normalize('NFC')),
      { name: 'PBKDF2' },
      false,
      ['deriveBits'],
    );
    const bits = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: hexToBytes(OFFLINE_PASSWORD_SALT) as unknown as BufferSource,
        iterations: OFFLINE_PASSWORD_ITERATIONS,
        hash: 'SHA-256',
      },
      key,
      256,
    );
    return sameHex(bytesToHex(new Uint8Array(bits)), OFFLINE_PASSWORD_PBKDF2);
  } catch {
    return verifyOfflinePassword(input);
  }
}
