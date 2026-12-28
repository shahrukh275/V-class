import { BOARD_HEIGHT, BOARD_WIDTH } from './engine/types';

/** Selection handles, rubber bands and rotate knobs are editor chrome, never lesson content. */
const EDITOR_CHROME = '.selection, .board-band, .rotate-handle';

/** A standalone SVG of the visible board, safe to open or print without the app around it. */
export function boardSvgMarkup(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(EDITOR_CHROME).forEach((node) => node.remove());
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(BOARD_WIDTH));
  clone.setAttribute('height', String(BOARD_HEIGHT));
  clone.removeAttribute('class');
  return new XMLSerializer().serializeToString(clone);
}

/** Download the board as an SVG file; the caller supplies the live `.board-svg` element. */
export function downloadBoardSvg(svg: SVGSVGElement, filename = 'v-class-board.svg'): void {
  const blob = new Blob([boardSvgMarkup(svg)], { type: 'image/svg+xml;charset=utf-8' });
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
  const markup = boardSvgMarkup(svg);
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
