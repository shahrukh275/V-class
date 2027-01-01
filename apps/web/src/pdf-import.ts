import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.js?url';

const MAX_PDF_PAGES = 12;

type NativePdf = { renderPages?: (base64: string, maxPages: number) => string };

/** The APK exposes the platform renderer; a browser does not, so PDF.js stays the fallback. */
async function nativePageImages(file: File, maxPages: number): Promise<string[] | null> {
  const bridge = (globalThis as unknown as { VClassPdf?: NativePdf }).VClassPdf;
  if (!bridge?.renderPages) return null;
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('could not read the PDF'));
    reader.readAsDataURL(file);
  });
  const result = JSON.parse(bridge.renderPages(base64, maxPages)) as { pages?: string[]; error?: string };
  if (result.error) throw new Error(result.error);
  if (!Array.isArray(result.pages) || result.pages.length === 0) throw new Error('the PDF has no page to render');
  return result.pages.map((page) => `data:image/jpeg;base64,${page}`);
}

/** A PDF may have hundreds of pages; one board object per page stops at a classroom-sized batch. */
export function pdfPageLimit(numPages: number, maxPages = MAX_PDF_PAGES): number {
  if (!Number.isFinite(numPages) || numPages < 1) return 1;
  return Math.max(1, Math.min(Math.trunc(maxPages), Math.trunc(numPages)));
}

export interface PageLine {
  /** the words on one visual line, joined */
  t: string;
  /** the line's box in PDF units, measured from the top-left of the page */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PageBoxes {
  /** the page in PDF units, so a painter can scale the lines onto the picture */
  w: number;
  h: number;
  lines: PageLine[];
}

type TextItem = { str?: string; transform?: number[]; width?: number; height?: number; hasEOL?: boolean };

type PdfPage = {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
  getTextContent: () => Promise<{ items: TextItem[] }>;
  cleanup: () => void;
};

/** How close two baselines must be to count as the same printed line, in PDF units. */
const LINE_TOLERANCE = 3.2;

/**
 * PDF.js gives runs of text with a matrix, not lines. Grouping the runs by baseline is what makes a page's
 * words selectable in place: one box per printed line, in page units, so the board can lay them over the
 * page picture at any zoom. Runs on one line are joined with a space where the gap is wide enough to be a
 * word break, and the box covers the whole line.
 */
export function groupTextLines(items: TextItem[], pageHeight: number): PageLine[] {
  const rows: { y: number; parts: { x: number; w: number; t: string; h: number }[] }[] = [];
  for (const item of items) {
    const text = typeof item.str === 'string' ? item.str : '';
    if (!text.trim()) continue;
    const transform = item.transform ?? [];
    const x = Number(transform[4]);
    const baseline = Number(transform[5]);
    if (!Number.isFinite(x) || !Number.isFinite(baseline)) continue;
    const size = Math.abs(Number(item.height) || Number(transform[3]) || 10);
    const width = Math.abs(Number(item.width) || 0);
    const row = rows.find((candidate) => Math.abs(candidate.y - baseline) <= LINE_TOLERANCE);
    if (row) row.parts.push({ x, w: width, t: text, h: size });
    else rows.push({ y: baseline, parts: [{ x, w: width, t: text, h: size }] });
  }
  const lines: PageLine[] = [];
  for (const row of rows) {
    row.parts.sort((a, b) => a.x - b.x);
    let text = '';
    let cursor = Number.NEGATIVE_INFINITY;
    for (const part of row.parts) {
      if (text && part.x - cursor > part.h * 0.2) text += ' ';
      text += part.t;
      cursor = part.x + part.w;
    }
    const left = row.parts[0].x;
    const right = Math.max(...row.parts.map((part) => part.x + part.w));
    const height = Math.max(...row.parts.map((part) => part.h));
    lines.push({
      t: text.replace(/\s+/g, ' ').trim(),
      x: left,
      y: pageHeight - row.y - height,
      w: Math.max(right - left, 1),
      h: height,
    });
  }
  return lines.filter((line) => line.t.length > 0);
}

async function renderPage(page: PdfPage): Promise<string> {
  const viewport = page.getViewport({ scale: 1.5 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('this browser cannot render a PDF page');
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  for (const quality of [0.9, 0.75, 0.55]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 3_000_000) return data;
  }
  throw new Error('a PDF page is too large for the board; use a smaller page or a picture');
}

/**
 * Renders each page and, when a `sink` is given, hands it the page's text in the same order. The words are
 * only available here: the board paints a page as a picture, so this is the one moment a book can be
 * indexed for the teacher's search.
 */
/** PDF.js hands back runs of text, not lines; `hasEOL` is the only line signal it gives. */
export function joinTextItems(items: { str?: string; hasEOL?: boolean }[]): string {
  let text = '';
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    text += item.str;
    if (item.hasEOL) text += ' ';
  }
  return text;
}

async function pageText(page: PdfPage): Promise<string> {
  try {
    const content = await page.getTextContent();
    return joinTextItems(content.items);
  } catch {
    // a page without a text layer (a scan) has nothing to search; that is the file, not a failure
    return '';
  }
}

async function pageBoxes(page: PdfPage): Promise<PageBoxes | null> {
  try {
    const content = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1 });
    const lines = groupTextLines(content.items, viewport.height);
    if (!lines.length) return null;
    return { w: viewport.width, h: viewport.height, lines };
  } catch {
    return null;
  }
}

export async function pdfPageImages(
  file: File,
  maxPages = MAX_PDF_PAGES,
  sink?: string[],
  render: (page: PdfPage) => Promise<string> = renderPage,
  geometry?: (PageBoxes | null)[],
): Promise<string[]> {
  // The legacy build keeps PDF.js working in the older WebView that ships with Android 11 and
  // below; the modern build uses syntax those engines reject, which looked like a broken PDF.
  try {
    const native = await nativePageImages(file, maxPages);
    if (native) return native;
  } catch {
    // PDF.js below is the fallback for a platform renderer that refuses this file.
  }
  const loaded = await import('pdfjs-dist/legacy/build/pdf.js');
  const pdfjs = (loaded as unknown as { default?: typeof loaded }).default ?? loaded;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // PDF.js 2.16 is pinned for the Android 11 WebView, and its font-matrix eval is the
    // GHSA-wgrm-67xf-hhpq hole: a crafted PDF could run script in the teacher's page. The
    // option is the vendor's mitigation for that range, so it must not be removed.
    isEvalSupported: false,
  });
  try {
    const pdf = await loadingTask.promise;
    const total = pdfPageLimit(pdf.numPages, maxPages);
    const pages: string[] = [];
    for (let number = 1; number <= total; number += 1) {
      const page = (await pdf.getPage(number)) as unknown as PdfPage;
      try {
        pages.push(await render(page));
        if (sink) sink.push(await pageText(page));
        if (geometry) geometry.push(await pageBoxes(page));
      } finally {
        page.cleanup();
      }
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}

/** Kept for callers that only want the first page; the import button now uses every page. */
export async function pdfFirstPageImage(file: File): Promise<string> {
  const [first] = await pdfPageImages(file, 1);
  if (!first) throw new Error('the PDF has no page to render');
  return first;
}
