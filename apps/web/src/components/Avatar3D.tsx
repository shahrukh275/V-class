import { useEffect, useRef } from 'react';
import { mouthLevel, subscribeMouth } from '../engine/lipsync';
import { lookById, type TeacherLook } from '../engine/look';
import type { AvatarState } from '../engine/types';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/types';

interface Props {
  avatar: AvatarState;
  scale: number;
  interactive: boolean;
  selected?: boolean;
  /** appearance preset; the rig repaints from the same colours as the SVG figure (ADR-061) */
  look?: TeacherLook;
  onDragStart?: () => void;
  onDrag?: (x: number, y: number) => void;
  onDragEnd?: () => void;
  onSelect?: () => void;
  /** WebGL could not start or was lost: the caller should fall back to the SVG avatar. */
  onFail?: () => void;
}

const AVATAR_H = BOARD_HEIGHT * 0.8;
// the procedural rig is 1.79 units tall and fills the box, so the figure occupies the same space
// as the SVG one (80% of the board height, feet on the floor)
const FIGURE_W = AVATAR_H * 0.36;

/**
 * The procedural 3D avatar. Three.js is imported lazily, so a browser without WebGL2 downloads none of
 * it. The render loop is capped at 30 fps, pauses in a hidden tab, caps DPR at 2 and disposes every
 * geometry/material on unmount; any failure falls back to the SVG figure.
 */
export function Avatar3D({ avatar, scale, interactive, selected, look, onDragStart, onDrag, onDragEnd, onSelect, onFail }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);
  const avatarRef = useRef(avatar);
  const mouthRef = useRef(mouthLevel());
  const failRef = useRef(onFail);
  const lookRef = useRef<TeacherLook>(look ?? lookById('classic'));
  const sceneRef = useRef<{ setLook(look: TeacherLook): void } | null>(null);
  avatarRef.current = avatar;
  failRef.current = onFail;
  lookRef.current = look ?? lookById('classic');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;
    const offMouth = subscribeMouth((value) => {
      mouthRef.current = value;
    });

    void (async () => {
      try {
        const { createAvatarScene } = await import('../avatar3d/scene3d');
        if (disposed) return;
        const scene = createAvatarScene(canvas, () => failRef.current?.(), lookRef.current);
        sceneRef.current = scene;
        const resize = () => {
          const rect = canvas.getBoundingClientRect();
          scene.resize(rect.width, rect.height);
        };
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();

        let raf = 0;
        let last = 0;
        let lastLook: TeacherLook | null = null;
        const loop = (time: number) => {
          raf = requestAnimationFrame(loop);
          if (document.hidden) return;
          if (time - last < 33) return;
          last = time;
          try {
            scene.update(avatarRef.current, mouthRef.current, time);
            if (lookRef.current !== lastLook) {
              scene.setLook(lookRef.current);
              lastLook = lookRef.current;
            }
          } catch {
            cancelAnimationFrame(raf);
            failRef.current?.();
          }
        };
        raf = requestAnimationFrame(loop);
        cleanup = () => {
          cancelAnimationFrame(raf);
          observer.disconnect();
          scene.dispose();
          sceneRef.current = null;
        };
      } catch {
        failRef.current?.();
      }
    })();

    return () => {
      disposed = true;
      offMouth();
      cleanup?.();
    };
  }, []);

  const toBoard = (clientX: number, clientY: number) => {
    const rect = stage.current?.parentElement?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD_WIDTH,
      y: ((clientY - rect.top) / rect.height) * BOARD_HEIGHT,
    };
  };

  return (
    <div className="avatar-layer" ref={stage} style={{ pointerEvents: 'none' }}>
      <div
        className={`avatar avatar-3d${selected ? ' selected' : ''}`}
        style={{
          left: `${(avatar.x / BOARD_WIDTH) * 100}%`,
          top: `${(avatar.y / BOARD_HEIGHT) * 100}%`,
          width: `${(FIGURE_W / BOARD_WIDTH) * 100 * scale}%`,
          height: `${(AVATAR_H / BOARD_HEIGHT) * 100 * scale}%`,
          transform: 'translate(-50%, -100%)',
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
        <canvas
          ref={canvasRef}
          className="avatar-canvas"
          role="img"
          aria-label="Virtual teacher (3D)"
          style={{ position: 'absolute', left: '50%', bottom: 0, width: '260%', height: '100%', transform: 'translateX(-50%)' }}
        />
        {interactive && <div className="avatar-badge">drag me</div>}
      </div>
    </div>
  );
}
