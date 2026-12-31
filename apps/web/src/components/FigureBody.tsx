import type { FigureSpec } from '../engine/types';

/**
 * Draws a figure the engine already solved. Every number on it comes from `figure.sideLabels`, so the
 * picture and the measurements can never disagree; this component does no geometry of its own beyond
 * placing labels outside the shape.
 */
export function FigureBody({ figure, x, y, ink }: { figure: FigureSpec; x: number; y: number; ink: string }) {
  const pts = figure.points.map((p) => ({ x: p.x + x, y: p.y + y }));

  if (figure.curves?.length) {
    return (
      <g style={{ pointerEvents: 'none' }}>
        {figure.guides?.map((g, i) => (
          <line
            key={`guide-${i}`}
            x1={g.x1 + x}
            y1={g.y1 + y}
            x2={g.x2 + x}
            y2={g.y2 + y}
            stroke={ink}
            strokeWidth={1.4}
            strokeDasharray={g.dash ?? '6 6'}
            opacity={0.5}
          />
        ))}
        {figure.curves.map((curve, i) => (
          <path
            key={`curve-${i}`}
            d={curve.map((p, n) => `${n === 0 ? 'M' : 'L'} ${p.x + x} ${p.y + y}`).join(' ')}
            fill="none"
            stroke={ink}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {figure.caption && (
          <text x={x + 12} y={y + 28} fill={ink} fontSize={24} fontStyle="italic">
            {figure.caption}
          </text>
        )}
      </g>
    );
  }

  if (figure.kind === 'circle') {
    const centre = pts[0];
    const r = figure.radius ?? 120;
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={centre.x} cy={centre.y} r={r} fill="none" stroke={ink} strokeWidth={3} />
        <line x1={centre.x} y1={centre.y} x2={centre.x + r} y2={centre.y} stroke={ink} strokeWidth={1.5} strokeDasharray="7 5" />
        <circle cx={centre.x} cy={centre.y} r={4} fill={ink} />
        <text x={centre.x + r / 2} y={centre.y - 12} textAnchor="middle" fill={ink} fontSize={26}>
          {figure.sideLabels[0]}
        </text>
      </g>
    );
  }

  const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
  const cy = pts.reduce((sum, p) => sum + p.y, 0) / pts.length;
  const outward = (p: { x: number; y: number }, by: number) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / len) * by, y: p.y + (dy / len) * by };
  };
  const vertexNames = figure.kind === 'triangle' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];

  return (
    <g style={{ pointerEvents: 'none' }}>
      <polygon points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={ink} strokeWidth={3} strokeLinejoin="round" />
      {pts.map((p, i) => {
        const q = pts[(i + 1) % pts.length];
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const at = outward(mid, 42);
        return (
          <text key={`side-${i}`} x={at.x} y={at.y} textAnchor="middle" dominantBaseline="middle" fill={ink} fontSize={26}>
            {figure.sideLabels[i]}
          </text>
        );
      })}
      {pts.map((p, i) => {
        const at = outward(p, 40);
        return (
          <text key={`vertex-${i}`} x={at.x} y={at.y} textAnchor="middle" dominantBaseline="middle" fill={ink} fontSize={24} fontStyle="italic">
            {vertexNames[i]}
          </text>
        );
      })}
      {typeof figure.rightAngleAt === 'number' && pts[figure.rightAngleAt] && (() => {
        const v = pts[figure.rightAngleAt];
        const a = pts[(figure.rightAngleAt - 1 + pts.length) % pts.length];
        const b = pts[(figure.rightAngleAt + 1) % pts.length];
        const unit = (from: { x: number; y: number }) => {
          const dx = from.x - v.x;
          const dy = from.y - v.y;
          const len = Math.hypot(dx, dy) || 1;
          return { x: dx / len, y: dy / len };
        };
        const u = unit(a);
        const w = unit(b);
        const s = 26;
        const p1 = { x: v.x + u.x * s, y: v.y + u.y * s };
        const p2 = { x: v.x + (u.x + w.x) * s, y: v.y + (u.y + w.y) * s };
        const p3 = { x: v.x + w.x * s, y: v.y + w.y * s };
        return (
          <polyline
            points={`${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`}
            fill="none"
            stroke={ink}
            strokeWidth={2.5}
          />
        );
      })()}
    </g>
  );
}
