import { useRef } from 'react';
import type { AvatarState } from '../engine/types';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/types';

interface Props {
  avatar: AvatarState;
  scale: number;
  /** teacher view: draggable + selection affordances. student view: none of that, ever. */
  interactive: boolean;
  selected?: boolean;
  onDragStart?: () => void;
  onDrag?: (x: number, y: number) => void;
  onDragEnd?: () => void;
  onSelect?: () => void;
}

const AVATAR_W = 150;
const AVATAR_H = 300;

export function AvatarLayer({ avatar, scale, interactive, selected, onDragStart, onDrag, onDragEnd, onSelect }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const toBoard = (clientX: number, clientY: number) => {
    const rect = stage.current?.parentElement?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * BOARD_HEIGHT,
    };
  };

  const poseClass = `pose-${avatar.pose}${avatar.facing === 'board' ? ' facing-board' : ' facing-students'}`;

  return (
    <div className="avatar-layer" ref={stage} style={{ pointerEvents: 'none' }}>
      <div
        className={`avatar ${poseClass}${selected ? ' selected' : ''}`}
        style={{
          left: `${(avatar.x / BOARD_WIDTH) * 100}%`,
          top: `${(avatar.y / BOARD_HEIGHT) * 100}%`,
          width: `${(AVATAR_W / BOARD_WIDTH) * 100 * scale}%`,
          height: `${(AVATAR_H / BOARD_HEIGHT) * 100 * scale}%`,
          transform: `translate(-50%, -100%) rotate(${avatar.rotation}deg)`,
          pointerEvents: interactive ? 'auto' : 'none',
          cursor: interactive ? (dragging.current ? 'grabbing' : 'grab') : 'none',
        }}
        onPointerDown={
          interactive
            ? (e) => {
                e.stopPropagation();
                dragging.current = true;
                onSelect?.();
                onDragStart?.();
                (e.target as Element).setPointerCapture?.(e.pointerId);
              }
            : undefined
        }
        onPointerMove={
          interactive
            ? (e) => {
                if (!dragging.current) return;
                const p = toBoard(e.clientX, e.clientY);
                if (p) onDrag?.(p.x, p.y);
              }
            : undefined
        }
        onPointerUp={
          interactive
            ? () => {
                dragging.current = false;
                onDragEnd?.();
              }
            : undefined
        }
        onPointerCancel={interactive ? () => (dragging.current = false) : undefined}
      >
        <svg viewBox="0 0 150 300" aria-label="Virtual teacher" role="img">
          <ellipse cx="75" cy="290" rx="46" ry="9" fill="rgba(0,0,0,0.18)" />
          {/* legs */}
          <g className="leg leg-left">
            <rect x="56" y="196" width="16" height="84" rx="7" fill="#243b53" />
            <rect x="52" y="272" width="26" height="12" rx="5" fill="#12212f" />
          </g>
          <g className="leg leg-right">
            <rect x="78" y="196" width="16" height="84" rx="7" fill="#243b53" />
            <rect x="74" y="272" width="26" height="12" rx="5" fill="#12212f" />
          </g>
          {/* body */}
          <path d="M50 106 Q75 92 100 106 L106 200 Q75 210 44 200 Z" fill="#2f6f8f" />
          <path d="M75 100 L84 130 L75 156 L66 130 Z" fill="#f4f7fa" />
          <rect x="70" y="150" width="10" height="46" rx="4" fill="#1f4f66" />
          {/* arms */}
          <g className="arm arm-left">
            <rect x="34" y="112" width="14" height="74" rx="7" fill="#2f6f8f" />
            <circle cx="41" cy="190" r="8" fill="#e8b48c" />
          </g>
          <g className="arm arm-right">
            <rect x="102" y="112" width="14" height="74" rx="7" fill="#2f6f8f" />
            <circle cx="109" cy="190" r="8" fill="#e8b48c" />
            <g className="marker">
              <rect x="105" y="186" width="26" height="6" rx="3" fill="#e5533d" />
            </g>
          </g>
          {/* head */}
          <g className="head">
            <circle cx="75" cy="72" r="34" fill="#e8b48c" />
            <path d="M41 66 Q75 22 109 66 Q100 44 75 42 Q50 44 41 66 Z" fill="#20262e" />
            <g className="face">
              <circle cx="63" cy="74" r="3.2" fill="#20262e" />
              <circle cx="87" cy="74" r="3.2" fill="#20262e" />
              <path d="M66 88 Q75 95 84 88" stroke="#20262e" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            </g>
            <path className="hair-back" d="M41 66 Q40 100 52 112 Q75 96 98 112 Q110 100 109 66 Q75 30 41 66 Z" fill="#20262e" />
          </g>
        </svg>

        {interactive && (
          <div className="avatar-badge">drag me</div>
        )}
      </div>
    </div>
  );
}
