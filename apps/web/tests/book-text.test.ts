// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanPageText, dropBookText, loadBookText, saveBookText, searchBookText } from '../src/engine/book-text';

beforeEach(() => {
  localStorage.clear();
});

describe('book text search', () => {
  it('keeps the words of each page and finds them', () => {
    expect(saveBookText('book-1', ['প্রথম পাতা\n\nআমরা জানি', 'Newton এর দ্বিতীয় সূত্র F = ma'])).toBe(true);
    const pages = loadBookText('book-1');
    expect(pages?.[0]).toBe('প্রথম পাতা আমরা জানি');
    expect(searchBookText(pages, 'জানি')).toHaveLength(1);
    const found = searchBookText(pages, 'F = ma');
    expect(found).toHaveLength(1);
    expect(found[0].page).toBe(1);
    expect(found[0].snippet).toContain('F = ma');
  });

  it('is case-insensitive and reports the page index the board uses', () => {
    const hits = searchBookText(['alpha', 'BETA gamma', 'gamma delta'], 'gamma');
    expect(hits.map((hit) => hit.page)).toEqual([1, 2]);
  });

  it('refuses a query too short to be useful', () => {
    expect(searchBookText(['alpha'], 'a')).toEqual([]);
    expect(searchBookText(['alpha'], '  ')).toEqual([]);
    expect(searchBookText(null, 'alpha')).toEqual([]);
  });

  it('caps the number of hits and marks a cut snippet', () => {
    const pages = Array.from({ length: 30 }, () => `prefix ${'x'.repeat(200)} needle ${'y'.repeat(200)}`);
    expect(searchBookText(pages, 'needle', 5)).toHaveLength(5);
    const [hit] = searchBookText(['a'.repeat(200) + ' needle ' + 'b'.repeat(200)], 'needle');
    expect(hit.snippet.startsWith('…')).toBe(true);
    expect(hit.snippet.endsWith('…')).toBe(true);
  });

  it('survives a missing entry, a broken entry and an oversized index', () => {
    expect(loadBookText('nothing')).toBeNull();
    expect(loadBookText(null)).toBeNull();
    localStorage.setItem('vclass.booktext.broken', '{not json');
    expect(loadBookText('broken')).toBeNull();
    localStorage.setItem('vclass.booktext.odd', JSON.stringify([1, 'two']));
    expect(loadBookText('odd')).toEqual(['', 'two']);
    expect(saveBookText('huge', ['x'.repeat(600 * 1024)])).toBe(false);
    expect(saveBookText('', ['x'])).toBe(false);
    expect(saveBookText('empty', [])).toBe(false);
  });

  it('drops the index of a removed book and normalises whitespace', () => {
    saveBookText('gone', ['a b']);
    dropBookText('gone');
    expect(loadBookText('gone')).toBeNull();
    expect(cleanPageText('  a\t\n b  ')).toBe('a b');
  });
});
