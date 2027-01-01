/**
 * One tab, several rooms. A teacher who takes Class 9 science and then Class 10 mathematics in the same window
 * should not lose the first board, and should not have to open a second window to reach the second link. The
 * book below keeps one saved class per room in this browser; nothing is uploaded and the room names are the
 * teacher's own.
 */
export interface RoomEntry {
  room: string;
  title: string;
  subject: string;
  objects: number;
  savedAt: number;
}

const KEY = 'vclass.rooms.v1';
const LIMIT = 12;

interface StoredRoom {
  title: string;
  subject: string;
  objects: number;
  savedAt: number;
  snapshot: unknown;
}

type Book = Record<string, StoredRoom>;

function readBook(): Book {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!parsed || typeof parsed !== 'object') return {};
    const book: Book = {};
    for (const [room, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Partial<StoredRoom>;
      if (!entry.snapshot || typeof entry.snapshot !== 'object') continue;
      book[room] = {
        title: typeof entry.title === 'string' ? entry.title.slice(0, 60) : '',
        subject: typeof entry.subject === 'string' ? entry.subject.slice(0, 40) : '',
        objects: Number.isFinite(entry.objects) ? Number(entry.objects) : 0,
        savedAt: Number.isFinite(entry.savedAt) ? Number(entry.savedAt) : 0,
        snapshot: entry.snapshot,
      };
    }
    return book;
  } catch {
    return {};
  }
}

function writeBook(book: Book): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(book));
  } catch {
    /* a full store costs a room's copy, never the lesson */
  }
}

/** Every room this browser remembers, newest first. */
export function roomBook(): RoomEntry[] {
  return Object.entries(readBook())
    .map(([room, entry]) => ({ room, title: entry.title, subject: entry.subject, objects: entry.objects, savedAt: entry.savedAt }))
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, LIMIT);
}

export function saveRoom(room: string, snapshot: { title?: string; subject?: string; objects?: unknown[] }): void {
  const name = room.trim();
  if (!name) return;
  const book = readBook();
  book[name] = {
    title: (snapshot.title ?? '').slice(0, 60),
    subject: (snapshot.subject ?? '').slice(0, 40),
    objects: Array.isArray(snapshot.objects) ? snapshot.objects.length : 0,
    savedAt: Date.now(),
    snapshot,
  };
  const entries = Object.entries(book);
  if (entries.length > LIMIT) {
    entries.sort((a, b) => b[1].savedAt - a[1].savedAt);
    writeBook(Object.fromEntries(entries.slice(0, LIMIT)));
    return;
  }
  writeBook(book);
}

/** The saved class of one room, or null when this tab has never opened it. */
export function readRoom(room: string): unknown {
  return readBook()[room.trim()]?.snapshot ?? null;
}

export function forgetRoom(room: string): void {
  const book = readBook();
  delete book[room.trim()];
  writeBook(book);
}
