/**
 * LaTeX → plain SVG, for the PNG export only.
 *
 * The board itself renders equations through KaTeX inside a `foreignObject`, which is the right
 * choice on screen: real fonts, real spacing. Chromium refuses to rasterise a canvas that was drawn
 * from an SVG containing a `foreignObject` (the canvas is tainted), so the export path rebuilds the
 * same equation from primitives: text, a rule for a fraction bar, and a raised exponent. Nothing is
 * guessed from the KaTeX DOM, so a saved PNG says exactly what the board says.
 */

export interface SvgTextPart {
  kind: 'text';
  x: number;
  y: number;
  size: number;
  text: string;
  italic: boolean;
}

export interface SvgRulePart {
  kind: 'rule';
  x: number;
  y: number;
  w: number;
}

export type SvgPart = SvgTextPart | SvgRulePart;

export interface Layout {
  width: number;
  ascent: number;
  descent: number;
  parts: SvgPart[];
}

const SYMBOLS: Record<string, string> = {
  '\\cdot': '·',
  '\\times': '×',
  '\\div': '÷',
  '\\pm': '±',
  '\\le': '≤',
  '\\ge': '≥',
  '\\ne': '≠',
  '\\approx': '≈',
  '\\infty': '∞',
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\delta': 'δ',
  '\\theta': 'θ',
  '\\lambda': 'λ',
  '\\mu': 'μ',
  '\\pi': 'π',
  '\\sigma': 'σ',
  '\\omega': 'ω',
  '\\Delta': 'Δ',
  '\\Omega': 'Ω',
  '\\degree': '°',
  '\\%': '%',
  '\\left': '',
  '\\right': '',
  '\\,': ' ',
  '\\;': ' ',
  '\\ ': ' ',
};

/** Rough advance widths, in em, for the characters a lesson actually uses. */
function advance(ch: string): number {
  if (ch === ' ') return 0.32;
  if ('+-=<>≈≤≥≠±·×÷'.includes(ch)) return 0.72;
  if (',;:'.includes(ch)) return 0.3;
  if ('.'.includes(ch)) return 0.3;
  if ('()[]{}|'.includes(ch)) return 0.4;
  if (/[A-Z]/.test(ch)) return 0.68;
  if (/[a-z]/.test(ch)) return 0.52;
  if (/[0-9]/.test(ch)) return 0.52;
  return 0.6;
}

function textAtom(text: string, size: number, italic: boolean): Layout {
  const width = [...text].reduce((sum, ch) => sum + advance(ch) * size, 0);
  return {
    width,
    ascent: size * 0.72,
    descent: size * 0.22,
    parts: [{ kind: 'text', x: 0, y: 0, size, text, italic }],
  };
}

function shift(layout: Layout, dx: number, dy: number): Layout {
  return {
    ...layout,
    parts: layout.parts.map((part) =>
      part.kind === 'text' ? { ...part, x: part.x + dx, y: part.y + dy } : { ...part, x: part.x + dx, y: part.y + dy },
    ),
  };
}

/** Reads one braced group `{...}` (or a single character) and returns it with the rest of the string. */
function readGroup(src: string): { body: string; rest: string } {
  if (src.startsWith('{')) {
    let depth = 0;
    for (let i = 0; i < src.length; i += 1) {
      if (src[i] === '{') depth += 1;
      else if (src[i] === '}') {
        depth -= 1;
        if (depth === 0) return { body: src.slice(1, i), rest: src.slice(i + 1) };
      }
    }
    return { body: src.slice(1), rest: '' };
  }
  return { body: src.slice(0, 1), rest: src.slice(1) };
}

