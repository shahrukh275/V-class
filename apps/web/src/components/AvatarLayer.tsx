import { useRef, useSyncExternalStore } from 'react';
import { teacherFigure } from '../engine/figure';
import { lookById, type TeacherLook } from '../engine/look';
import { mouthLevel, subscribeMouth } from '../engine/lipsync';
import type { AvatarState } from '../engine/types';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/types';

interface Props {
  avatar: AvatarState;
  scale: number;
  /** teacher view: draggable + selection affordances. student view: none of that, ever. */
  interactive: boolean;
  selected?: boolean;
  /** appearance preset; the SVG figure and the 3D rig paint from the same colours (ADR-061) */
  look?: TeacherLook;
  onDragStart?: () => void;
  onDrag?: (x: number, y: number) => void;
  onDragEnd?: () => void;
  onSelect?: () => void;
}

/**
 * The teacher stands as tall as the board (ADR-036): the figure fills the board's height, and its width
 * and every joint come from human proportions, so a 720-unit board and a projector both get a person
 * rather than a doll.
 */
const AVATAR_H = BOARD_HEIGHT * 0.8;
const FIGURE = teacherFigure(AVATAR_H, AVATAR_H);

export function AvatarLayer({ avatar, scale, interactive, selected, look, onDragStart, onDrag, onDragEnd, onSelect }: Props) {
  const L = look ?? lookById('classic');
  const stage = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // the mouth follows the real teacher's voice; no voice, no movement (the avatar stays silent)
  const mouth = useSyncExternalStore(subscribeMouth, mouthLevel);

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
          width: `${(FIGURE.width / BOARD_WIDTH) * 100 * scale}%`,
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
        {(() => {
          const f = FIGURE;
          const cx = f.width / 2;
          const elbowY = (f.shoulderY + f.hipY) / 2;
          const handY = f.hipY + f.head * 0.12;
          const mouthY = f.headCy + f.headRadius * 0.64;
          const mouthScale = 1 + mouth * 2.2;
          return (
            <svg viewBox={`0 0 ${f.width} ${f.height}`} aria-label="Virtual teacher" role="img">
              <ellipse cx={cx} cy={f.footY - 2} rx={f.hipHalf * 1.5} ry={f.head * 0.12} fill="rgba(0,0,0,0.16)" />

              {/* legs: thigh to knee to ankle, so the stance reads as a person standing still */}
              <g className="leg leg-left">
                <path
                  d={`M ${cx - f.hipHalf * 0.5} ${f.hipY} L ${cx - f.legWidth * 0.9} ${f.kneeY} L ${cx - f.legWidth * 0.8} ${f.ankleY}`}
                  stroke={L.trousers}
                  strokeWidth={f.legWidth}
                  strokeLinecap="round"
                  fill="none"
                />
                <ellipse cx={cx - f.legWidth * 1.1} cy={f.footY - f.head * 0.08} rx={f.legWidth * 0.95} ry={f.head * 0.09} fill={L.shoes} />
              </g>
              <g className="leg leg-right">
                <path
                  d={`M ${cx + f.hipHalf * 0.5} ${f.hipY} L ${cx + f.legWidth * 0.9} ${f.kneeY} L ${cx + f.legWidth * 0.8} ${f.ankleY}`}
                  stroke={L.trousers}
                  strokeWidth={f.legWidth}
                  strokeLinecap="round"
                  fill="none"
                />
                <ellipse cx={cx + f.legWidth * 1.1} cy={f.footY - f.head * 0.08} rx={f.legWidth * 0.95} ry={f.head * 0.09} fill={L.shoes} />
              </g>

              {/* torso: shoulders wider than waist, the shape a jacket makes */}
              <path
                d={`M ${cx - f.shoulderHalf} ${f.shoulderY}
                    Q ${cx} ${f.shoulderY - f.head * 0.14} ${cx + f.shoulderHalf} ${f.shoulderY}
                    L ${cx + f.waistHalf} ${f.waistY}
                    L ${cx + f.hipHalf} ${f.hipY}
                    Q ${cx} ${f.hipY + f.head * 0.1} ${cx - f.hipHalf} ${f.hipY}
                    L ${cx - f.waistHalf} ${f.waistY} Z`}
                fill={L.coat}
              />
              {/* collar and a hint of a shirt, so the torso is not a flat block */}
              <path
                d={`M ${cx - f.neckHalf * 1.6} ${f.shoulderY} L ${cx} ${f.chestY} L ${cx + f.neckHalf * 1.6} ${f.shoulderY}`}
                fill={L.shirt}
              />
              <rect x={cx - f.head * 0.09} y={f.chestY} width={f.head * 0.18} height={f.hipY - f.chestY} rx={f.head * 0.08} fill={L.tie} />

              {/* neck, drawn after the torso so it sits in front of the collar */}
              <rect
                x={cx - f.neckHalf}
                y={f.neckY}
                width={f.neckHalf * 2}
                height={f.shoulderY - f.neckY + f.head * 0.06}
                fill={L.skinShade}
              />

              {/* arms: upper arm, forearm, hand with a thumb */}
              <g className="arm arm-left">
                <path
                  d={`M ${cx - f.shoulderHalf + f.armWidth * 0.4} ${f.shoulderY + f.head * 0.05}
                      L ${cx - f.shoulderHalf - f.armWidth * 0.35} ${elbowY}
                      L ${cx - f.shoulderHalf - f.armWidth * 0.1} ${handY}`}
                  stroke={L.coat}
                  strokeWidth={f.armWidth}
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx={cx - f.shoulderHalf - f.armWidth * 0.1} cy={handY} r={f.handRadius} fill={L.skin} />
                <circle cx={cx - f.shoulderHalf - f.armWidth * 0.1 - f.handRadius * 0.6} cy={handY - f.handRadius * 0.4} r={f.handRadius * 0.4} fill={L.skin} />
              </g>
              <g className="arm arm-right">
                <path
                  d={`M ${cx + f.shoulderHalf - f.armWidth * 0.4} ${f.shoulderY + f.head * 0.05}
                      L ${cx + f.shoulderHalf + f.armWidth * 0.35} ${elbowY}
                      L ${cx + f.shoulderHalf + f.armWidth * 0.1} ${handY}`}
                  stroke={L.coat}
                  strokeWidth={f.armWidth}
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx={cx + f.shoulderHalf + f.armWidth * 0.1} cy={handY} r={f.handRadius} fill={L.skin} />
                <g className="marker">
                  <rect
                    x={cx + f.shoulderHalf + f.armWidth * 0.1}
                    y={handY - f.head * 0.05}
                    width={f.head * 0.55}
                    height={f.head * 0.08}
                    rx={f.head * 0.04}
                    fill="#e5533d"
                  />
                </g>
              </g>

              {/* head: a face with brows, nose and a mouth, not three dots */}
              <g className="head">
                <ellipse cx={cx} cy={f.headCy} rx={f.headRadius} ry={f.headRadius * 1.12} fill={L.skin} />
                <ellipse cx={cx - f.headRadius} cy={f.headCy + f.headRadius * 0.1} rx={f.headRadius * 0.16} ry={f.headRadius * 0.26} fill={L.skin} />
                <ellipse cx={cx + f.headRadius} cy={f.headCy + f.headRadius * 0.1} rx={f.headRadius * 0.16} ry={f.headRadius * 0.26} fill={L.skin} />
                <g className="face">
                  {/* eyes blink on a slow CSS cycle so the figure reads as alive without a render loop */}
                  <g className="avatar-eyes">
                    <ellipse cx={cx - f.headRadius * 0.36} cy={f.headCy + f.headRadius * 0.02} rx={f.headRadius * 0.1} ry={f.headRadius * 0.12} fill="#20262e" />
                    <ellipse cx={cx + f.headRadius * 0.36} cy={f.headCy + f.headRadius * 0.02} rx={f.headRadius * 0.1} ry={f.headRadius * 0.12} fill="#20262e" />
                    <circle cx={cx - f.headRadius * 0.39} cy={f.headCy - f.headRadius * 0.02} r={f.headRadius * 0.032} fill="#ffffff" opacity={0.85} />
                    <circle cx={cx + f.headRadius * 0.33} cy={f.headCy - f.headRadius * 0.02} r={f.headRadius * 0.032} fill="#ffffff" opacity={0.85} />
                  </g>
                  <path
                    d={`M ${cx - f.headRadius * 0.56} ${f.headCy - f.headRadius * 0.26} Q ${cx - f.headRadius * 0.36} ${f.headCy - f.headRadius * 0.4} ${cx - f.headRadius * 0.18} ${f.headCy - f.headRadius * 0.26}`}
                    stroke={L.hair}
                    strokeWidth={f.headRadius * 0.09}
                    fill="none"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${cx + f.headRadius * 0.18} ${f.headCy - f.headRadius * 0.26} Q ${cx + f.headRadius * 0.36} ${f.headCy - f.headRadius * 0.4} ${cx + f.headRadius * 0.56} ${f.headCy - f.headRadius * 0.26}`}
                    stroke={L.hair}
                    strokeWidth={f.headRadius * 0.09}
                    fill="none"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${cx} ${f.headCy + f.headRadius * 0.06} L ${cx} ${f.headCy + f.headRadius * 0.3}`}
                    stroke={L.skinShade}
                    strokeWidth={f.headRadius * 0.07}
                    strokeLinecap="round"
                  />
                  <g transform={`translate(0 ${mouthY}) scale(1 ${mouthScale}) translate(0 ${-mouthY})`}>
                    <path
                      className="avatar-mouth"
                      d={`M ${cx - f.headRadius * 0.24} ${f.headCy + f.headRadius * 0.52}
                          Q ${cx} ${f.headCy + f.headRadius * 0.68} ${cx + f.headRadius * 0.24} ${f.headCy + f.headRadius * 0.52}
                          Q ${cx} ${f.headCy + f.headRadius * 0.76} ${cx - f.headRadius * 0.24} ${f.headCy + f.headRadius * 0.52} Z`}
                      fill="#7a3e34"
                      stroke="#8d4a3a"
                      strokeWidth={f.headRadius * 0.04}
                      strokeLinecap="round"
                    />
                  </g>
                </g>
                {L.glasses && (
                  <g className="glasses" fill="none" stroke="#2b3340" strokeWidth={f.headRadius * 0.05}>
                    <rect
                      x={cx - f.headRadius * 0.62}
                      y={f.headCy - f.headRadius * 0.16}
                      width={f.headRadius * 0.52}
                      height={f.headRadius * 0.36}
                      rx={f.headRadius * 0.1}
                    />
                    <rect
                      x={cx + f.headRadius * 0.1}
                      y={f.headCy - f.headRadius * 0.16}
                      width={f.headRadius * 0.52}
                      height={f.headRadius * 0.36}
                      rx={f.headRadius * 0.1}
                    />
                    <path d={`M ${cx - f.headRadius * 0.1} ${f.headCy} L ${cx + f.headRadius * 0.1} ${f.headCy}`} />
                  </g>
                )}
                {L.hairStyle === 'long' ? (
                  <path
                    className="hair-back"
                    d={`M ${cx - f.headRadius * 1.05} ${f.headCy - f.headRadius * 0.1}
                        Q ${cx - f.headRadius * 1.05} ${f.headCy + f.headRadius * 0.95} ${cx - f.headRadius * 0.6} ${f.headCy + f.headRadius * 1.15}
                        Q ${cx} ${f.headCy + f.headRadius * 0.6} ${cx + f.headRadius * 0.6} ${f.headCy + f.headRadius * 1.15}
                        Q ${cx + f.headRadius * 1.05} ${f.headCy + f.headRadius * 0.95} ${cx + f.headRadius * 1.05} ${f.headCy - f.headRadius * 0.1}
                        Q ${cx} ${f.headCy - f.headRadius * 1.45} ${cx - f.headRadius * 1.05} ${f.headCy - f.headRadius * 0.1} Z`}
                    fill={L.hair}
                  />
                ) : (
                  <path
                    className="hair-back"
                    d={`M ${cx - f.headRadius * 0.98} ${f.headCy - f.headRadius * 0.12}
                        Q ${cx} ${f.headCy - f.headRadius * 1.52} ${cx + f.headRadius * 0.98} ${f.headCy - f.headRadius * 0.12}
                        Q ${cx} ${f.headCy - f.headRadius * 0.42} ${cx - f.headRadius * 0.98} ${f.headCy - f.headRadius * 0.12} Z`}
                    fill={L.hair}
                  />
                )}
                {L.hairStyle === 'bun' && (
                  <circle cx={cx} cy={f.headCy - f.headRadius * 1.18} r={f.headRadius * 0.3} fill={L.hair} />
                )}
              </g>
            </svg>
          );
        })()}

        {interactive && (
          <div className="avatar-badge">drag me</div>
        )}
      </div>
    </div>
  );
}
