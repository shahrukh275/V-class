import { describe, expect, it } from 'vitest';
import { joinTextItems, pdfPageLimit } from '../src/pdf-import';

describe('PDF text layer', () => {
  it('joins the runs PDF.js returns and honours the end-of-line flag', () => {
    expect(
      joinTextItems([{ str: 'Newton' }, { str: "'s" }, { str: 'second law', hasEOL: true }, { str: 'F = ma' }]),
    ).toBe("Newton'ssecond law F = ma");
  });

  it('skips items without a string and never throws on an empty page', () => {
    expect(joinTextItems([{}, { str: undefined }, { str: 'ok' }])).toBe('ok');
    expect(joinTextItems([])).toBe('');
  });

  it('caps a book at the classroom-sized batch', () => {
    expect(pdfPageLimit(200)).toBe(12);
    expect(pdfPageLimit(3)).toBe(3);
    expect(pdfPageLimit(0)).toBe(1);
    expect(pdfPageLimit(Number.NaN)).toBe(1);
  });
});
