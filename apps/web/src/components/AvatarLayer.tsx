import { useId, useRef, useSyncExternalStore } from 'react';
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
  /** the teacher's own photograph (data URL). Empty draws the illustration instead (ADR-064). */
  photo?: string;
  onDragStart?: () => void;
  onDrag?: (x: number, y: number) => void;
  onDragEnd?: () => void;
  onSelect?: () => void;
}

const AVATAR_H = BOARD_HEIGHT * 0.8;
const FIGURE = teacherFigure(AVATAR_H, AVATAR_H);

/**
 * The standing teacher, drawn from the human proportions in `engine/figure.ts`: a hairline-shaped face
 * with sclera, iris, lids, brows and lips, a collared shirt with lapels and a tie, sleeves with cuffs and
 * a hand that holds the marker, and trousers with a crease. It is an illustration, not a likeness — the
 * look book supplies every colour (ADR-061), and the mouth follows the real teacher's voice.
 */
export function AvatarLayer({ avatar, scale, interactive, selected, look, photo, onDragStart, onDrag, onDragEnd, onSelect }: Props) {
  const L = look ?? lookById('classic');
  const stage = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const mouth = useSyncExternalStore(subscribeMouth, mouthLevel);
  const clipId = `face-clip-${useId().replace(/[:]/g, '')}`;

  const toBoard = (clientX: number, clientY: number) => {
    const rect = stage.current?.parentElement?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * BOARD_HEIGHT,
    };
  };

  const poseClass = `pose-${avatar.pose}${avatar.facing === 'board' ? ' facing-board' : ' facing-students'}`;
  const figure = teacherFigure(AVATAR_H, AVATAR_H);
  // the photograph stands where the drawing would: a portrait frame from the hairline down to the floor
  const photoW = figure.width * 0.72;
  const photoX = figure.width / 2 - photoW / 2;
  const photoY = figure.headCy - figure.headRadius * 1.75;
  const photoH = figure.footY - photoY;
  const f = FIGURE;
  const cx = f.width / 2;
  const head = f.head;
  const hr = f.headRadius;
  const hc = f.headCy;
  const elbowY = (f.shoulderY + f.hipY) / 2;
  const handY = f.hipY + head * 0.12;
  const mouthY = hc + hr * 0.62;
  const mouthScale = 1 + mouth * 2.4;
  const armX = f.shoulderHalf * 0.96;

  // the face starts at the hairline: a temple-to-temple arc, then the jaw
  const facePath = `M ${cx - hr * 0.9} ${hc - hr * 0.04}
      C ${cx - hr * 0.86} ${hc - hr * 0.56} ${cx - hr * 0.48} ${hc - hr * 0.8} ${cx - hr * 0.04} ${hc - hr * 0.78}
      C ${cx + hr * 0.46} ${hc - hr * 0.76} ${cx + hr * 0.84} ${hc - hr * 0.52} ${cx + hr * 0.9} ${hc - hr * 0.04}
      C ${cx + hr * 0.92} ${hc + hr * 0.66} ${cx + hr * 0.42} ${hc + hr * 1.06} ${cx} ${hc + hr * 1.06}
      C ${cx - hr * 0.42} ${hc + hr * 1.06} ${cx - hr * 0.92} ${hc + hr * 0.66} ${cx - hr * 0.9} ${hc - hr * 0.04} Z`;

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
        <svg viewBox={`0 0 ${f.width} ${f.height}`} aria-label="Virtual teacher" role="img">
          <defs>
            <clipPath id={clipId}>
              <path d={facePath} />
            </clipPath>
          </defs>

          <ellipse cx={cx} cy={f.footY - 2} rx={f.hipHalf * 1.6} ry={head * 0.1} fill="rgba(0,0,0,0.16)" />

          {photo ? (
            /* The teacher must read as a person standing at the board, not as a card propped on the
               floor: an oval bust whose lower edge fades into the board, a rim light on the near side
               and a soft floor shadow. No frame line, no white mat (ADR-067). */
            <g className={`teacher-photo${mouth > 0.06 ? ' speaking' : ''}`}>
              <defs>
                <clipPath id={`${clipId}-photo`}>
                  <ellipse cx={cx} cy={photoY + photoH * 0.42} rx={photoW * 0.54} ry={photoH * 0.5} />
                </clipPath>
                <linearGradient id={`${clipId}-fade`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0.72" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
                <mask id={`${clipId}-mask`}>
                  <rect
                    x={cx - photoW}
                    y={photoY - photoW}
                    width={photoW * 2}
                    height={photoH + photoW * 2}
                    fill={`url(#${clipId}-fade)`}
                  />
                </mask>
              </defs>
              <ellipse
                cx={cx}
                cy={f.footY - head * 0.12}
                rx={photoW * 0.62}
                ry={head * 0.16}
                fill="rgba(0, 0, 0, 0.22)"
              />
              <g mask={`url(#${clipId}-mask)`}>
                <image
                  href={photo}
                  x={photoX}
                  y={photoY}
                  width={photoW}
                  height={photoH}
                  clipPath={`url(#${clipId}-photo)`}
                  preserveAspectRatio="xMidYMin slice"
                />
              </g>
              <ellipse
                cx={cx}
                cy={photoY + photoH * 0.42}
                rx={photoW * 0.54}
                ry={photoH * 0.5}
                fill="none"
                stroke="rgba(255, 255, 255, 0.22)"
                strokeWidth={head * 0.02}
              />
            </g>
          ) : (
            <>

          {/* legs: a tapered trouser leg with a crease, and a shoe with a sole */}
          <g className="leg leg-left">
            <path
              d={`M ${cx - f.hipHalf * 0.62} ${f.hipY}
                  L ${cx - f.legWidth * 1.12} ${f.kneeY}
                  L ${cx - f.legWidth * 1.0} ${f.ankleY}
                  L ${cx - f.legWidth * 0.42} ${f.ankleY}
                  L ${cx - f.legWidth * 0.28} ${f.kneeY}
                  L ${cx - f.hipHalf * 0.08} ${f.hipY} Z`}
              fill={L.trousers}
            />
            <path
              d={`M ${cx - f.legWidth * 0.74} ${f.kneeY} L ${cx - f.legWidth * 0.68} ${f.ankleY}`}
              stroke={L.coatShade}
              strokeOpacity={0.3}
              strokeWidth={head * 0.02}
              fill="none"
            />
            <path
              d={`M ${cx - f.legWidth * 1.02} ${f.ankleY - head * 0.02}
                  q ${-head * 0.2} ${head * 0.05} ${-head * 0.18} ${head * 0.13}
                  q ${head * 0.05} ${head * 0.05} ${head * 0.2} ${head * 0.05}
                  l ${head * 0.4} 0
                  l 0 ${-head * 0.17} Z`}
              fill={L.shoes}
            />
          </g>
          <g className="leg leg-right">
            <path
              d={`M ${cx + f.hipHalf * 0.62} ${f.hipY}
                  L ${cx + f.legWidth * 1.12} ${f.kneeY}
                  L ${cx + f.legWidth * 1.0} ${f.ankleY}
                  L ${cx + f.legWidth * 0.42} ${f.ankleY}
                  L ${cx + f.legWidth * 0.28} ${f.kneeY}
                  L ${cx + f.hipHalf * 0.08} ${f.hipY} Z`}
              fill={L.trousers}
            />
            <path
              d={`M ${cx + f.legWidth * 0.74} ${f.kneeY} L ${cx + f.legWidth * 0.68} ${f.ankleY}`}
              stroke={L.coatShade}
              strokeOpacity={0.3}
              strokeWidth={head * 0.02}
              fill="none"
            />
            <path
              d={`M ${cx + f.legWidth * 1.02} ${f.ankleY - head * 0.02}
                  q ${head * 0.2} ${head * 0.05} ${head * 0.18} ${head * 0.13}
                  q ${-head * 0.05} ${head * 0.05} ${-head * 0.2} ${head * 0.05}
                  l ${-head * 0.4} 0
                  l 0 ${-head * 0.17} Z`}
              fill={L.shoes}
            />
          </g>

          {/* torso: a jacket with an opening, lapels, a shirt front and a tie */}
          <path
            d={`M ${cx - f.shoulderHalf} ${f.shoulderY}
                Q ${cx} ${f.shoulderY - head * 0.16} ${cx + f.shoulderHalf} ${f.shoulderY}
                L ${cx + f.waistHalf} ${f.waistY}
                L ${cx + f.hipHalf} ${f.hipY}
                Q ${cx} ${f.hipY + head * 0.1} ${cx - f.hipHalf} ${f.hipY}
                L ${cx - f.waistHalf} ${f.waistY} Z`}
            fill={L.coat}
          />
          <path
            d={`M ${cx} ${f.shoulderY - head * 0.1} L ${cx + f.shoulderHalf} ${f.shoulderY}
                L ${cx + f.waistHalf} ${f.waistY} L ${cx + f.hipHalf} ${f.hipY} L ${cx} ${f.hipY} Z`}
            fill={L.coatShade}
            opacity={0.28}
          />
          {/* the shirt shows in a narrow V between the lapels */}
          <path
            d={`M ${cx - f.neckHalf * 1.25} ${f.shoulderY + head * 0.03}
                L ${cx} ${f.chestY + head * 0.55}
                L ${cx + f.neckHalf * 1.25} ${f.shoulderY + head * 0.03} Z`}
            fill={L.shirt}
          />
          {/* the jacket closes below the tie, so the shirt is a chest V and not an apron */}
          <path
            d={`M ${cx - f.neckHalf * 1.1} ${f.chestY + head * 0.3}
                L ${cx} ${f.chestY + head * 0.55}
                L ${cx + f.neckHalf * 1.1} ${f.chestY + head * 0.3}`}
            stroke={L.coatShade}
            strokeWidth={head * 0.03}
            fill="none"
            strokeLinecap="round"
          />
          <path d={`M ${cx - f.neckHalf * 1.3} ${f.shoulderY + head * 0.02} L ${cx - head * 0.06} ${f.chestY + head * 0.18} L ${cx - head * 0.26} ${f.chestY} Z`} fill={L.coatShade} />
          <path d={`M ${cx + f.neckHalf * 1.3} ${f.shoulderY + head * 0.02} L ${cx + head * 0.06} ${f.chestY + head * 0.18} L ${cx + head * 0.26} ${f.chestY} Z`} fill={L.coatShade} />
          <path d={`M ${cx - f.neckHalf * 1.15} ${f.shoulderY - head * 0.02} L ${cx - f.neckHalf * 0.35} ${f.shoulderY + head * 0.09} L ${cx - head * 0.02} ${f.shoulderY + head * 0.03} Z`} fill={L.shirt} />
          <path d={`M ${cx + f.neckHalf * 1.15} ${f.shoulderY - head * 0.02} L ${cx + f.neckHalf * 0.35} ${f.shoulderY + head * 0.09} L ${cx + head * 0.02} ${f.shoulderY + head * 0.03} Z`} fill={L.shirt} />
          <path d={`M ${cx - head * 0.06} ${f.shoulderY + head * 0.05} L ${cx + head * 0.06} ${f.shoulderY + head * 0.05} L ${cx + head * 0.04} ${f.shoulderY + head * 0.14} L ${cx - head * 0.04} ${f.shoulderY + head * 0.14} Z`} fill={L.tie} />
          <path d={`M ${cx - head * 0.04} ${f.shoulderY + head * 0.14} L ${cx + head * 0.04} ${f.shoulderY + head * 0.14} L ${cx + head * 0.03} ${f.waistY - head * 0.12} L ${cx - head * 0.03} ${f.waistY - head * 0.12} Z`} fill={L.tie} />
          <circle cx={cx + head * 0.02} cy={f.waistY - head * 0.02} r={head * 0.018} fill={L.coatShade} />
          <circle cx={cx + head * 0.02} cy={f.waistY + head * 0.14} r={head * 0.018} fill={L.coatShade} />

          {/* neck, in shade so the head sits on the shoulders */}
          <path
            d={`M ${cx - f.neckHalf} ${f.neckY} L ${cx + f.neckHalf} ${f.neckY}
                L ${cx + f.neckHalf * 1.1} ${f.shoulderY + head * 0.05}
                L ${cx - f.neckHalf * 1.1} ${f.shoulderY + head * 0.05} Z`}
            fill={L.skinShade}
          />

          {/* arms: a sleeve that follows the body, a cuff and a hand */}
          <g
            className="arm arm-left"
            style={{ transformBox: 'view-box', transformOrigin: `${cx - f.shoulderHalf * 0.86}px ${f.shoulderY + head * 0.12}px` }}
          >
            <path
              d={`M ${cx - f.shoulderHalf * 0.84} ${f.shoulderY + head * 0.1}
                  Q ${cx - f.shoulderHalf * 1.04} ${elbowY} ${cx - armX} ${handY - head * 0.08}`}
              stroke={L.coat}
              strokeWidth={f.armWidth * 1.04}
              strokeLinecap="round"
              fill="none"
            />
            <path
              d={`M ${cx - f.shoulderHalf * 0.84} ${f.shoulderY + head * 0.1}
                  Q ${cx - f.shoulderHalf * 1.04} ${elbowY} ${cx - armX} ${handY - head * 0.08}`}
              stroke={L.coatShade}
              strokeOpacity={0.25}
              strokeWidth={f.armWidth * 0.4}
              strokeLinecap="round"
              fill="none"
            />
            <rect x={cx - armX - f.handRadius * 0.62} y={handY - head * 0.09} width={f.handRadius * 1.24} height={head * 0.05} rx={head * 0.02} fill={L.shirt} />
            <ellipse cx={cx - armX} cy={handY} rx={f.handRadius * 0.82} ry={f.handRadius * 1.08} fill={L.skin} />
            <path
              d={`M ${cx - armX - f.handRadius * 0.45} ${handY + f.handRadius * 0.55} l ${f.handRadius * 0.9} 0`}
              stroke={L.skinShade}
              strokeWidth={head * 0.012}
              strokeLinecap="round"
            />
          </g>
          <g
            className="arm arm-right"
            style={{ transformBox: 'view-box', transformOrigin: `${cx + f.shoulderHalf * 0.86}px ${f.shoulderY + head * 0.12}px` }}
          >
            <path
              d={`M ${cx + f.shoulderHalf * 0.84} ${f.shoulderY + head * 0.1}
                  Q ${cx + f.shoulderHalf * 1.04} ${elbowY} ${cx + armX} ${handY - head * 0.08}`}
              stroke={L.coat}
              strokeWidth={f.armWidth * 1.04}
              strokeLinecap="round"
              fill="none"
            />
            <path
              d={`M ${cx + f.shoulderHalf * 0.84} ${f.shoulderY + head * 0.1}
                  Q ${cx + f.shoulderHalf * 1.04} ${elbowY} ${cx + armX} ${handY - head * 0.08}`}
              stroke={L.coatShade}
              strokeOpacity={0.25}
              strokeWidth={f.armWidth * 0.4}
              strokeLinecap="round"
              fill="none"
            />
            <rect x={cx + armX - f.handRadius * 0.62} y={handY - head * 0.09} width={f.handRadius * 1.24} height={head * 0.05} rx={head * 0.02} fill={L.shirt} />
            <ellipse cx={cx + armX} cy={handY} rx={f.handRadius * 0.82} ry={f.handRadius * 1.08} fill={L.skin} />
            <g className="marker">
              <rect x={cx + armX} y={handY - head * 0.05} width={head * 0.55} height={head * 0.08} rx={head * 0.04} fill="#e5533d" />
            </g>
          </g>

          {/* back of the head: only visible when the teacher faces the board */}
          <g className="hair-back">
            <ellipse cx={cx} cy={hc - hr * 0.06} rx={hr * 1.0} ry={hr * 1.12} fill={L.hair} />
            {L.hairStyle === 'long' && (
              <path
                d={`M ${cx - hr * 1.02} ${hc - hr * 0.1}
                    Q ${cx - hr * 1.1} ${hc + hr * 1.0} ${cx - hr * 0.62} ${hc + hr * 1.25}
                    Q ${cx} ${hc + hr * 1.0} ${cx + hr * 0.62} ${hc + hr * 1.25}
                    Q ${cx + hr * 1.1} ${hc + hr * 1.0} ${cx + hr * 1.02} ${hc - hr * 0.1} Z`}
                fill={L.hair}
              />
            )}
            {L.hairStyle === 'bun' && <circle cx={cx} cy={hc - hr * 1.18} r={hr * 0.3} fill={L.hair} />}
          </g>

          {/* ears */}
          <ellipse cx={cx - hr * 0.94} cy={hc + hr * 0.16} rx={hr * 0.15} ry={hr * 0.25} fill={L.skin} />
          <ellipse cx={cx + hr * 0.94} cy={hc + hr * 0.16} rx={hr * 0.15} ry={hr * 0.25} fill={L.skin} />
          <ellipse cx={cx - hr * 0.94} cy={hc + hr * 0.16} rx={hr * 0.07} ry={hr * 0.14} fill={L.skinShade} />
          <ellipse cx={cx + hr * 0.94} cy={hc + hr * 0.16} rx={hr * 0.07} ry={hr * 0.14} fill={L.skinShade} />

          <g className="face">
            <path d={facePath} fill={L.skin} />
            <g clipPath={`url(#${clipId})`}>
              <ellipse cx={cx} cy={hc + hr * 1.0} rx={hr * 0.8} ry={hr * 0.42} fill={L.skinShade} opacity={0.38} />
              <ellipse cx={cx - hr * 0.34} cy={hc - hr * 0.34} rx={hr * 0.36} ry={hr * 0.22} fill="#ffffff" opacity={0.14} />
              <ellipse cx={cx - hr * 0.52} cy={hc + hr * 0.34} rx={hr * 0.2} ry={hr * 0.12} fill="#c9605a" opacity={0.12} />
              <ellipse cx={cx + hr * 0.52} cy={hc + hr * 0.34} rx={hr * 0.2} ry={hr * 0.12} fill="#c9605a" opacity={0.12} />
            </g>

            {/* brows */}
            <path
              d={`M ${cx - hr * 0.58} ${hc - hr * 0.2} Q ${cx - hr * 0.38} ${hc - hr * 0.32} ${cx - hr * 0.19} ${hc - hr * 0.21}`}
              stroke={L.hair}
              strokeWidth={hr * 0.07}
              fill="none"
              strokeLinecap="round"
            />
            <path
              d={`M ${cx + hr * 0.19} ${hc - hr * 0.21} Q ${cx + hr * 0.38} ${hc - hr * 0.32} ${cx + hr * 0.58} ${hc - hr * 0.2}`}
              stroke={L.hair}
              strokeWidth={hr * 0.07}
              fill="none"
              strokeLinecap="round"
            />

            {/* eyes */}
            <g className="avatar-eyes">
              <ellipse cx={cx - hr * 0.36} cy={hc + hr * 0.06} rx={hr * 0.16} ry={hr * 0.105} fill="#f7f7f2" />
              <ellipse cx={cx + hr * 0.36} cy={hc + hr * 0.06} rx={hr * 0.16} ry={hr * 0.105} fill="#f7f7f2" />
              <circle cx={cx - hr * 0.35} cy={hc + hr * 0.07} r={hr * 0.078} fill="#4a3526" />
              <circle cx={cx + hr * 0.35} cy={hc + hr * 0.07} r={hr * 0.078} fill="#4a3526" />
              <circle cx={cx - hr * 0.35} cy={hc + hr * 0.07} r={hr * 0.037} fill="#0b0f14" />
              <circle cx={cx + hr * 0.35} cy={hc + hr * 0.07} r={hr * 0.037} fill="#0b0f14" />
              <circle cx={cx - hr * 0.33} cy={hc + hr * 0.045} r={hr * 0.021} fill="#ffffff" opacity={0.92} />
              <circle cx={cx + hr * 0.37} cy={hc + hr * 0.045} r={hr * 0.021} fill="#ffffff" opacity={0.92} />
              <path
                d={`M ${cx - hr * 0.52} ${hc + hr * 0.03} Q ${cx - hr * 0.36} ${hc - hr * 0.08} ${cx - hr * 0.2} ${hc + hr * 0.03}`}
                stroke="#2a2018"
                strokeWidth={hr * 0.03}
                fill="none"
                strokeLinecap="round"
              />
              <path
                d={`M ${cx + hr * 0.2} ${hc + hr * 0.03} Q ${cx + hr * 0.36} ${hc - hr * 0.08} ${cx + hr * 0.52} ${hc + hr * 0.03}`}
                stroke="#2a2018"
                strokeWidth={hr * 0.03}
                fill="none"
                strokeLinecap="round"
              />
            </g>

            {/* nose */}
            <path
              d={`M ${cx - hr * 0.02} ${hc + hr * 0.12} Q ${cx - hr * 0.09} ${hc + hr * 0.3} ${cx - hr * 0.1} ${hc + hr * 0.34}
                  Q ${cx} ${hc + hr * 0.4} ${cx + hr * 0.1} ${hc + hr * 0.34}
                  Q ${cx + hr * 0.09} ${hc + hr * 0.3} ${cx + hr * 0.02} ${hc + hr * 0.12}`}
              stroke={L.skinShade}
              strokeWidth={hr * 0.04}
              fill="none"
              strokeLinecap="round"
            />
            <ellipse cx={cx} cy={hc + hr * 0.31} rx={hr * 0.12} ry={hr * 0.09} fill={L.skinShade} opacity={0.3} />

            {/* the mouth follows the real teacher's voice */}
            <g className="avatar-mouth" transform={`translate(0 ${mouthY}) scale(1 ${mouthScale}) translate(0 ${-mouthY})`}>
              <path
                d={`M ${cx - hr * 0.3} ${hc + hr * 0.56}
                    Q ${cx} ${hc + hr * 0.5} ${cx + hr * 0.3} ${hc + hr * 0.56}
                    Q ${cx + hr * 0.22} ${hc + hr * 0.76} ${cx} ${hc + hr * 0.76}
                    Q ${cx - hr * 0.22} ${hc + hr * 0.76} ${cx - hr * 0.3} ${hc + hr * 0.56} Z`}
                fill="#5d2b26"
              />
              <path
                d={`M ${cx - hr * 0.21} ${hc + hr * 0.585} Q ${cx} ${hc + hr * 0.56} ${cx + hr * 0.21} ${hc + hr * 0.585}
                    L ${cx + hr * 0.19} ${hc + hr * 0.63} Q ${cx} ${hc + hr * 0.6} ${cx - hr * 0.19} ${hc + hr * 0.63} Z`}
                fill="#fbfbf6"
                opacity={0.85}
              />
              <path
                d={`M ${cx - hr * 0.31} ${hc + hr * 0.56} Q ${cx} ${hc + hr * 0.47} ${cx + hr * 0.31} ${hc + hr * 0.56}`}
                stroke="#a2564a"
                strokeWidth={hr * 0.055}
                fill="none"
                strokeLinecap="round"
              />
              <path
                d={`M ${cx - hr * 0.25} ${hc + hr * 0.77} Q ${cx} ${hc + hr * 0.84} ${cx + hr * 0.25} ${hc + hr * 0.77}`}
                stroke="#a2564a"
                strokeWidth={hr * 0.06}
                fill="none"
                strokeLinecap="round"
              />
            </g>
            <path
              d={`M ${cx - hr * 0.15} ${hc + hr * 0.92} Q ${cx} ${hc + hr * 0.97} ${cx + hr * 0.15} ${hc + hr * 0.92}`}
              stroke={L.skinShade}
              strokeWidth={hr * 0.03}
              fill="none"
              strokeLinecap="round"
              opacity={0.55}
            />
          </g>

          {L.glasses && (
            <g fill="none" stroke="#2b3340" strokeWidth={hr * 0.045}>
              <rect x={cx - hr * 0.62} y={hc - hr * 0.08} width={hr * 0.5} height={hr * 0.3} rx={hr * 0.11} />
              <rect x={cx + hr * 0.12} y={hc - hr * 0.08} width={hr * 0.5} height={hr * 0.3} rx={hr * 0.11} />
              <path d={`M ${cx - hr * 0.12} ${hc + hr * 0.04} L ${cx + hr * 0.12} ${hc + hr * 0.04}`} />
              <path d={`M ${cx - hr * 0.62} ${hc + hr * 0.04} L ${cx - hr * 0.93} ${hc + hr * 0.06}`} />
              <path d={`M ${cx + hr * 0.62} ${hc + hr * 0.04} L ${cx + hr * 0.93} ${hc + hr * 0.06}`} />
            </g>
          )}

          {/* the fringe: a swept lock over the hairline, parted on the teacher's right */}
          <path
            d={`M ${cx - hr * 0.92} ${hc - hr * 0.02}
                C ${cx - hr * 0.86} ${hc - hr * 0.56} ${cx - hr * 0.5} ${hc - hr * 0.86} ${cx - hr * 0.04} ${hc - hr * 0.84}
                C ${cx + hr * 0.44} ${hc - hr * 0.82} ${cx + hr * 0.82} ${hc - hr * 0.58} ${cx + hr * 0.92} ${hc - hr * 0.06}
                C ${cx + hr * 0.84} ${hc - hr * 0.44} ${cx + hr * 0.6} ${hc - hr * 0.62} ${cx + hr * 0.3} ${hc - hr * 0.62}
                C ${cx - hr * 0.06} ${hc - hr * 0.62} ${cx - hr * 0.42} ${hc - hr * 0.5} ${cx - hr * 0.62} ${hc - hr * 0.26}
                C ${cx - hr * 0.76} ${hc - hr * 0.1} ${cx - hr * 0.86} ${hc + hr * 0.02} ${cx - hr * 0.92} ${hc - hr * 0.02} Z`}
            fill={L.hair}
          />
          <path
            d={`M ${cx - hr * 0.5} ${hc - hr * 0.82} C ${cx - hr * 0.18} ${hc - hr * 0.74} ${cx + hr * 0.24} ${hc - hr * 0.74} ${cx + hr * 0.56} ${hc - hr * 0.52}`}
            stroke={L.skinShade}
            strokeOpacity={0.2}
            strokeWidth={hr * 0.045}
            fill="none"
            strokeLinecap="round"
          />
            </>
          )}
        </svg>

        {interactive && <div className="avatar-badge">drag me</div>}
      </div>
    </div>
  );
}
