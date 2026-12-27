import katex from 'katex';
import 'katex/dist/katex.min.css';
import type { BoardObject } from '../engine/types';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/types';

interface Props {
  objects: BoardObject[];
  /** vertical slide of the writing surface, so a full board scrolls instead of overwriting */
  scroll?: number;
  selected: string[];
  interactive: boolean;
  /** board theme: whiteboard or blackboard */
  theme?: 'white' | 'black';
  onSelect?: (id: string | null) => void;
}

function renderLatex(latex: string, fontSize: number): string {
  return katex.renderToString(latex, {
    throwOnError: false,
    displayMode: false,
    output: 'html',
    strict: false,
    trust: false,
    errorColor: '#b00020',
  }).replace('<span class="katex"', `<span style="font-size:${fontSize}px" class="katex"`);
}

/** Board content only. The avatar is a separate layer (see AvatarLayer) so it can never touch content. */
export function BoardLayer({ objects, scroll = 0, selected, interactive, theme = 'white', onSelect }: Props) {
  const ink = theme === 'white' ? '#12263a' : '#f3f6f9';
  const grid = theme === 'white' ? 'rgba(18,38,58,0.07)' : 'rgba(243,246,249,0.10)';
  const surface = theme === 'white' ? '#fbfaf6' : '#12313a';

  return (
    <svg
      className="board-svg"
      viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
      role="img"
      aria-label="Whiteboard"
      onPointerDown={(e) => {
        if (interactive && e.target === e.currentTarget) onSelect?.(null);
      }}
    >
      <defs>
        <pattern id="board-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke={grid} strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} fill={surface} />
      <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} fill="url(#board-grid)" />

      <g transform={scroll ? `translate(0 ${-scroll})` : undefined}>
      {objects.map((obj) => {
        const { x, y, w, h, rotation, scale } = obj.geometry;
        const transform = `rotate(${rotation} ${x + w / 2} ${y + h / 2}) scale(${scale})`;
        const isSelected = interactive && selected.includes(obj.id);

        return (
          <g
            key={obj.id}
            transform={rotation || scale !== 1 ? transform : undefined}
            onPointerDown={interactive ? (e) => { e.stopPropagation(); onSelect?.(obj.id); } : undefined}
            style={interactive ? { cursor: 'pointer' } : undefined}
            className="board-object"
          >
            {obj.type === 'shape' && obj.shape && (
              <ShapeBody shape={obj.shape} x={x} y={y} w={w} h={h} ink={obj.style.ink || ink} width={obj.style.width} />
            )}

            {obj.type === 'text' && (
              <g>
                {obj.style.highlight && <rect x={x - 6} y={y - 4} width={w} height={h} fill={obj.style.highlight} opacity={0.35} rx={4} />}
                <text
                  x={x}
                  y={y + obj.style.fontSize}
                  fill={obj.style.ink || ink}
                  fontSize={obj.style.fontSize}
                  fontFamily={'"VClass Bengali", "Noto Sans Bengali", "Hind Siliguri", Inter, system-ui, sans-serif'}
                  textDecoration={obj.style.underline ? 'underline' : undefined}
                  className="board-text"
                >
                  {obj.text.split('\n').map((line, i) => (
                    <tspan key={i} x={x} dy={i === 0 ? 0 : obj.style.fontSize * 1.45}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            )}

            {obj.type === 'equation' && obj.latex && (
              <foreignObject x={x} y={y} width={Math.max(w, 240)} height={Math.max(h, 60)} style={{ overflow: 'visible' }}>
                <div
                  // KaTeX output for engine-produced LaTeX; trust:false keeps it inert.
                  dangerouslySetInnerHTML={{ __html: renderLatex(obj.latex, obj.style.fontSize) }}
                  style={{ color: obj.style.ink || ink, width: 'max-content' }}
                />
              </foreignObject>
            )}

            {isSelected && (
              <g className="selection">
                <rect
                  x={x - 8}
                  y={y - 8}
                  width={Math.max(w, 60) + 16}
                  height={Math.max(h, 40) + 16}
                  fill="none"
                  stroke="#1d7dfa"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  rx={6}
                />
                {[
                  [x - 8, y - 8],
                  [x + Math.max(w, 60) + 8, y - 8],
                  [x - 8, y + Math.max(h, 40) + 8],
                  [x + Math.max(w, 60) + 8, y + Math.max(h, 40) + 8],
                ].map(([hx, hy], i) => (
                  <rect key={i} x={hx - 5} y={hy - 5} width={10} height={10} fill="#fff" stroke="#1d7dfa" strokeWidth={2} />
                ))}
              </g>
            )}
          </g>
        );
      })}
      </g>
    </svg>
  );
}

function ShapeBody({ shape, x, y, w, h, ink, width }: { shape: string; x: number; y: number; w: number; h: number; ink: string; width: number }) {
  const stroke = { stroke: ink, strokeWidth: width, fill: 'none', strokeLinecap: 'round' as const };
  switch (shape) {
    case 'line':
      return <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} {...stroke} />;
    case 'arrow':
      return (
        <g {...stroke}>
          <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} />
          <polyline points={`${x + w - 14},${y + h / 2 - 8} ${x + w},${y + h / 2} ${x + w - 14},${y + h / 2 + 8}`} />
        </g>
      );
    case 'rect':
      return <rect x={x} y={y} width={w} height={h} rx={4} {...stroke} />;
    case 'circle':
      return <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...stroke} />;
    case 'triangle':
      return <polygon points={`${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}`} {...stroke} />;
    default:
      return null;
  }
}
