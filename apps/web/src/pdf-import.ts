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
