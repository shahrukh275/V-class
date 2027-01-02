// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { boardSlicePngBlob, boardSvgMarkup } from '../src/board-export';
import { pageLabel, pageSlice } from '../src/engine/pages';

function svgWithChrome(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1280 720');
  svg.setAttribute('class', 'board-svg');
  const selection = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  selection.setAttribute('class', 'selection');
  svg.appendChild(selection);
  const content = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  content.textContent = 'x + 1';
  svg.appendChild(content);
  return svg;
}

describe('board export', () => {
  it('keeps lesson content and strips editor chrome', async () => {
    const markup = await boardSvgMarkup(svgWithChrome());
    expect(markup).toContain('x + 1');
    expect(markup).not.toContain('class="selection"');
    expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(markup).toContain('width="1280"');
    expect(markup).toContain('height="720"');
  });

  it('rebuilds a KaTeX foreignObject from plain SVG so the canvas is never tainted', async () => {
    const svg = svgWithChrome();
    const fo = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
    fo.setAttribute('x', '10');
    fo.setAttribute('y', '20');
    fo.setAttribute('data-latex', '\\frac{1}{f}');
    fo.setAttribute('data-size', '30');
    fo.setAttribute('data-ink', '#ffffff');
    svg.appendChild(fo);
    const markup = await boardSvgMarkup(svg);
    expect(markup).not.toContain('foreignObject');
    expect(markup).toContain('<line');
    expect(markup).toContain('#ffffff');
  });
});

describe('PNG export dimensions', () => {
  it('defaults to 2x and clamps unsafe scales', async () => {
    const { boardPngSize } = await import('../src/board-export');
    expect(boardPngSize()).toEqual({ width: 2560, height: 1440 });
    expect(boardPngSize(0)).toEqual({ width: 1280, height: 720 });
    expect(boardPngSize(99)).toEqual({ width: 3840, height: 2160 });
  });
});

describe('a page as a picture', () => {
  it('cuts the board at its page edges, the width of the whole board', () => {
    expect(pageSlice({ from: 400, to: 1100 }, 1280)).toEqual({ x: 0, y: 400, w: 1280, h: 700 });
    // a page with no height left is still one pixel, so the export never asks a canvas for nothing
    expect(pageSlice({ from: 400, to: 400 }, 1280).h).toBe(1);
  });

  it('numbers the page in both languages, and never below one', () => {
    expect(pageLabel(0, 5, true)).toBe('পাতা 1 / 5');
    expect(pageLabel(2, 5, false)).toBe('page 3 / 5');
    expect(pageLabel(-3, 2, false)).toBe('page 1 / 2');
  });

  it('draws one page exactly, with its number in the corner', async () => {
    // a Bengali caption pulls the bundled woff2 in, exactly as a real Bengali lesson does
    vi.stubGlobal('fetch', vi.fn(async () => ({ arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer })));
    const svg = svgWithChrome();
    const markup = await boardSvgMarkup(svg, { view: { x: 0, y: 400, w: 1280, h: 700 }, label: 'পাতা 2 / 3' });
    expect(markup).toContain('viewBox="0 400 1280 700"');
    expect(markup).toContain('width="1280"');
    expect(markup).toContain('height="700"');
    expect(markup).toContain('পাতা 2 / 3');
    // the caption is a light pill, so it reads on a blackboard and on printed paper
    expect(markup).toContain('rgba(255,255,255,0.88)');
    expect(markup).not.toContain('class="selection"');
    expect(markup).toContain('@font-face');
    vi.unstubAllGlobals();
  });

  it('keeps the whole board when no slice is asked for', async () => {
    const markup = await boardSvgMarkup(svgWithChrome());
    expect(markup).toContain('viewBox="0 0 1280 720"');
    expect(markup).not.toContain('পাতা');
  });

  it('refuses a raster request in a host without a canvas instead of writing an empty file', async () => {
    // jsdom has no 2D canvas: the export must fail loudly, never save a blank page
    await expect(boardSlicePngBlob(svgWithChrome(), { x: 0, y: 0, w: 1280, h: 720 }, 'পাতা 1 / 1')).rejects.toThrow();
  });
});
