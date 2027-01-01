/**
 * Render a PPTX into board-sized JPEG pages, without a server, a plugin or a paid library.
 *
 * A PPTX is a ZIP of XML and media. This reader opens the ZIP with the browser's own
 * `DecompressionStream`, takes the slide order from `presentation.xml`, and paints each slide's title,
 * text and pictures onto a canvas. It is deliberately a faithful outline, not a pixel-perfect
 * PowerPoint renderer: charts are drawn from their cached numbers (bar, line, pie); SmartArt, transitions
 * and embedded video are not reproduced.
 */

const MAX_PPTX_PAGES = 12;
const SLIDE_W = 960;
const SLIDE_H = 540;

import { drawChart, parseChart, type ChartSpec } from './chart-import';
import { drawSmartArt, parseSmartArt, type SmartArtSpec } from './smartart-import';

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

function findEocd(view: DataView): number {
  const min = Math.max(0, view.byteLength - 65_557);
  for (let at = view.byteLength - 22; at >= min; at -= 1) {
    if (view.getUint32(at, true) === 0x06054b50) return at;
  }
  return -1;
}

/** Read the ZIP central directory. Exported so the parser can be tested without a canvas. */
export function zipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocd(view);
  if (eocd < 0) throw new Error('not a PPTX file (no ZIP directory)');
  const count = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('broken PPTX directory');
    const method = view.getUint16(at + 10, true);
    const compressedSize = view.getUint32(at + 20, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    entries.push({ name, method, compressedSize, localOffset });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export async function readEntry(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(entry.localOffset, true) !== 0x04034b50) throw new Error('broken PPTX entry');
  const nameLen = view.getUint16(entry.localOffset + 26, true);
  const extraLen = view.getUint16(entry.localOffset + 28, true);
  const start = entry.localOffset + 30 + nameLen + extraLen;
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return data;
  if (entry.method !== 8) throw new Error('unsupported PPTX compression');
  if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot unpack a PPTX');
  const copy = new Uint8Array(data.length);
  copy.set(data);
  const body = new Blob([copy]);
  const stream = body.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Resolve an OPC relationship target against the part that owns the relationship. */
export function resolvePartPath(basePart: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const stack = basePart.split('/');
  stack.pop();
  for (const segment of target.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') stack.pop();
    else stack.push(segment);
  }
  return stack.join('/');
}

function relId(element: Element): string {
  return (
    element.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ??
    element.getAttribute('r:embed') ??
    element.getAttribute('embed') ??
    ''
  );
}

function elements(doc: Document, localName: string): Element[] {
  return Array.from(doc.getElementsByTagNameNS('*', localName));
}

/** The words on one slide, in document order. Exported for tests. */
export function slideOutline(xml: string): { title: string; lines: string[] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const text = elements(doc, 't')
    .map((node) => node.textContent?.trim() ?? '')
    .filter(Boolean);
  const [title = '', ...lines] = text;
  return { title, lines };
}

interface SlideSource {
  title: string;
  lines: string[];
  images: string[];
  charts: ChartSpec[];
  diagrams: SmartArtSpec[];
}

function relationshipTargets(xml: string, basePart: string): Map<string, string> {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const map = new Map<string, string>();
  for (const rel of elements(doc, 'Relationship')) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    const type = rel.getAttribute('Type') ?? '';
    if (id && target && /\/image$/.test(type)) map.set(id, resolvePartPath(basePart, target));
  }
  return map;
}

function slideOrder(xml: string, rels: string): string[] {
  const presentation = new DOMParser().parseFromString(xml, 'application/xml');
  const relDoc = new DOMParser().parseFromString(rels, 'application/xml');
  const targets = new Map<string, string>();
  for (const rel of elements(relDoc, 'Relationship')) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    if (id && target) targets.set(id, resolvePartPath('ppt/presentation.xml', target));
  }
  return elements(presentation, 'sldId')
    .map((node) => node.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? node.getAttribute('r:id') ?? '')
    .map((id) => targets.get(id) ?? '')
    .filter(Boolean);
}

