import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Classroom } from '../engine/classroom';
import { avatar3DFlag, subscribeAvatar3D, supportsWebGL2 } from '../avatar3d/flag';
import { Avatar3D } from './Avatar3D';
import { AvatarLayer } from './AvatarLayer';
import { BoardLayer } from './BoardLayer';
import { TeacherLive } from './TeacherLive';

interface Props {
  classroom: Classroom;
  interactive: boolean;
  avatarSelected?: boolean;
  onSelectObject?: (id: string | null, additive?: boolean) => void;
  onSelectRect?: (rect: { x: number; y: number; w: number; h: number }) => void;
  /** a drag began on one line of a prose block: detach that line and return its new id */
  onSelectLine?: (id: string, lineIndex: number) => string | null;
  onRotateStart?: () => void;
  onRotate?: (degrees: number) => void;
  onRotateEnd?: () => void;
  onSelectAvatar?: () => void;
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

/**
 * The student view is watched from the back of a room, so the teacher stands smaller there: feet still on
 * the board floor and the same board coordinates, but 45% of the teacher-view size. The owner's verdict
 * on 62% was "too big": the board is the lesson, the teacher belongs at its edge (ADR-063/064).
 */
const PRESENTATION_SCALE = 0.45;

/** Shared presentation stage: board layer + avatar layer. Both views render from the same state. */
export function Stage({ classroom, interactive, avatarSelected, onSelectObject, onSelectAvatar, onSelectRect, onSelectLine, onRotateStart, onRotate, onRotateEnd, onBoardClick, placing, writeCursor, teacherLive, children }: Props) {
  const objects = classroom.board.live();
  const avatar = classroom.avatarView();
  const wants3d = useSyncExternalStore(subscribeAvatar3D, avatar3DFlag);
  const [failed3d, setFailed3d] = useState(false);
  useEffect(() => setFailed3d(false), [wants3d]);
  const stage = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!interactive) return;
    const el = stage.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) < 1) return;
      const before = classroom.board.scroll;
      classroom.scrollBoardBy(event.deltaY);
      if (classroom.board.scroll !== before) event.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, classroom]);
  // a hidden silicon teacher leaves an empty stage on purpose: the board and the voice are the lesson
  const showTeacher = !classroom.teacherHidden;
  // the live camera is the teacher, exactly: nothing drawn can be closer than the person themselves
  const useLive = showTeacher && Boolean(teacherLive);
  // a teacher who gave their own photograph is drawn from it, whichever figure style is configured
  const use3d = showTeacher && !useLive && !classroom.photo && wants3d && !failed3d && supportsWebGL2();
  // a portrait needs more room than a line drawing to read as a person at the back of the room
  const presentationScale = classroom.photo ? 0.62 : PRESENTATION_SCALE;
  return (
    <div ref={stage} className={`stage${interactive ? ' stage-interactive' : ' stage-presentation'}`}>
      <BoardLayer
        objects={objects}
        scroll={classroom.board.scroll}
        selected={classroom.selected}
        interactive={interactive}
        theme={classroom.boardTheme}
        wallpaper={classroom.wallpaper}
        tool={classroom.tool}
        placing={placing ?? classroom.placingSelection}
        writeCursor={writeCursor}
        onBoardClick={onBoardClick}
        lang={classroom.lang}
        onErase={(rect) => classroom.duster(rect)}
        onStroke={(points) => classroom.chalk(points)}
        onSelect={onSelectObject}
        onSelectRect={onSelectRect}
        onSelectLine={onSelectLine}
        onRotateStart={onRotateStart}
        onRotate={onRotate}
        onRotateEnd={onRotateEnd}
        onMoveObject={(id, dx, dy) => classroom.dragObject(id, dx, dy)}
        onMoveStart={() => classroom.beginMove()}
        onMoveEnd={() => classroom.endMove()}
        onResizeObject={(id, w, h) => classroom.resizeObject(id, w, h)}
      />
      {!showTeacher ? null : useLive && teacherLive ? (
        <TeacherLive avatar={avatar} stream={teacherLive} />
      ) : use3d ? (
        <Avatar3D
          avatar={avatar}
          scale={avatar.scale * (interactive ? 1 : presentationScale)}
          look={classroom.teacherLook()}
          interactive={interactive}
          selected={avatarSelected}
          onSelect={onSelectAvatar}
          onDrag={(x, y) => classroom.dragAvatarTo(x, y)}
          onFail={() => setFailed3d(true)}
        />
      ) : (
        <AvatarLayer
          avatar={avatar}
          scale={avatar.scale * (interactive ? 1 : presentationScale)}
          photo={classroom.photo}
          look={classroom.teacherLook()}
          interactive={interactive}
          selected={avatarSelected}
          onSelect={onSelectAvatar}
          onDrag={(x, y) => classroom.dragAvatarTo(x, y)}
        />
      )}
      {children}
    </div>
  );
}
