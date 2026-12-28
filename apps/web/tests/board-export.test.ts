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
  it('keeps lesson content and strips editor chrome', () => {
    const markup = boardSvgMarkup(svgWithChrome());
    expect(markup).toContain('x + 1');
    expect(markup).not.toContain('class="selection"');
    expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(markup).toContain('width="1280"');
    expect(markup).toContain('height="720"');
  });
});
