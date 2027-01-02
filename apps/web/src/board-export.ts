import bengaliFontUrl from './assets/fonts/noto-sans-bengali-bengali-400-normal.woff2?url';
import { latexToSvg, layout } from './engine/latex-svg';
import { BOARD_HEIGHT, BOARD_WIDTH } from './engine/types';
import { pageLabel, pageSlice } from './engine/pages';
import { saveBlob } from './save-file';

/** Selection handles, rubber bands and rotate knobs are editor chrome, never lesson content. */
const EDITOR_CHROME = '.selection, .board-band, .rotate-handle';

/** A standalone SVG of the visible board, safe to open or print without the app around it. */
/**
 * A `foreignObject` (KaTeX) taints any canvas it is drawn into, so the export rebuilds every equation
 * from SVG primitives before the raster step. `data-latex` carries the source for exactly this reason.
 */
function replaceEquations(clone: SVGSVGElement): void {
  clone.querySelectorAll('foreignObject[data-latex]').forEach((node) => {
    const latex = node.getAttribute('data-latex') ?? '';
    const size = Number(node.getAttribute('data-size') ?? 30);
    const ink = node.getAttribute('data-ink') ?? '#12263a';
    const x = Number(node.getAttribute('x') ?? 0);
    const y = Number(node.getAttribute('y') ?? 0);
    const baseline = y + layout(latex, size).ascent + 8;
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.innerHTML = latexToSvg(latex, x, baseline, size, ink);
    node.replaceWith(group);
  });
  clone.querySelectorAll('foreignObject').forEach((node) => node.remove());
}

const BENGALI = /[\u0980-\u09FF]/;

/** A Bengali lesson exported without its font is a page of empty boxes, so the font travels with it. */
async function embedBengaliFont(markup: string, clone: SVGSVGElement): Promise<string> {
  if (!BENGALI.test(clone.textContent ?? '')) return markup;
  const font = await fetch(bengaliFontUrl).then((r) => r.arrayBuffer());
  const bytes = new Uint8Array(font);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const base64 = btoa(binary);
  const style = `<style>@font-face{font-family:'VClassExportBn';src:url(data:font/woff2;base64,${base64}) format('woff2');}` +
    `.board-text{font-family:'VClassExportBn','Noto Sans Bengali',sans-serif;}</style>`;
  return markup.replace(/(<svg[^>]*>)/, `$1${style}`);
}

/** One page of the lesson as a picture: the slice of the board it covers, plus the caption in the corner. */
export interface BoardSlice {
  /** the part of the board to draw, in board units, as an SVG `viewBox` */
  view?: { x: number; y: number; w: number; h: number };
  /** "পাতা ২ / ৫" — written in a light pill so it reads on a blackboard and on paper */
  label?: string;
}

function addLabel(clone: SVGSVGElement, view: { x: number; y: number; w: number; h: number }, text: string): void {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const width = Math.max(60, text.length * 17 + 24);
  const height = 40;
  const x = view.x + view.w - width - 18;
  const y = view.y + view.h - height - 16;
  const pill = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  pill.setAttribute('x', String(x));
  pill.setAttribute('y', String(y));
  pill.setAttribute('width', String(width));
  pill.setAttribute('height', String(height));
  pill.setAttribute('rx', '12');
  pill.setAttribute('fill', 'rgba(255,255,255,0.88)');
  const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  label.setAttribute('x', String(x + width / 2));
  label.setAttribute('y', String(y + height / 2 + 8));
  label.setAttribute('text-anchor', 'middle');
  label.setAttribute('font-family', 'Inter, "Noto Sans Bengali", system-ui, sans-serif');
  label.setAttribute('font-size', '22');
  label.setAttribute('fill', '#12263a');
  label.textContent = text;
  group.appendChild(pill);
  group.appendChild(label);
  clone.appendChild(group);
}

export async function boardSvgMarkup(svg: SVGSVGElement, slice: BoardSlice = {}): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(EDITOR_CHROME).forEach((node) => node.remove());
  replaceEquations(clone);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  // a slice draws one page exactly; without one the export keeps the whole board, as it always has
  const view = slice.view;
  clone.setAttribute('viewBox', view ? `${view.x} ${view.y} ${view.w} ${view.h}` : `0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`);
  clone.setAttribute('width', String(view ? view.w : BOARD_WIDTH));
  clone.setAttribute('height', String(view ? view.h : BOARD_HEIGHT));
  clone.removeAttribute('class');
  if (view && slice.label) addLabel(clone, view, slice.label);
  return embedBengaliFont(new XMLSerializer().serializeToString(clone), clone);
}

/** Rasterise a standalone SVG at a pixel size; one path for the whole board and for a single page. */
async function rasterise(markup: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('the board SVG could not be rasterised'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('this browser has no 2D canvas');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('the PNG could not be encoded');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Download the board as an SVG file; the caller supplies the live `.board-svg` element. */
export async function downloadBoardSvg(svg: SVGSVGElement, filename = 'v-class-board.svg'): Promise<void> {
  const blob = new Blob([await boardSvgMarkup(svg)], { type: 'image/svg+xml;charset=utf-8' });
  await saveBlob(blob, filename);
}

/** PNG dimensions for the board export; scale is clamped so a typo cannot allocate a huge canvas. */
export function boardPngSize(scale = 2): { width: number; height: number } {
  const safe = Math.max(1, Math.min(3, scale));
  return { width: Math.round(BOARD_WIDTH * safe), height: Math.round(BOARD_HEIGHT * safe) };
}

/** Rasterise the same standalone SVG the SVG export uses, so neither path includes editor chrome. */
export async function boardPngBlob(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const markup = await boardSvgMarkup(svg);
  const { width, height } = boardPngSize(scale);
  return rasterise(markup, width, height);
}

/** One page of the lesson as a PNG, with its page number written into the corner. */
export async function boardSlicePngBlob(
  svg: SVGSVGElement,
  view: { x: number; y: number; w: number; h: number },
  label: string,
  scale = 2,
): Promise<Blob> {
  const markup = await boardSvgMarkup(svg, { view, label });
  const safe = Math.max(1, Math.min(3, scale));
  return rasterise(markup, view.w * safe, view.h * safe);
}

/**
 * Save every page as its own PNG, one file per page, each carrying "পাতা n / N". A teacher who prints a lesson
 * page by page has the numbers on the paper without writing them; a single page keeps working exactly as before.
 */
export async function downloadBoardPages(
  svg: SVGSVGElement,
  pages: { from: number; to: number }[],
  bn: boolean,
  base = 'v-class-page',
  scale = 2,
): Promise<number> {
  let saved = 0;
  for (const [index, page] of pages.entries()) {
    const blob = await boardSlicePngBlob(svg, pageSlice(page, BOARD_WIDTH), pageLabel(index, pages.length, bn), scale);
    await saveBlob(blob, `${base}-${index + 1}.png`);
    saved += 1;
  }
  return saved;
}

export async function downloadBoardPng(svg: SVGSVGElement, filename = 'v-class-board.png', scale = 2): Promise<void> {
  await saveBlob(await boardPngBlob(svg, scale), filename);
}
