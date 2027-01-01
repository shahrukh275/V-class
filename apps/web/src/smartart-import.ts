/**
 * SmartArt is a diagram language, not a picture: a data part holds the points, a layout part holds the shapes.
 * Reproducing the layout properly needs a layout engine, so this reads the **text of every point in document
 * order** and draws it as a numbered list of boxes. A teacher gets the content and the order — which is what the
 * lesson is about — and the drawing is honestly simpler than PowerPoint's.
 */
export interface SmartArtSpec {
  nodes: string[];
}

function nodes(node: Document | Element, localName: string): Element[] {
  return Array.from(node.getElementsByTagNameNS('*', localName));
}

export function parseSmartArt(xml: string): SmartArtSpec | null {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  const points = nodes(doc, 'pt');
  const source = points.length ? points : nodes(doc, 'dgNode');
  const seen: string[] = [];
  // `dgm:t` wraps the paragraph and `a:t` holds the run, so both answer to a wildcard `t` lookup and the text
  // would be read twice. Take the DrawingML runs when they exist, otherwise the point's own text.
  const drawing = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  for (const point of source) {
    const runs = Array.from(point.getElementsByTagNameNS(drawing, 't'));
    const texts = runs.length ? runs : nodes(point, 't');
    const text = (runs.length ? runs.map((node) => node.textContent ?? '').join(' ') : point.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);
    if (text) seen.push(text);
  }
  return seen.length ? { nodes: seen } : null;
}

/** Draw the points as a numbered stack, one line each, inside the given box. */
export function drawSmartArt(
  ctx: CanvasRenderingContext2D,
  spec: SmartArtSpec,
  box: { x: number; y: number; w: number; h: number },
): void {
  const rows = spec.nodes.slice(0, 8);
  if (rows.length === 0) return;
  const gap = 8;
  const rowH = Math.max(26, Math.min(56, (box.h - gap * (rows.length - 1)) / rows.length));
  ctx.save();
  ctx.font = '400 18px "VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  rows.forEach((text, index) => {
    const y = box.y + index * (rowH + gap);
    ctx.fillStyle = index % 2 === 0 ? 'rgba(29, 125, 250, 0.12)' : 'rgba(16, 185, 129, 0.12)';
    ctx.strokeStyle = 'rgba(18, 38, 58, 0.25)';
    ctx.lineWidth = 1;
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(box.x, y, box.w, rowH, 8);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(box.x, y, box.w, rowH);
    }
    ctx.fillStyle = '#12263a';
    const label = `${index + 1}. ${text}`;
    const width = box.w - 24;
    let shown = label;
    while (shown.length > 4 && ctx.measureText(shown).width > width) shown = `${shown.slice(0, -2)}…`;
    ctx.fillText(shown, box.x + 12, y + rowH / 2);
  });
  ctx.restore();
}
