import type { ClassroomSnapshot } from './engine/types';
import type { ReplayFrame } from './replay';

/** Minimal IndexedDB store. No dependency, works offline, one object store for sessions. */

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

export async function saveSession(record: SessionRecord): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadSession(id: string): Promise<SessionRecord | null> {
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

export async function listSessions(): Promise<Omit<SessionRecord, 'snapshot'>[]> {
  const db = await open();
  const all = await new Promise<SessionRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as SessionRecord[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return all
    .filter((r) => r.id !== RESUME_ID)
    .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteSession(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** Crash recovery: a class survives a reload, a closed tab, or a dead battery without being saved. */
const RESUME_ID = '__resume';

export async function saveResume(snapshot: ClassroomSnapshot): Promise<void> {
  await saveSession({ id: RESUME_ID, title: 'resume', updatedAt: Date.now(), snapshot });
}

export async function loadResume(): Promise<ClassroomSnapshot | null> {
  const record = await loadSession(RESUME_ID);
  return record?.snapshot ?? null;
}
