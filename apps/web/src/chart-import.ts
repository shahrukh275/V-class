/**
 * A PowerPoint chart is a number table wrapped in XML. Rather than give up on the slide, the numbers are
 * read out of `c:chart` and drawn as bars, a line or a pie — the shape a teacher actually points at. Only
 * the cached values are read (`c:val/c:numCache`), which every authoring tool writes; a chart with no cache
 * is honestly reported as missing.
 */
export interface ChartSeries { name: string; values: number[] }
export interface ChartSpec {
  kind: 'bar' | 'line' | 'pie';
  title: string;
  categories: string[];
  series: ChartSeries[];
}

function nodes(node: Document | Element, localName: string): Element[] {
  return Array.from(node.getElementsByTagNameNS('*', localName));
}

function textOf(node: Element | undefined): string {
  if (!node) return '';
  const values = nodes(node, 'v');
  return values.length ? values[0].textContent?.trim() ?? '' : node.textContent?.trim() ?? '';
}

function valuesOf(container: Element | undefined): string[] {
  if (!container) return [];
  const points = nodes(container, 'pt');
  if (points.length) return points.map((point) => point.getElementsByTagNameNS('*', 'v')[0]?.textContent?.trim() ?? '');
  return nodes(container, 'v').map((value) => value.textContent?.trim() ?? '');
}

export function parseChart(xml: string): ChartSpec | null {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  const bar = nodes(doc, 'barChart').length + nodes(doc, 'bar3DChart').length;
  const line = nodes(doc, 'lineChart').length;
  const pie = nodes(doc, 'pieChart').length + nodes(doc, 'doughnutChart').length;
  const kind: ChartSpec['kind'] = pie ? 'pie' : line ? 'line' : bar ? 'bar' : pie === 0 && line === 0 && bar === 0 ? 'bar' : 'bar';
  if (!pie && !line && !bar) return null;

  const series: ChartSeries[] = [];
  let categories: string[] = [];
  for (const ser of nodes(doc, 'ser')) {
    const name = textOf(nodes(ser, 'tx')[0]) || `Series ${series.length + 1}`;
    const cats = valuesOf(nodes(ser, 'cat')[0]);
    if (cats.length && !categories.length) categories = cats;
    const values = valuesOf(nodes(ser, 'val')[0])
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value));
    if (values.length) series.push({ name, values });
  }
  if (!series.length) return null;
  const title = textOf(nodes(doc, 'title')[0]);
  return { kind, title, categories, series };
}

/** Draw a parsed chart into a canvas box. No axis is invented: the largest value sets the scale. */
export function drawChart(ctx: CanvasRenderingContext2D, chart: ChartSpec, box: { x: number; y: number; w: number; h: number }): void {
  const colours = ['#1d7dfa', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#0ea5e9'];
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();

  let top = box.y;
  if (chart.title) {
    ctx.fillStyle = '#12263a';
    ctx.font = '700 20px "VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif';
    ctx.fillText(chart.title, box.x, top + 20, box.w);
    top += 30;
  }
  const area = { x: box.x, y: top + 8, w: box.w, h: Math.max(20, box.y + box.h - top - 28) };
  const peak = Math.max(1, ...chart.series.flatMap((serie) => serie.values.map((value) => Math.abs(value))));

  if (chart.kind === 'pie') {
    const values = chart.series[0].values;
    const total = values.reduce((sum, value) => sum + Math.abs(value), 0) || 1;
    const radius = Math.min(area.w, area.h) / 2 - 6;
    const cx = area.x + area.w / 2;
    const cy = area.y + area.h / 2;
    let angle = -Math.PI / 2;
    values.forEach((value, index) => {
      const slice = (Math.abs(value) / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, angle, angle + slice);
      ctx.closePath();
      ctx.fillStyle = colours[index % colours.length];
      ctx.fill();
      angle += slice;
    });
    return;
  }

  if (chart.kind === 'line') {
    const count = Math.max(1, chart.series[0].values.length);
    const stepX = count === 1 ? 0 : area.w / (count - 1);
    chart.series.forEach((serie, index) => {
      ctx.beginPath();
      serie.values.forEach((value, i) => {
        const px = area.x + i * stepX;
        const py = area.y + area.h - (Math.abs(value) / peak) * area.h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = colours[index % colours.length];
      ctx.lineWidth = 3;
      ctx.stroke();
    });
    ctx.restore();
    return;
  }

  const groups = Math.max(1, chart.series[0].values.length);
  const perGroup = chart.series.length;
  const slot = area.w / groups;
  const barW = Math.max(4, (slot * 0.7) / perGroup);
  chart.series.forEach((serie, s) => {
    serie.values.forEach((value, i) => {
      const height = (Math.abs(value) / peak) * area.h;
      const x = area.x + i * slot + slot * 0.15 + s * barW;
      ctx.fillStyle = colours[s % colours.length];
      ctx.fillRect(x, area.y + area.h - height, barW - 2, height);
    });
  });
  ctx.restore();
}
