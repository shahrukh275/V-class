import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// PDF.js runs its parser in a worker; in a Node test there is no bundler to serve one, so the fake
// worker is pointed at the real file on disk. The extraction path itself is the code under test.
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.js?url', () => ({
  default: resolve(process.cwd(), 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.js'),
}));

import { pdfPageImages, type PageBoxes } from '../src/pdf-import';

/** A one-page PDF with a real text object, so PDF.js itself is exercised rather than a stub. */
function samplePdf(text: string): ArrayBuffer {
  const content = `BT /F1 18 Tf 72 720 Td (${text}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = Buffer.from(pdf, 'latin1');
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('PDF text extraction', () => {
  it('reads the words of a real PDF page and keeps them in page order', async () => {
    const file = new File([samplePdf('Newton second law F = ma')], 'sample.pdf', { type: 'application/pdf' });
    const texts: string[] = [];
    const pages = await pdfPageImages(file, 12, texts, async () => 'data:image/png;base64,AAAA');
    expect(pages).toHaveLength(1);
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain('Newton second law F = ma');
  });

  it('keeps where each printed line sits, so the words can be selected on the page', async () => {
    const file = new File([samplePdf('Newton second law F = ma')], 'sample.pdf', { type: 'application/pdf' });
    const texts: string[] = [];
    const boxes: (PageBoxes | null)[] = [];
    await pdfPageImages(file, 12, texts, async () => 'data:image/png;base64,AAAA', boxes);
    expect(boxes).toHaveLength(1);
    const page = boxes[0];
    expect(page?.w).toBeCloseTo(612, 0);
    expect(page?.h).toBeCloseTo(792, 0);
    const line = page?.lines.find((candidate) => candidate.t.includes('Newton'));
    expect(line).toBeDefined();
    // the text was placed at 72,720 in a 612x792 page: left edge 72, top edge near 792-720-size
    expect(line!.x).toBeGreaterThan(60);
    expect(line!.x).toBeLessThan(90);
    expect(line!.y).toBeGreaterThan(50);
    expect(line!.y).toBeLessThan(90);
    expect(line!.w).toBeGreaterThan(100);
  });
});
