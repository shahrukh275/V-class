// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { boardSvgMarkup } from '../src/board-export';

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