function frac(numerator: string, denominator: string, size: number): Layout {
  const inner = size * 0.8;
  const top = layout(numerator, inner);
  const bottom = layout(denominator, inner);
  const width = Math.max(top.width, bottom.width) + size * 0.25;
  const gap = size * 0.14;
  const barY = 0;
  const topBaseline = barY - gap - top.descent;
  const bottomBaseline = barY + gap + bottom.ascent;
  const topShifted = shift(top, (width - top.width) / 2, topBaseline);
  const bottomShifted = shift(bottom, (width - bottom.width) / 2, bottomBaseline);
  return {
    width,
    ascent: -topBaseline + top.ascent,
    descent: bottomBaseline + bottom.descent,
    parts: [...topShifted.parts, { kind: 'rule', x: 0, y: barY, w: width }, ...bottomShifted.parts],
  };
}

/** Lays out one run of LaTeX on a baseline at y = 0. */
export function layout(src: string, size = 30): Layout {
  let width = 0;
  let ascent = size * 0.72;
  let descent = size * 0.22;
  const parts: SvgPart[] = [];
  let rest = src;

  const push = (atom: Layout, raise = 0) => {
    const placed = shift(atom, width, -raise);
    parts.push(...placed.parts);
    ascent = Math.max(ascent, placed.ascent - raise);
    descent = Math.max(descent, placed.descent + raise);
    width += atom.width;
  };

  while (rest.length > 0) {
    if (rest.startsWith('\\frac') || rest.startsWith('\\dfrac') || rest.startsWith('\\tfrac')) {
      const command = rest.startsWith('\\dfrac') ? '\\dfrac' : rest.startsWith('\\tfrac') ? '\\tfrac' : '\\frac';
      let tail = rest.slice(command.length);
      const a = readGroup(tail);
      const b = readGroup(a.rest);
      push(frac(a.body, b.body, size));
      rest = b.rest;
      continue;
    }
    if (rest.startsWith('^') || rest.startsWith('_')) {
      const isSup = rest[0] === '^';
      const group = readGroup(rest.slice(1));
      const small = layout(group.body, size * 0.62);
      push(small, isSup ? size * 0.45 : -size * 0.2);
      rest = group.rest;
      continue;
    }
    if (rest.startsWith('\\')) {
      const match = rest.match(/^\\[a-zA-Z]+|^\\./);
      const command = match ? match[0] : '\\';
      if (command in SYMBOLS) {
        const symbol = SYMBOLS[command];
        if (symbol) push(textAtom(symbol, size, false));
        rest = rest.slice(command.length);
        continue;
      }
      // an unknown command is dropped rather than printed as backslash soup
      rest = rest.slice(command.length);
      continue;
    }
    if (rest.startsWith('{') || rest.startsWith('}')) {
      rest = rest.slice(1);
      continue;
    }
    const ch = rest[0];
    push(textAtom(ch, size, /[a-zA-Z]/.test(ch)));
    rest = rest.slice(1);
  }

  return { width, ascent, descent, parts };
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * The same equation as SVG markup, positioned with its left edge at `x` and its baseline at `y`.
 * `font` is the family the page already uses for mathematics.
 */
export function latexToSvg(latex: string, x: number, y: number, size: number, ink: string, font = "'KaTeX_Main', 'Times New Roman', serif"): string {
  const out = layout(latex, size);
  const body = out.parts
    .map((part) =>
      part.kind === 'rule'
        ? `<line x1="${(x + part.x).toFixed(2)}" y1="${(y + part.y).toFixed(2)}" x2="${(x + part.x + part.w).toFixed(2)}" y2="${(y + part.y).toFixed(2)}" stroke="${ink}" stroke-width="${Math.max(1, size * 0.05).toFixed(2)}" />`
        : `<text x="${(x + part.x).toFixed(2)}" y="${(y + part.y).toFixed(2)}" font-family="${escapeXml(font)}" font-size="${part.size.toFixed(2)}"${part.italic ? ' font-style="italic"' : ''} fill="${ink}">${escapeXml(part.text)}</text>`,
    )
    .join('');
  return `<g class="board-equation-export">${body}</g>`;
}
