/**
 * Render a DOCX into board-sized page images, with no server and no office suite.
 *
 * A DOCX is a ZIP of XML. This reader opens `word/document.xml`, keeps paragraph order, follows the
 * image relationships, and lays the text and pictures onto white pages. It is a faithful reading
 * view, not a pixel-perfect Word renderer: styles, footnotes, headers, equations and tracked changes
 * are not reproduced.
 */
import { readEntry, resolvePartPath, zipEntries, type ZipEntry } from './pptx-import';

const MAX_DOCX_PAGES = 12;
const PAGE_W = 960;
const PAGE_H = 1240;
const MARGIN = 78;
const BODY_W = PAGE_W - MARGIN * 2;
const FONT = '30px "VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif';
const LINE_H = 46;
const PARAGRAPH_GAP = 14;

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export interface DocxBlock {
  text: string;
  images: string[];
}

/** The words and image relationship ids of one paragraph, in document order. */
export function docxBlocks(xml: string): DocxBlock[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagNameNS('*', 'p'));
  const blocks: DocxBlock[] = [];
  for (const paragraph of paragraphs) {
    const pieces: string[] = [];
    for (const node of Array.from(paragraph.getElementsByTagNameNS('*', '*'))) {
      const local = node.localName;
      if (local === 't') pieces.push(node.textContent ?? '');
      else if (local === 'tab') pieces.push('\t');
      else if (local === 'br' || local === 'cr') pieces.push('\n');
    }
    const images = Array.from(paragraph.getElementsByTagNameNS('*', 'blip'))
      .map((blip) => blip.getAttributeNS(REL_NS, 'embed') ?? blip.getAttribute('r:embed') ?? '')
      .filter(Boolean);
    const text = pieces.join('').replace(/[ \t]+\n/g, '\n').trimEnd();
    if (text || images.length) blocks.push({ text, images });
  }
  return blocks;
}

function imageRelationships(xml: string): Map<string, string> {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const map = new Map<string, string>();
  for (const rel of Array.from(doc.getElementsByTagNameNS('*', 'Relationship'))) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    const type = rel.getAttribute('Type') ?? '';
    if (id && target && /\/image$/.test(type)) map.set(id, resolvePartPath('word/document.xml', target));
  }
  return map;
}

function mimeFor(name: string): string {
  if (/\.png$/i.test(name)) return 'image/png';
  if (/\.gif$/i.test(name)) return 'image/gif';
  if (/\.webp$/i.test(name)) return 'image/webp';
  if (/\.svg$/i.test(name)) return 'image/svg+xml';
  return 'image/jpeg';
}

async function loadImage(bytes: Uint8Array, name: string): Promise<{ image: HTMLImageElement; release: () => void } | null> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeFor(name) }));
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return { image, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

function wrap(context: CanvasRenderingContext2D, text: string): string[] {
  const lines: string[] = [];
  for (const raw of text.split('\n')) {
    if (!raw) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of raw.split(/(\s+)/)) {
      const next = line + word;
      if (line && context.measureText(next).width > BODY_W) {
        lines.push(line.trimEnd());
        line = word.trimStart();
      } else {
        line = next;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function dataUrl(canvas: HTMLCanvasElement): string {
  for (const quality of [0.85, 0.7, 0.55]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 3_400_000) return data;
  }
  throw new Error('a DOCX page is too large for the board');
}

/** Render one DOCX into up to twelve page images, ready for `Classroom.addBook`. */
export async function docxPageImages(
  file: File,
  maxPages = MAX_DOCX_PAGES,
  sink?: string[],
): Promise<string[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = new Map<string, ZipEntry>();
  for (const entry of zipEntries(bytes)) entries.set(entry.name.replace(/^\//, ''), entry);

  const documentEntry = entries.get('word/document.xml');
  if (!documentEntry) throw new Error('not a DOCX file (word/document.xml is missing)');
  const documentXml = new TextDecoder().decode(await readEntry(bytes, documentEntry));
  const blocks = docxBlocks(documentXml);

  const relEntry = entries.get('word/_rels/document.xml.rels');
  const relationships = relEntry
    ? imageRelationships(new TextDecoder().decode(await readEntry(bytes, relEntry)))
    : new Map<string, string>();

  const pages: string[] = [];
  let canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  let context = canvas.getContext('2d');
  if (!context) throw new Error('this browser cannot render a DOCX page');
  let y = MARGIN;

  const startPage = () => {
    canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    context = canvas.getContext('2d');
    if (!context) throw new Error('this browser cannot render a DOCX page');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, PAGE_W, PAGE_H);
    context.fillStyle = '#111827';
    context.font = FONT;
    context.textBaseline = 'top';
    y = MARGIN;
  };
  let pageText = '';
  const finishPage = () => {
    if (pages.length >= maxPages) return;
    if (y > MARGIN || pages.length === 0) {
      pages.push(dataUrl(canvas));
      if (sink) sink.push(pageText);
      pageText = '';
    }
  };
  const ensureRoom = (height: number) => {
    if (y + height > PAGE_H - MARGIN) {
      finishPage();
      if (pages.length >= maxPages) return false;
      startPage();
    }
    return pages.length < maxPages;
  };

  startPage();
  for (const block of blocks) {
    if (pages.length >= maxPages) break;
    if (block.text) {
      for (const line of wrap(context, block.text)) {
        if (!ensureRoom(LINE_H)) break;
        context.fillText(line, MARGIN, y);
        pageText += `${line} `;
        y += LINE_H;
      }
      y += PARAGRAPH_GAP;
    }
    for (const id of block.images) {
      const path = relationships.get(id);
      const entry = path ? entries.get(path) : undefined;
      if (!path || !entry) continue;
      const loaded = await loadImage(await readEntry(bytes, entry), path);
      if (!loaded) continue;
      const { image, release } = loaded;
      const scale = Math.min(1, BODY_W / image.width, 460 / image.height);
      const w = Math.max(1, Math.round(image.width * scale));
      const h = Math.max(1, Math.round(image.height * scale));
      if (!ensureRoom(h + 18)) {
        release();
        break;
      }
      context.drawImage(image, MARGIN + Math.round((BODY_W - w) / 2), y, w, h);
      release();
      y += h + 18;
    }
  }
  finishPage();
  if (!pages.length) throw new Error('the DOCX has no readable text or picture');
  return pages;
}
