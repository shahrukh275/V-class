import type { ClassroomSnapshot } from './engine/types';
import type { ReplayFrame } from './replay';
import { httpSessionStore, RESUME_SLOT, setStoreBase, type HttpSessionStore } from './session-store';

/**
 * Where saved classes live.
 *
 * Served by the desktop launcher with the Rust core present, classes go to SQLite on disk. Opened any
 * other way — a dev server, a plain folder, a browser without the launcher — they go to IndexedDB, which
 * also works offline. The choice is made once per page from `/api/health`.
 */

const DB_NAME = 'vclass';
const DB_VERSION = 1;
const STORE = 'sessions';

export interface SessionRecord {
  id: string;
  title: string;
  updatedAt: number;
  snapshot: ClassroomSnapshot;
  /** the lesson tape, so a saved lesson can be shown again */
  tape?: ReplayFrame[];
  /** How the class is filed; blank when the teacher did not say. */
  subject?: string;
  level?: string;
  chapter?: string;
}

export type StoreKind = 'sqlite' | 'browser';

let probeBase = '';

/** Only for tests and for a page served from another origin; empty means this origin. */
export function setPersistenceBase(url: string): void {
  probeBase = url.replace(/\/$/, '');
  setStoreBase(probeBase);
}

function healthBase(): string {
  return probeBase;
}

let chosen: Promise<{ kind: StoreKind; http: HttpSessionStore | null }> | null = null;

function markedStore(): string | null {
  try {
    return globalThis.document?.querySelector('meta[name="vclass-store"]')?.getAttribute('content') ?? null;
  } catch {
    return null;
  }
}

async function chooseStore() {
  if (chosen) return chosen;
  chosen = (async (): Promise<{ kind: StoreKind; http: HttpSessionStore | null }> => {
    const marked = markedStore();
    if (marked === 'sqlite') return { kind: 'sqlite', http: httpSessionStore() };
    if (marked === 'unavailable') return { kind: 'browser', http: null };
    if (typeof fetch !== 'function') return { kind: 'browser', http: null };
    try {
      // Served from somewhere else (a dev server or a proxy): ask once, with room for a cold start.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const response = await fetch(`${healthBase()}/api/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (!response.ok) return { kind: 'browser', http: null };
      const body = (await response.json()) as { store?: string };
      return body.store === 'sqlite' ? { kind: 'sqlite', http: httpSessionStore() } : { kind: 'browser', http: null };
    } catch {
      return { kind: 'browser', http: null };
    }
  })();
  return chosen;
}

/** Which store this page is using. The teacher's panel shows it, so nobody has to guess. */
export async function storeKind(): Promise<StoreKind> {
  return (await chooseStore()).kind;
}

/** Only for tests: forget the probe so a page can choose again. */
export function resetStoreChoice(): void {
  chosen = null;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveSessionToBrowser(record: SessionRecord): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function loadSessionFromBrowser(id: string): Promise<SessionRecord | null> {
  const db = await open();
  const result = await new Promise<SessionRecord | null>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve((req.result as SessionRecord) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result;
}

async function listSessionsInBrowser(): Promise<Omit<SessionRecord, 'snapshot'>[]> {
  const db = await open();
  const all = await new Promise<SessionRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as SessionRecord[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return all
    .filter((r) => r.id !== RESUME_SLOT)
    .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

async function deleteSessionInBrowser(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function saveSession(record: SessionRecord): Promise<void> {
  const { http } = await chooseStore();
  if (http) return http.save(record);
  return saveSessionToBrowser(record);
}

export async function loadSession(id: string): Promise<SessionRecord | null> {
  const { http } = await chooseStore();
  if (http) return http.load(id);
  return loadSessionFromBrowser(id);
}

export async function listSessions(): Promise<Omit<SessionRecord, 'snapshot'>[]> {
  const { http } = await chooseStore();
  if (http) return http.list();
  return listSessionsInBrowser();
}

export async function deleteSession(id: string): Promise<void> {
  const { http } = await chooseStore();
  if (http) return http.remove(id);
  return deleteSessionInBrowser(id);
}

/** Crash recovery: a class survives a reload, a closed tab, or a dead battery without being saved. */
export async function saveResume(snapshot: ClassroomSnapshot): Promise<void> {
  await saveSession({ id: RESUME_SLOT, title: 'resume', updatedAt: Date.now(), snapshot });
}

export async function loadResume(): Promise<ClassroomSnapshot | null> {
  const record = await loadSession(RESUME_SLOT);
  return record?.snapshot ?? null;
}
