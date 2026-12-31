import { useRef, useState } from 'react';
import type { Classroom } from '../engine/classroom';
import { BOARD_HEIGHT } from '../engine/types';

/**
 * A minimap for the written page: the rail is the whole lesson, the bright thumb is what the class
 * can see, and the small marks are the lines, figures, tables and books. A teacher who has written
 * above the window can see that there is more, and can jump straight to it.
 */
export function BoardNavigator({ classroom }: { classroom: Classroom }) {
  const rail = useRef<HTMLDivElement | null>(null);
  const drag = useRef(false);
  const [dragging, setDragging] = useState(false);
  const scroll = classroom.boardScroll;
  const max = Math.max(0, classroom.maxBoardScroll);
  const content = BOARD_HEIGHT + max;
  const objects = classroom.board.live();

  if (max <= 0) return null;

  const move = (clientY: number) => {
    const box = rail.current?.getBoundingClientRect();
    if (!box || box.height <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
    classroom.scrollBoardTo(ratio * max);
  };

  const thumbTop = (scroll / content) * 100;
  const thumbHeight = Math.max(7, (BOARD_HEIGHT / content) * 100);

  return (
    <div className="board-nav" aria-label="বোর্ড মিনিম্যাপ · board minimap">
      <div
        ref={rail}
        className={`board-nav-rail${dragging ? ' dragging' : ''}`}
        role="slider"
        aria-label="বোর্ডের কোথায় আছেন · where the class is on the written page"
        aria-valuemin={0}
        aria-valuemax={Math.round(max)}
        aria-valuenow={Math.round(scroll)}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = true;
          setDragging(true);
          move(e.clientY);
        }}
        onPointerMove={(e) => {
          if (drag.current) move(e.clientY);
        }}
        onPointerUp={() => {
          drag.current = false;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = false;
          setDragging(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') classroom.scrollBoardBy(-120);
          if (e.key === 'ArrowDown') classroom.scrollBoardBy(120);
          if (e.key === 'Home') classroom.scrollBoardTo(0);
          if (e.key === 'End') classroom.scrollBoardTo(max);
        }}
      >
        {objects.map((obj) => {
          const top = (obj.geometry.y / content) * 100;
          const height = Math.max(0.7, (obj.geometry.h / content) * 100);
          return (
            <span
              key={obj.id}
              className={`board-nav-mark nav-${obj.type}`}
              style={{ top: `${top}%`, height: `${height}%` }}
              title={obj.label || obj.type}
            />
          );
        })}
        <span
          className="board-nav-thumb"
          style={{ top: `${thumbTop}%`, height: `${thumbHeight}%` }}
        />
      </div>
      <div className="board-nav-labels" aria-hidden>
        <span>আরও উপরে · above</span>
        <span>নিচে · below</span>
      </div>
    </div>
  );
}
