import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/**
 * Render the first page of a PDF to a JPEG data URL. The board object model only stores images,
 * so a PDF becomes a picture the teacher can move, keep and erase; it is not a live PDF viewer.
 * PDF.js is loaded lazily so a classroom that never imports a PDF does not pay for the parser.
 */
export async function pdfFirstPageImage(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1.5 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('this browser cannot render a PDF page');
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  await loadingTask.destroy();

  // A photographed page can be large; the board caps a picture at about 2 MB of base64.
  for (const quality of [0.9, 0.75, 0.55]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 3_000_000) return data;
  }
  throw new Error('the PDF page is too large for the board; use a smaller page or a picture');
}
