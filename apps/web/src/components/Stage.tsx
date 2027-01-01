import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { Classroom } from '../engine/classroom';
import { BoardLayer } from './BoardLayer';
import { TeacherLive } from './TeacherLive';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/types';

interface Props {
  classroom: Classroom;
  interactive: boolean;
  onSelectObject?: (id: string | null, additive?: boolean) => void;
  onSelectRect?: (rect: { x: number; y: number; w: number; h: number }, additive?: boolean) => void;
  /** a drag began on one line of a prose block: detach that line and return its new id */
  onSelectLine?: (id: string, lineIndex: number) => string | null;
  onRotateStart?: () => void;
  onRotate?: (degrees: number) => void;
  onRotateBy?: (degrees: number) => void;
  onRotateEnd?: () => void;
  /** a click on empty board while the note tool is active */
  onBoardClick?: (point: { x: number; y: number }) => void;
  /** the selection is waiting for its new place */
  placing?: boolean;
  /** the teacher's chosen writing point */
  writeCursor?: { x: number; y: number } | null;
  /** the teacher's own camera, when the student has joined the media link; it replaces the figure */
  teacherLive?: MediaStream | null;
  /** drawn inside the stage box, above the board: the note composer */
  children?: ReactNode;
}

/** Shared presentation stage: the board, the optional live teacher camera and the book overlay. */
export function Stage({ classroom, interactive, onSelectObject, onSelectRect, onSelectLine, onRotateStart, onRotate, onRotateBy, onRotateEnd, onBoardClick, placing, writeCursor, teacherLive, children }: Props) {
  const objects = classroom.board.live();
  const avatar = classroom.avatarView();
  const stage = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!interactive) return;
    const el = stage.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < 1 && Math.abs(event.deltaX) < 1) return;
      const box = el.getBoundingClientRect();
      // ctrl+wheel and a trackpad pinch zoom around the pointer; shift+wheel pans sideways.
      if (event.ctrlKey || event.metaKey) {
        const fx = box.width > 0 ? (event.clientX - box.left) / box.width : 0.5;
        const fy = box.height > 0 ? (event.clientY - box.top) / box.height : 0.5;
        const before = classroom.boardZoom;
        classroom.zoomBoardAt(event.deltaY < 0 ? 1.1 : 1 / 1.1, fx, fy);
        if (classroom.boardZoom !== before) event.preventDefault();
        return;
      }
      if (event.shiftKey && Math.abs(event.deltaX) < 1) {
        const before = classroom.board.panX;
        classroom.panBoardBy(event.deltaY, 0);
        if (classroom.board.panX !== before) event.preventDefault();
        return;
      }
      const before = classroom.board.scroll;
      classroom.scrollBoardBy(event.deltaY);
      if (classroom.board.scroll !== before) event.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, classroom]);
  const maskId = useId().replace(/:/g, '');
  // No drawn teacher: the board, the book and the real camera are the class.
  const useLive = !classroom.teacherHidden && Boolean(teacherLive);
  return (
    <div ref={stage} className={`stage${interactive ? ' stage-interactive' : ' stage-presentation'}`}>
      <BoardLayer
        objects={objects}
        scroll={classroom.board.scroll}
        view={classroom.boardView}
        selected={classroom.selected}
        interactive={interactive}
        theme={classroom.boardTheme}
        wallpaper={classroom.wallpaper}
        tool={classroom.tool}
        placing={placing ?? classroom.placingSelection}
        pageBreaks={interactive ? classroom.pageBreaks : []}
        writeCursor={writeCursor}
        onBoardClick={onBoardClick}
        lang={classroom.lang}
        onPan={(dx, dy) => classroom.panBoardBy(dx, dy)}
        onErase={(rect) => classroom.duster(rect)}
        onStroke={(points, kind) => (kind === 'highlighter' ? classroom.highlight(points) : classroom.chalk(points))}
        onSelect={onSelectObject}
        onSelectRect={onSelectRect}
        onSelectLine={onSelectLine}
        onRotateStart={onRotateStart}
        onRotate={onRotate}
        onRotateBy={onRotateBy}
        onRotateEnd={onRotateEnd}
        onMoveObject={(id, dx, dy) => classroom.dragObject(id, dx, dy)}
        onMoveStart={() => classroom.beginMove()}
        onMoveEnd={() => classroom.endMove()}
        onResizeObject={(id, w, h) => classroom.resizeObject(id, w, h)}
      />
      {classroom.spotlight && (
        <svg className="board-spotlight" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} aria-hidden="true">
          <defs>
            <mask id={`spot-${maskId}`} maskUnits="userSpaceOnUse" x={0} y={0} width={BOARD_WIDTH} height={BOARD_HEIGHT}>
              <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} fill="white" />
              <circle cx={classroom.spotlight.x} cy={classroom.spotlight.y} r={classroom.spotlight.r} fill="black" />
            </mask>
          </defs>
          <rect width={BOARD_WIDTH} height={BOARD_HEIGHT} fill="#04080e" fillOpacity={0.78} mask={`url(#spot-${maskId})`} />
          <circle cx={classroom.spotlight.x} cy={classroom.spotlight.y} r={classroom.spotlight.r} fill="none" stroke="rgba(255, 220, 120, 0.85)" strokeWidth="3" />
        </svg>
      )}
      {classroom.curtain && (
        <div className={`board-curtain${interactive ? ' board-curtain-teacher' : ''}`} role="status" aria-live="polite">
          <div className="board-curtain-card">
            <strong>{interactive ? 'পর্দা ঢাকা · curtain on' : 'শিক্ষক পর্দা ঢেকে রেখেছেন · the teacher covered the board'}</strong>
            <span>
              {interactive
                ? 'শিক্ষার্থীরা বোর্ড দেখতে পাচ্ছে না · students cannot see the board'
                : 'শিক্ষক খুললে আবার দেখা যাবে · it returns when the teacher opens it'}
            </span>
          </div>
        </div>
      )}
      {useLive && teacherLive && <TeacherLive avatar={avatar} stream={teacherLive} />}
      {children}
    </div>
  );
}
