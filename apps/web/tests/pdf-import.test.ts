import { readFileSync } from 'node:fs';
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

describe('a PDF cannot run script in the teacher page', () => {
  it('loads every document with eval disabled', () => {
    // PDF.js 2.16 is pinned for the Android 11 WebView and carries GHSA-wgrm-67xf-hhpq; the
    // option below is the vendor mitigation, so dropping it silently reopens the hole.
    const source = readFileSync(new URL('../src/pdf-import.ts', import.meta.url), 'utf8');
    expect(source).toContain('isEvalSupported: false');
    expect(source).not.toMatch(/isEvalSupported:\s*true/);
  });
});
