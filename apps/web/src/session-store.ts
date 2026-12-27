import type { ClassroomSnapshot } from './engine/types';
import type { ReplayFrame } from './replay';

/**
 * The server's SQLite store, over HTTP.
 *
 * Used when V-Class is served by the Rust server and the store answered `/api/health`. Same
 * shape as `persist.ts`, so the app never knows which one it is holding — except that a class saved
 * here survives a cleared browser profile, because the file is on disk.
 */
export interface SessionRecord {
  id: string;
  title: string;
  updatedAt: number;
  snapshot: ClassroomSnapshot;
  tape?: ReplayFrame[];
  /** How the class is filed. All three are free text; blank means the teacher did not say. */
  subject?: string;
  level?: string;
  chapter?: string;
}

export interface HttpSessionStore {
  save(record: SessionRecord): Promise<void>;
  load(id: string): Promise<SessionRecord | null>;
  list(): Promise<Omit<SessionRecord, 'snapshot'>[]>;
  remove(id: string): Promise<void>;
}

async function expect(response: Response, what: string) {
  if (response.ok) return;
  const detail = await response.text().catch(() => '');
  let message = detail;
  try {
    message = (JSON.parse(detail) as { error?: string }).error ?? detail;
  } catch {
    // not JSON; keep the raw text
  }
  throw new Error(`${what} failed (${response.status})${message ? `: ${message}` : ''}`);
}

let baseUrl = '';

/**
 * The teacher's write token, when the page was opened with one (`?token=` from the server, or the
 * server's printed token typed once). The server's own loopback address does not need it; another
 * device on the network does.
 */
export function teacherToken(): string | null {
  try {
    const hash = new URLSearchParams(globalThis.location?.hash?.replace(/^#/, '') ?? '');
    const search = new URLSearchParams(globalThis.location?.search ?? '');
    const found = hash.get('token') ?? search.get('token') ?? globalThis.sessionStorage?.getItem('vclass-token');
    if (found) globalThis.sessionStorage?.setItem('vclass-token', found);
    return found || null;
  } catch {
    return null;
  }
}

function writeHeaders(): Record<string, string> {
  const token = teacherToken();
  return { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-token': token } : {}) };
}

/** Where the API lives. Empty string means "this origin", which is the real case. */
export function setStoreBase(url: string): void {
  baseUrl = url.replace(/\/$/, '');
}

function base(): string {
  return baseUrl;
}

export function httpSessionStore(): HttpSessionStore {
  return {
    async save(record) {
      const response = await fetch(`${base()}/api/sessions`, {
        method: 'POST',
        cache: 'no-store',
        headers: writeHeaders(),
        body: JSON.stringify({
          id: record.id,
          title: record.title,
          snapshot: JSON.stringify(record.snapshot),
          tape: record.tape ? JSON.stringify(record.tape) : null,
          subject: record.subject ?? '',
          level: record.level ?? '',
          chapter: record.chapter ?? '',
        }),
      });
      await expect(response, 'saving the class');
    },

    async load(id) {
      const response = await fetch(`${base()}/api/sessions/${encodeURIComponent(id)}`, { cache: 'no-store', headers: writeHeaders() });
      if (response.status === 404) return null;
      await expect(response, 'opening the class');
      const body = (await response.json()) as {
        session: { id: string; title: string; updated_at: number; subject?: string; level?: string; chapter?: string };
        snapshot: string;
        tape: string | null;
      };
      return {
        id: body.session.id,
        title: body.session.title,
        updatedAt: body.session.updated_at,
        snapshot: JSON.parse(body.snapshot) as ClassroomSnapshot,
        tape: body.tape ? (JSON.parse(body.tape) as ReplayFrame[]) : undefined,
        subject: body.session.subject ?? '',
        level: body.session.level ?? '',
        chapter: body.session.chapter ?? '',
      };
    },

    async list() {
      const response = await fetch(`${base()}/api/sessions`, { cache: 'no-store', headers: writeHeaders() });
      await expect(response, 'listing saved classes');
      const body = (await response.json()) as {
        sessions: { id: string; title: string; updated_at: number; subject?: string; level?: string; chapter?: string }[];
      };
      return body.sessions
        .filter((s) => s.id !== RESUME_SLOT)
        .map((s) => ({
          id: s.id,
          title: s.title,
          updatedAt: s.updated_at,
          subject: s.subject ?? '',
          level: s.level ?? '',
          chapter: s.chapter ?? '',
        }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async remove(id) {
      const response = await fetch(`${base()}/api/sessions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: writeHeaders(),
      });
      await expect(response, 'deleting the class');
    },
  };
}

/** The crash-recovery slot the teacher's app writes between saves; never shown in the class list. */
export const RESUME_SLOT = '__resume';
