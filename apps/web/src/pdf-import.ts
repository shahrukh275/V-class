import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/**
 * Render PDF pages to JPEG data URLs. The board object model stores pictures, so a PDF becomes one
 * picture per page that the teacher can move, keep and erase; it is not a live PDF viewer.
 * PDF.js is loaded lazily so a classroom that never imports a PDF does not pay for the parser.
 */
const MAX_PDF_PAGES = 12;

/** A PDF may have hundreds of pages; one board object per page stops at a classroom-sized batch. */
export function pdfPageLimit(numPages: number, maxPages = MAX_PDF_PAGES): number {
  if (!Number.isFinite(numPages) || numPages < 1) return 1;
  return Math.max(1, Math.min(Math.trunc(maxPages), Math.trunc(numPages)));
}

type PdfPage = {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
  cleanup: () => void;
};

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

export async function pdfPageImages(file: File, maxPages = MAX_PDF_PAGES): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await loadingTask.promise;
    const total = pdfPageLimit(pdf.numPages, maxPages);
    const pages: string[] = [];
    for (let number = 1; number <= total; number += 1) {
      const page = (await pdf.getPage(number)) as unknown as PdfPage;
      try {
        pages.push(await renderPage(page));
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
