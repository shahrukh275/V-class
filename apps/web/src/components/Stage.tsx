import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Classroom } from '../engine/classroom';
import { avatar3DFlag, subscribeAvatar3D, supportsWebGL2 } from '../avatar3d/flag';
import { Avatar3D } from './Avatar3D';
import { AvatarLayer } from './AvatarLayer';
import { BoardLayer } from './BoardLayer';

interface Props {
  classroom: Classroom;
  interactive: boolean;
  avatarSelected?: boolean;
  onSelectObject?: (id: string | null, additive?: boolean) => void;
  onSelectRect?: (rect: { x: number; y: number; w: number; h: number }) => void;
  onRotateStart?: () => void;
  onRotate?: (degrees: number) => void;
  onRotateEnd?: () => void;
  onSelectAvatar?: () => void;
  /** a click on empty board while the note tool is active */
  onBoardClick?: (point: { x: number; y: number }) => void;
  /** drawn inside the stage box, above the board: the note composer */
  children?: ReactNode;
}

/** Shared presentation stage: board layer + avatar layer. Both views render from the same state. */
export function Stage({ classroom, interactive, avatarSelected, onSelectObject, onSelectAvatar, onSelectRect, onRotateStart, onRotate, onRotateEnd, onBoardClick, children }: Props) {
  const objects = classroom.board.live();
  const avatar = classroom.avatarView();
  const wants3d = useSyncExternalStore(subscribeAvatar3D, avatar3DFlag);
  const [failed3d, setFailed3d] = useState(false);
  useEffect(() => setFailed3d(false), [wants3d]);
  const use3d = wants3d && !failed3d && supportsWebGL2();
  return (
    <div className={`stage${interactive ? ' stage-interactive' : ' stage-presentation'}`}>
      <BoardLayer
        objects={objects}
        scroll={classroom.board.scroll}
        selected={classroom.selected}
        interactive={interactive}
        theme={classroom.boardTheme}
        wallpaper={classroom.wallpaper}
        tool={classroom.tool}
        onBoardClick={onBoardClick}
        lang={classroom.lang}
        onErase={(rect) => classroom.duster(rect)}
        onStroke={(points) => classroom.chalk(points)}
        onSelect={onSelectObject}
        onSelectRect={onSelectRect}
        onRotateStart={onRotateStart}
        onRotate={onRotate}
        onRotateEnd={onRotateEnd}
        onMoveObject={(id, dx, dy) => classroom.moveObject(id, dx, dy)}
        onResizeObject={(id, w, h) => classroom.resizeObject(id, w, h)}
      />
      {use3d ? (
        <Avatar3D
          avatar={avatar}
          scale={avatar.scale}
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
          scale={avatar.scale}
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
