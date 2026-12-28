import { describe, expect, it } from 'vitest';
import { pdfPageLimit } from '../src/pdf-import';

describe('pdfPageLimit', () => {
  it('adds every page of a normal worksheet', () => {
    expect(pdfPageLimit(4)).toBe(4);
    expect(pdfPageLimit(1)).toBe(1);
  });

  it('caps a huge PDF and never returns zero pages', () => {
    expect(pdfPageLimit(400)).toBe(12);
    expect(pdfPageLimit(400, 20)).toBe(20);
    expect(pdfPageLimit(0)).toBe(1);
    expect(pdfPageLimit(Number.NaN)).toBe(1);
  });
});