function mimeFor(path: string): string | null {
  const ext = path.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  return null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
      if (lines.length >= max) return lines;
    } else {
      line = next;
    }
  }
  if (line && lines.length < max) lines.push(line);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function renderSlide(source: SlideSource, number: number, total: number): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = SLIDE_W;
  canvas.height = SLIDE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('this browser cannot draw a slide');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
  ctx.fillStyle = '#12263a';
  ctx.fillRect(0, 0, SLIDE_W, 10);

  let y = 42;
  ctx.font = '700 34px "VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif';
  const title = wrap(ctx, source.title || `Slide ${number}`, 880, 2);
  for (const line of title) {
    ctx.fillText(line, 40, y + 34);
    y += 42;
  }
  y += 8;

  const pictures = (await Promise.all(source.images.slice(0, 4).map(loadImage))).filter((image): image is HTMLImageElement => Boolean(image));
  const chart = source.charts[0] ?? null;
  const diagram = source.diagrams[0] ?? null;
  const bodyBottom = pictures.length || chart || diagram ? 330 : 500;
  ctx.font = '400 22px "VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif';
  ctx.fillStyle = '#26384d';
  const body = source.lines.flatMap((line) => wrap(ctx, line, 880, 18));
  for (const line of body) {
    if (y + 26 > bodyBottom) break;
    ctx.fillText(line, 40, y + 22);
    y += 30;
  }

  if (diagram) {
    const top = Math.min(Math.max(y + 8, 180), 300);
    drawSmartArt(ctx, diagram, { x: 40, y: top, w: 880, h: SLIDE_H - top - 34 });
  } else if (chart) {
    // a chart is the point of the slide: it takes the lower half, under the bullet text
    const top = Math.min(Math.max(y + 8, 180), 300);
    drawChart(ctx, chart, { x: 40, y: top, w: 880, h: SLIDE_H - top - 34 });
  } else if (pictures.length) {
    const top = Math.min(Math.max(y + 8, 180), 300);
    const areaH = SLIDE_H - top - 36;
    const cellW = 880 / pictures.length;
    for (let i = 0; i < pictures.length; i += 1) {
      const image = pictures[i];
      const scale = Math.min((cellW - 12) / image.width, areaH / image.height);
      const w = Math.max(1, image.width * scale);
      const h = Math.max(1, image.height * scale);
      ctx.drawImage(image, 40 + i * cellW + (cellW - w) / 2, top + (areaH - h) / 2, w, h);
    }
  }

  ctx.fillStyle = '#7a8796';
  ctx.font = '400 14px Inter, system-ui, sans-serif';
  ctx.fillText(`${number} / ${total}`, SLIDE_W - 72, SLIDE_H - 18);
  for (const quality of [0.85, 0.7, 0.55]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 3_500_000) return data;
  }
  throw new Error('a slide is too large for the board');
}

export function pptxPageLimit(count: number, maxPages = MAX_PPTX_PAGES): number {
  if (!Number.isFinite(count) || count < 1) return 1;
  return Math.max(1, Math.min(Math.trunc(maxPages), Math.trunc(count)));
}

/** Render a PPTX file to one JPEG data URL per slide. */
export async function pptxPageImages(
  file: File,
  maxPages = MAX_PPTX_PAGES,
  sink?: string[],
): Promise<string[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = zipEntries(bytes);
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const read = async (name: string): Promise<string | null> => {
    const entry = byName.get(name);
    if (!entry) return null;
    return new TextDecoder().decode(await readEntry(bytes, entry));
  };

  const presentation = await read('ppt/presentation.xml');
  const presentationRels = await read('ppt/_rels/presentation.xml.rels');
  let slides = presentation && presentationRels ? slideOrder(presentation, presentationRels) : [];
  if (!slides.length) {
    slides = entries
      .map((entry) => entry.name)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => Number(a.match(/(\d+)\.xml$/)?.[1] ?? 0) - Number(b.match(/(\d+)\.xml$/)?.[1] ?? 0));
  }
  slides = slides.slice(0, pptxPageLimit(slides.length, maxPages));
  const sources: SlideSource[] = [];
  for (const slide of slides) {
    const xml = await read(slide);
    if (!xml) continue;
    const outline = slideOutline(xml);
    const rels = await read(`ppt/slides/_rels/${slide.split('/').pop()}.rels`);
    const targets = rels ? relationshipTargets(rels, slide) : new Map<string, string>();
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const images: string[] = [];
    for (const blip of elements(doc, 'blip')) {
      const target = targets.get(relId(blip));
      const mime = target ? mimeFor(target) : null;
      const entry = target ? byName.get(target) : undefined;
      if (!target || !mime || !entry) continue;
      images.push(`data:${mime};base64,${bytesToBase64(await readEntry(bytes, entry))}`);
    }
    const charts: ChartSpec[] = [];
    for (const reference of elements(doc, 'chart')) {
      const target = targets.get(relId(reference));
      if (!target) continue;
      const chartXml = await read(target);
      const parsed = chartXml ? parseChart(chartXml) : null;
      if (parsed) charts.push(parsed);
    }
    const diagrams: SmartArtSpec[] = [];
    for (const reference of elements(doc, 'relIds')) {
      const target = targets.get(relId(reference));
      if (!target) continue;
      const diagramXml = await read(target);
      const parsed = diagramXml ? parseSmartArt(diagramXml) : null;
      if (parsed) diagrams.push(parsed);
    }
    sources.push({ ...outline, images, charts, diagrams });
  }
  if (!sources.length) throw new Error('the PPTX has no readable slide');
  if (sink) for (const source of sources) sink.push([source.title, ...source.lines].join(' '));
  const pages: string[] = [];
  for (let i = 0; i < sources.length; i += 1) {
    pages.push(await renderSlide(sources[i], i + 1, sources.length));
  }
  return pages;
}
