// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanPageText, dropBookText, loadBookBoxes, loadBookText, saveBookText, searchBookText } from '../src/engine/book-text';
import { groupTextLines } from '../src/pdf-import';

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

  it('keeps the line boxes when the import had them, and drops them when they are too big', () => {
    const boxes = [
      { w: 595, h: 842, lines: [{ t: 'প্রথম লাইন', x: 40, y: 60, w: 300, h: 12 }] },
      null,
    ];
    expect(saveBookText('geo', ['প্রথম পাতা', ''], boxes)).toBe(true);
    expect(loadBookText('geo')).toEqual(['প্রথম পাতা', '']);
    expect(loadBookBoxes('geo')?.[0]?.lines[0].t).toBe('প্রথম লাইন');
    expect(loadBookBoxes('geo')?.[1]).toBeNull();
    // a version-1 index (a plain list) still loads, and simply has no boxes to select
    localStorage.setItem('vclass.booktext.v1', JSON.stringify(['পুরোনো পাতা']));
    expect(loadBookText('v1')).toEqual(['পুরোনো পাতা']);
    expect(loadBookBoxes('v1')).toBeNull();
    // past the box budget the words stay searchable and the boxes are dropped
    const fat = [{ w: 595, h: 842, lines: Array.from({ length: 12000 }, (_, i) => ({ t: 'শব্দ'.repeat(20), x: 1, y: i, w: 90, h: 9 })) }];
    expect(saveBookText('fat', ['শব্দ'], fat)).toBe(true);
    expect(loadBookText('fat')).toEqual(['শব্দ']);
    expect(loadBookBoxes('fat')).toBeNull();
  });

  it('survives a missing entry, a broken entry and an oversized index', () => {
    expect(loadBookText('nothing')).toBeNull();
    expect(loadBookText(null)).toBeNull();
    localStorage.setItem('vclass.booktext.broken', '{not json');
    expect(loadBookText('broken')).toBeNull();
    localStorage.setItem('vclass.booktext.odd', JSON.stringify([1, 'two']));
    expect(loadBookText('odd')).toEqual(['', 'two']);
    expect(saveBookText('huge', ['x'.repeat(1000 * 1024)])).toBe(false);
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

describe('page geometry for selectable words', () => {
  it('groups runs into printed lines, with a space where the gap is a word break', () => {
    const items = [
      { str: 'আমরা', transform: [1, 0, 0, 1, 40, 800], width: 30, height: 12 },
      { str: 'জানি', transform: [1, 0, 0, 1, 80, 800], width: 24, height: 12 },
      { str: 'পরের', transform: [1, 0, 0, 1, 40, 780], width: 30, height: 12 },
      { str: 'লাইন', transform: [1, 0, 0, 1, 74, 780], width: 24, height: 12 },
      { str: '   ', transform: [1, 0, 0, 1, 300, 700], width: 6, height: 12 },
    ];
    const lines = groupTextLines(items, 842);
    expect(lines).toHaveLength(2);
    expect(lines[0].t).toBe('আমরা জানি');
    expect(lines[1].t).toBe('পরের লাইন');
    // y is measured from the top of the page, and the box covers both runs
    expect(lines[0].y).toBeCloseTo(842 - 800 - 12, 5);
    expect(lines[0].x).toBe(40);
    expect(lines[0].w).toBeCloseTo(80 + 24 - 40, 5);
  });

  it('ignores a run with no place on the page', () => {
    expect(groupTextLines([{ str: 'লেখা' }, { str: 'লেখা', transform: [1, 0, 0, 1, 10, 10] }], 100)).toHaveLength(1);
  });
});
