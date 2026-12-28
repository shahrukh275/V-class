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
