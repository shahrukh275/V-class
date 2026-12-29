import bengaliFontUrl from './assets/fonts/noto-sans-bengali-bengali-400-normal.woff2?url';
import { latexToSvg, layout } from './engine/latex-svg';
import { BOARD_HEIGHT, BOARD_WIDTH } from './engine/types';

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

export async function boardSvgMarkup(svg: SVGSVGElement): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(EDITOR_CHROME).forEach((node) => node.remove());
  replaceEquations(clone);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(BOARD_WIDTH));
  clone.setAttribute('height', String(BOARD_HEIGHT));
  clone.removeAttribute('class');
  return embedBengaliFont(new XMLSerializer().serializeToString(clone), clone);
}

/** Download the board as an SVG file; the caller supplies the live `.board-svg` element. */
export async function downloadBoardSvg(svg: SVGSVGElement, filename = 'v-class-board.svg'): Promise<void> {
  const blob = new Blob([await boardSvgMarkup(svg)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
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
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('the board SVG could not be rasterised'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('this browser has no 2D canvas');
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('the PNG could not be encoded');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadBoardPng(svg: SVGSVGElement, filename = 'v-class-board.png', scale = 2): Promise<void> {
  const blob = await boardPngBlob(svg, scale);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
