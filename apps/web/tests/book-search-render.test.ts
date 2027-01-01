// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { BookSearch } from '../src/components/BookSearch';
import { BoardLayer } from '../src/components/BoardLayer';
import { saveBookText } from '../src/engine/book-text';
import type { Classroom } from '../src/engine/classroom';

const stub = (bookId: string | null) => ({ bookId, setBookPage: () => true }) as unknown as Classroom;

beforeEach(() => {
  localStorage.clear();
});

describe('BookSearch', () => {
  it('says so when the book has no text layer instead of offering an empty box', () => {
    const html = renderToStaticMarkup(createElement(BookSearch, { classroom: stub('scan-1') }));
    expect(html).toContain('no text layer');
    expect(html).not.toContain('<input');
  });

  it('offers a search box for an indexed book', () => {
    saveBookText('pdf-1', ['প্রথম পাতা', 'দ্বিতীয় সূত্র F = ma']);
    const html = renderToStaticMarkup(createElement(BookSearch, { classroom: stub('pdf-1') }));
    expect(html).toContain('board-book-search');
    expect(html).toContain('বইয়ে খুঁজুন');
    expect(html).not.toContain('no text layer');
  });
});

describe('a PDF page on the board', () => {
  it('paints the printed lines as selectable text over the picture', () => {
    saveBookText(
      'book-geo',
      ['প্রথম পাতা'],
      [{ w: 595, h: 842, lines: [{ t: 'আমরা জানি', x: 40, y: 60, w: 300, h: 12 }] }],
    );
    const book = {
      id: 'book-geo',
      type: 'book' as const,
      geometry: { x: 100, y: 100, w: 760, h: 640, rotation: 0 },
      z: 1,
      locked: false,
      deleted: false,
      style: { color: '#111827', width: 2, fill: 'none' },
      book: { kind: 'pdf' as const, title: 'পদার্থ', pages: ['data:image/jpeg;base64,AA'], page: 0, dock: 'center' as const, auto: false },
    };
    const html = renderToStaticMarkup(
      createElement(BoardLayer, {
        objects: [book] as never,
        selected: [],
        interactive: true,
      } as never),
    );
    expect(html).toContain('data-book-text="1"');
    expect(html).toContain('আমরা জানি');
  });
});
