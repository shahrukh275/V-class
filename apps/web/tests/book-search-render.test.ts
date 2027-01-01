// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { BookSearch } from '../src/components/BookSearch';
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
