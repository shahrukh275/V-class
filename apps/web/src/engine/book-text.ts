/**
 * A book's text, so a teacher can search a PDF during a lesson. A PDF page on the board is a picture —
 * that is what makes it render exactly like the printed book — so the words have to be read once at
 * import time and kept beside it. The index stays on this device (`localStorage`, keyed by the book
 * object id): it is a search aid for the teacher, never board content, and it must not ride the
 * snapshot to every student.
 */

import type { PageBoxes } from '../pdf-import';

const PREFIX = 'vclass.booktext.';
const MAX_INDEX_BYTES = 900 * 1024;
/** Line boxes are for selecting words on a page; past this the text is still searchable, without boxes. */
const MAX_BOXES_BYTES = 700 * 1024;

export interface BookIndex {
  pages: string[];
  /** per page, where each printed line sits on the picture; null for a page with no text layer */
  boxes: (PageBoxes | null)[];
}

/** What a page's text is worth keeping: everything, minus the runs of blank space a PDF leaves. */
export function cleanPageText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export interface BookHit {
  /** zero-based page index, which is what `Classroom.setBookPage` takes */
  page: number;
  snippet: string;
  /** where the match starts inside `snippet`, for highlighting */
  at: number;
}

function keyFor(bookId: string): string {
  return `${PREFIX}${bookId}`;
}

export function saveBookText(bookId: string, pages: string[], boxes?: (PageBoxes | null)[]): boolean {
  if (!bookId || !pages.length) return false;
  const text = pages.map(cleanPageText);
  let keep = boxes && boxes.length ? boxes : null;
  if (keep && JSON.stringify(keep).length > MAX_BOXES_BYTES) keep = null;
  const payload = JSON.stringify(keep ? { v: 2, pages: text, boxes: keep } : text);
  if (payload.length > MAX_INDEX_BYTES) return false;
  try {
    localStorage.setItem(keyFor(bookId), payload);
    return true;
  } catch {
    return false;
  }
}

/** The line boxes for a book, when the import kept them. A version-1 index (a plain list) has none. */
export function loadBookBoxes(bookId: string | null): (PageBoxes | null)[] | null {
  const boxes = loadBookIndex(bookId)?.boxes ?? null;
  return boxes && boxes.length ? boxes : null;
}

function loadBookIndex(bookId: string | null): BookIndex | null {
  if (!bookId) return null;
  try {
    const raw = localStorage.getItem(keyFor(bookId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return { pages: parsed.map((page) => (typeof page === 'string' ? page : '')), boxes: [] };
    }
    const record = parsed as { pages?: unknown; boxes?: unknown };
    if (!Array.isArray(record.pages)) return null;
    const boxes = Array.isArray(record.boxes) ? (record.boxes as (PageBoxes | null)[]) : [];
    return { pages: record.pages.map((page) => (typeof page === 'string' ? page : '')), boxes };
  } catch {
    return null;
  }
}

export function loadBookText(bookId: string | null): string[] | null {
  return loadBookIndex(bookId)?.pages ?? null;
}

export function dropBookText(bookId: string | null): void {
  if (!bookId) return;
  try {
    localStorage.removeItem(keyFor(bookId));
  } catch {
    // a locked-down browser is not a reason to fail a lesson
  }
}

/**
 * Every page that contains the query, with a short snippet around the first hit. A Bengali or English
 * query of one character is refused: it would match almost every page and hide the real one.
 */
export function searchBookText(pages: string[] | null, query: string, limit = 40): BookHit[] {
  const needle = cleanPageText(query).toLowerCase();
  if (!pages || needle.length < 2) return [];
  const hits: BookHit[] = [];
  for (let page = 0; page < pages.length; page += 1) {
    const text = pages[page] ?? '';
    const at = text.toLowerCase().indexOf(needle);
    if (at < 0) continue;
    const from = Math.max(0, at - 40);
    const to = Math.min(text.length, at + needle.length + 60);
    hits.push({
      page,
      snippet: `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`,
      at: at - from,
    });
    if (hits.length >= limit) break;
  }
  return hits;
}
