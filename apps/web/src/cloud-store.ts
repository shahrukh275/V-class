/**
 * The class book on the teacher's own class server (ADR-131). It is the same document the Lesson menu writes to a
 * file — `{app:'v-class', version:1, exportedAt, sessions[]}` — put on the gateway so a lesson written on a laptop
 * opens on the classroom PC. It is a deliberate save and fetch, never a live sync: the board still travels to the
 * students through the relay, and nothing is uploaded unless the teacher asks for it.
 */
import { readRelayConfig } from './relay';
import { teacherToken } from './session-store';

/** The server caps a book at 8 MB; the browser refuses locally first so a big file fails before the upload. */
export const CLASS_BOOK_MAX_BYTES = 8_000_000;

export interface ClassBookTarget {
  base: string;
  room: string;
}

/** The class server this page belongs to, or null when the class runs on a LAN relay or inside the packed copy. */
export function classBookTarget(): ClassBookTarget | null {
  if (typeof window === 'undefined') return null;
  const relay = readRelayConfig();
  const room = relay?.room ?? new URLSearchParams(window.location.search).get('room') ?? '';
  const base = relay?.base ?? window.location.origin;
  if (!room || !base) return null;
  return { base, room };
}

function headers(): Record<string, string> {
  const token = teacherToken();
  return { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-token': token } : {}) };
}

/** Put the class book on the server. Null when this class has no gateway to put it on. */
export async function saveClassBook(book: unknown): Promise<{ savedAt: number; sessions: number } | null> {
  const target = classBookTarget();
  if (!target) return null;
  const body = JSON.stringify(book);
  if (body.length > CLASS_BOOK_MAX_BYTES) {
    throw new Error('ক্লাস ফাইলটি সার্ভারের সীমার চেয়ে বড় · the class book is larger than the server accepts');
  }
  const response = await fetch(`${target.base}/api/gateway/store/${encodeURIComponent(target.room)}`, {
    method: 'PUT',
    headers: headers(),
    body,
  });
  // a LAN server and the packed copy have no store at all: that is "no server to save to", not a failure
  if (response.status === 404 || response.status === 405) return null;
  const answer = (await response.json().catch(() => ({}))) as { savedAt?: number; sessions?: number; error?: string };
  if (!response.ok) throw new Error(answer.error ?? `the class book was refused (${response.status})`);
  return { savedAt: Number(answer.savedAt ?? 0), sessions: Number(answer.sessions ?? 0) };
}

/** Take the class book from the server, untouched, so `importSessions` can validate it. */
export async function loadClassBook(): Promise<unknown | null> {
  const target = classBookTarget();
  if (!target) return null;
  const response = await fetch(`${target.base}/api/gateway/store/${encodeURIComponent(target.room)}`, {
    headers: headers(),
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    const answer = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(answer.error ?? `the class book could not be read (${response.status})`);
  }
  return (await response.json()) as unknown;
}

/** Throw the server's copy away. A missing book is not an error: the teacher wanted it gone either way. */
export async function forgetClassBook(): Promise<boolean> {
  const target = classBookTarget();
  if (!target) return false;
  const response = await fetch(`${target.base}/api/gateway/store/${encodeURIComponent(target.room)}`, {
    method: 'DELETE',
    headers: headers(),
  });
  return response.ok || response.status === 404;
}
