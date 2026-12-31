// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { pptxPageLimit, resolvePartPath, slideOutline, zipEntries } from '../src/pptx-import';

/** A tiny stored-only ZIP, enough to exercise the central-directory reader. */
function storedZip(files: { name: string; text: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.text);
    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, 0, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    locals.push(local);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of locals) {
    out.set(part, at);
    at += part.length;
  }
  for (const part of centrals) {
    out.set(part, at);
    at += part.length;
  }
  out.set(end, at);
  return out;
}

describe('PPTX reading', () => {
  it('reads the ZIP central directory without a library', () => {
    const zip = storedZip([
      { name: 'ppt/presentation.xml', text: '<p:presentation/>' },
      { name: 'ppt/slides/slide1.xml', text: '<p:sld/>' },
    ]);
    const entries = zipEntries(zip);
    expect(entries.map((entry) => entry.name)).toEqual(['ppt/presentation.xml', 'ppt/slides/slide1.xml']);
    expect(entries.every((entry) => entry.method === 0)).toBe(true);
    expect(entries[1].compressedSize).toBe('<p:sld/>'.length);
  });

  it('resolves OPC parent paths', () => {
    expect(resolvePartPath('ppt/presentation.xml', 'slides/slide1.xml')).toBe('ppt/slides/slide1.xml');
    expect(resolvePartPath('ppt/slides/slide1.xml', '../media/image1.png')).toBe('ppt/media/image1.png');
    expect(resolvePartPath('ppt/slides/slide1.xml', '/ppt/media/a.png')).toBe('ppt/media/a.png');
  });

  it('takes the first text run as the title and the rest as body lines', () => {
    const xml = `<?xml version="1.0"?>
      <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
             xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree>
          <p:sp><p:txBody><a:p><a:r><a:t>আমার পাঠ</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:txBody><a:p><a:r><a:t>প্রথম লাইন</a:t></a:r></a:p>
            <a:p><a:r><a:t>দ্বিতীয় লাইন</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree></p:cSld>
      </p:sld>`;
    expect(slideOutline(xml)).toEqual({ title: 'আমার পাঠ', lines: ['প্রথম লাইন', 'দ্বিতীয় লাইন'] });
  });

  it('caps a huge deck and never returns zero pages', () => {
    expect(pptxPageLimit(4)).toBe(4);
    expect(pptxPageLimit(400)).toBe(12);
    expect(pptxPageLimit(0)).toBe(1);
    expect(pptxPageLimit(Number.NaN)).toBe(1);
  });
});
