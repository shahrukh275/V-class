// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { rasterFillSrc, svgFillSrc } from '../src/engine/svg-fill';
import { Classroom } from '../src/engine/classroom';

const asBase64 = (text: string) => `data:image/svg+xml;base64,${btoa(String.fromCharCode(...new TextEncoder().encode(text)))}`;
const asPlain = (text: string) => `data:image/svg+xml,${encodeURIComponent(text)}`;

const DRAWING = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#c2261f"/></svg>';

describe('a local SVG can fill a shape (ADR-115 amendment)', () => {
  it('takes a plain and a base64 SVG, and re-encodes it as a clean data URL', () => {
    for (const src of [asPlain(DRAWING), asBase64(DRAWING)]) {
      const clean = svgFillSrc(src);
      expect(clean).toContain('data:image/svg+xml,');
      expect(decodeURIComponent(clean!.replace('data:image/svg+xml,', ''))).toBe(DRAWING);
    }
  });

  it('refuses an SVG that carries a script, an event handler or an outside link', () => {
    expect(svgFillSrc(asPlain('<svg><script>alert(1)</script></svg>'))).toBeNull();
    expect(svgFillSrc(asPlain('<svg onload="alert(1)"></svg>'))).toBeNull();
    expect(svgFillSrc(asPlain('<svg><image href="https://example.test/a.png"/></svg>'))).toBeNull();
    expect(svgFillSrc(asPlain('<svg><foreignObject><body>x</body></foreignObject></svg>'))).toBeNull();
    expect(svgFillSrc(asPlain('<svg><a xlink:href="javascript:alert(1)"/></svg>'))).toBeNull();
  });

  it('refuses what is not an SVG at all', () => {
    expect(svgFillSrc('data:image/png;base64,AAAA')).toBeNull();
    expect(svgFillSrc(asPlain('<html>hello</html>'))).toBeNull();
    expect(svgFillSrc(asPlain(`<svg>${'x'.repeat(500_000)}</svg>`))).toBeNull();
  });

  it('a raster picture keeps the old rule: local, base64, PNG/JPEG/WebP', () => {
    expect(rasterFillSrc('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(rasterFillSrc('data:image/gif;base64,R0lGODlh')).toBe(false);
    expect(rasterFillSrc('https://example.test/a.png')).toBe(false);
  });

  it('the classroom fills a shape with a clean SVG and refuses a scripted one', () => {
    const classroom = new Classroom();
    const circle = classroom.board.add({ type: 'shape', shape: 'circle', label: 'বৃত্ত', x: 60, y: 60, w: 200, h: 200 });
    expect(classroom.fillShape(circle.id, asPlain(DRAWING), 'বৃত্ত.svg')).toBe(true);
    const filled = classroom.board.live().find((object) => object.id === circle.id)!;
    expect(filled.fill?.src).toContain('data:image/svg+xml,');
    expect(filled.fill?.alt).toBe('বৃত্ত.svg');

    const square = classroom.board.add({ type: 'shape', shape: 'rect', label: 'আয়ত', x: 300, y: 60, w: 200, h: 200 });
    expect(classroom.fillShape(square.id, asPlain('<svg><script>x()</script></svg>'))).toBe(false);
    expect(classroom.board.live().find((object) => object.id === square.id)!.fill).toBeFalsy();
  });
});
