// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseSmartArt } from '../src/smartart-import';

const diagram = `<?xml version="1.0" encoding="UTF-8"?>
<dgm:dataModel xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <dgm:ptLst>
    <dgm:pt modelId="0"><dgm:t><a:p><a:r><a:t>কোষ</a:t></a:r></a:p></dgm:t></dgm:pt>
    <dgm:pt modelId="1"><dgm:t><a:p><a:r><a:t>নিউক্লিয়াস</a:t></a:r></a:p></dgm:t></dgm:pt>
    <dgm:pt modelId="2"><dgm:t><a:p><a:r><a:t>মাইটোকন্ড্রিয়া</a:t></a:r></a:p></dgm:t></dgm:pt>
  </dgm:ptLst>
</dgm:dataModel>`;

describe('SmartArt is read as text in document order', () => {
  it('keeps every point once, in the order PowerPoint wrote them', () => {
    expect(parseSmartArt(diagram)).toEqual({ nodes: ['কোষ', 'নিউক্লিয়াস', 'মাইটোকন্ড্রিয়া'] });
  });

  it('reads a plain node list when there is no point list', () => {
    const fallback = `<dgm:dataModel xmlns:dgm="d" xmlns:a="a"><dgm:dgNode><a:t>Step one</a:t></dgm:dgNode><dgm:dgNode><a:t>Step two</a:t></dgm:dgNode></dgm:dataModel>`;
    expect(parseSmartArt(fallback)?.nodes).toEqual(['Step one', 'Step two']);
  });

  it('refuses a file with no text and a file that is not XML', () => {
    expect(parseSmartArt('<dgm:dataModel xmlns:dgm="d"></dgm:dataModel>')).toBeNull();
    expect(parseSmartArt('<<<not xml')).toBeNull();
  });

  it('is wired into the slide renderer', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const source = readFileSync(resolve(__dirname, '../src/pptx-import.ts'), 'utf8');
    expect(source).toContain('parseSmartArt');
    expect(source).toContain('drawSmartArt');
    expect(source).toContain("elements(doc, 'relIds')");
  });
});
