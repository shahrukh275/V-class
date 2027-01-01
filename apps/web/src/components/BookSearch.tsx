import { useMemo, useState } from 'react';
import type { Classroom } from '../engine/classroom';
import { loadBookText, searchBookText } from '../engine/book-text';

/**
 * Search inside the open book. A PDF page is painted as a picture, so the words were read once at import
 * and kept on this device; this box is how a teacher finds page 63 of a chapter while a class waits.
 */
export function BookSearch({ classroom }: { classroom: Classroom }) {
  const [query, setQuery] = useState('');
  const bookId = classroom.bookId;
  const pages = useMemo(() => loadBookText(bookId), [bookId]);
  const hits = useMemo(() => searchBookText(pages, query, 8), [pages, query]);
  const searchable = Boolean(pages?.some((page) => page.trim()));

  if (!searchable) {
    return (
      <p className="board-menu-note">
        এই বইয়ে খোঁজা যাবে না · this book has no text layer (a scan), so only page turns work
      </p>
    );
  }

  return (
    <div className="board-book-search">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="বইয়ে খুঁজুন… · find in the book…"
        aria-label="বইয়ে খুঁজুন · find in the book"
      />
      {query.trim().length >= 2 && (
        <p className="board-menu-note">
          {hits.length ? `${hits.length}টি পাতা · ${hits.length} page(s)` : 'পাওয়া যায়নি · not found'}
        </p>
      )}
      {hits.map((hit) => (
        <button
          key={`${hit.page}-${hit.at}`}
          type="button"
          className="board-book-hit"
          onClick={() => classroom.setBookPage(hit.page)}
          title={`পাতা ${hit.page + 1} খুলুন · open page ${hit.page + 1}`}
        >
          <span className="board-book-hit-page">{hit.page + 1}</span>
          <span className="board-book-hit-text">{hit.snippet}</span>
        </button>
      ))}
    </div>
  );
}
