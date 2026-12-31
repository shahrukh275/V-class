// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docxBlocks } from '../src/docx-import';

describe('a DOCX is read as paragraphs in document order', () => {
  it('keeps text, tabs and line breaks and follows image relationships', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
        xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
        xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>প্রথম লাইন</w:t></w:r><w:r><w:tab/><w:t>কলাম</w:t></w:r></w:p>
          <w:p><w:r><w:t>দ্বিতীয়</w:t><w:br/><w:t>লাইন</w:t></w:r></w:p>
          <w:p><w:r><w:drawing><a:blip r:embed="rId7"/></w:drawing></w:r></w:p>
        </w:body>
      </w:document>`;
    expect(docxBlocks(xml)).toEqual([
      { text: 'প্রথম লাইন\tকলাম', images: [] },
      { text: 'দ্বিতীয়\nলাইন', images: [] },
      { text: '', images: ['rId7'] },
    ]);
  });

  it('does not invent a paragraph from empty body markup', () => {
    expect(docxBlocks('<w:document xmlns:w="x"><w:body/></w:document>')).toEqual([]);
  });
});
