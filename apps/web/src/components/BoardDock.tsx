import type { ReactNode } from 'react';
import type { Classroom } from '../engine/classroom';
import { ObjectTools } from './ObjectTools';

type BoardMode = 'normal' | 'focus' | 'min';

function closeTask(event: { currentTarget: HTMLElement }) {
  event.currentTarget.closest('details')?.removeAttribute('open');
}

function TaskMenu({ icon, label, title, children }: { icon: string; label: string; title: string; children: ReactNode }) {
  return (
    <details className="board-task-menu">
      <summary title={title} aria-label={title}>
        <span className="task-icon" aria-hidden="true">{icon}</span>
        <span className="task-label">{label}</span>
      </summary>
      <div className="board-task-pop">{children}</div>
    </details>
  );
}

function TaskButton({ onClick, disabled, title, children }: { onClick: () => void; disabled?: boolean; title: string; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={(event) => {
        onClick();
        closeTask(event);
      }}
    >
      {children}
    </button>
  );
}

/**
 * The bottom taskbar: a Windows 11-style strip of compact menus, never a scrolling row of controls.
 * Page, zoom, view and the selected block each open above the bar, so the teacher can reach everything
 * with one tap while the class is running.
 */
export function BoardDock({
  classroom,
  mode,
  panelsOpen = false,
  onPanels = () => undefined,
  onFocus,
  onMinimize,
}: {
  classroom: Classroom;
  mode: BoardMode;
  panelsOpen?: boolean;
  onPanels?: () => void;
  onFocus: () => void;
  onMinimize: () => void;
}) {
  const scroll = classroom.boardScroll;
  const max = Math.max(0, classroom.maxBoardScroll);
  const viewHeight = classroom.boardView.h;
  const page = max + viewHeight;
  const top = Math.round(scroll);
  const bottom = Math.round(Math.min(page, scroll + viewHeight));
  const zoom = classroom.boardZoom;
  const selected = classroom.selected.length;

  return (
    <div className={`board-dock${mode === 'focus' ? ' board-dock-focus' : ''}`}>
      <div className="board-taskbar" role="toolbar" aria-label="বোর্ড টাস্কবার · board taskbar">
        <button
          type="button"
          className={`board-task-start${panelsOpen ? ' on' : ''}`}
          onClick={onPanels}
          aria-expanded={panelsOpen}
          title="সব টুল ও প্যানেল · all tools and panels"
        >
          <span className="task-icon" aria-hidden="true">⊞</span>
          <span className="task-label">মেনু · Menu</span>
        </button>

        <TaskMenu icon="▤" label="পাতা · Page" title="বোর্ডের পাতা · the written page">
          <div className="board-task-head">
            <strong>পাতা · page</strong>
            <span>{top}–{bottom} / {Math.round(page)}</span>
          </div>
          <div className="board-task-row">
            <TaskButton onClick={() => classroom.scrollBoardTo(0)} disabled={scroll <= 0} title="একদম উপরে · top of the written page">⤒</TaskButton>
            <TaskButton onClick={() => classroom.scrollBoardBy(-220)} disabled={scroll <= 0} title="উপরে · see the writing above">↑</TaskButton>
            <TaskButton onClick={() => classroom.scrollBoardBy(220)} disabled={scroll >= max} title="নিচে · see the writing below">↓</TaskButton>
            <TaskButton onClick={() => classroom.scrollBoardTo(max)} disabled={scroll >= max} title="শেষ লেখা · latest writing">⤓</TaskButton>
          </div>
          <label className="board-task-range" title="বোর্ডের কোথায় আছেন · drag through the written page">
            <input
              type="range"
              min={0}
              max={max}
              step={10}
              value={Math.min(scroll, max)}
              onChange={(e) => classroom.scrollBoardTo(Number(e.target.value))}
              aria-label="বোর্ড স্ক্রল · board scroll"
            />
          </label>
        </TaskMenu>

        <TaskMenu icon="⛶" label={`${Math.round(zoom * 100)}%`} title="বড়-ছোট · zoom">
          <div className="board-task-row">
            <TaskButton onClick={() => classroom.zoomBoardAt(1 / 1.2)} title="ছোট · zoom out">−</TaskButton>
            <TaskButton onClick={() => classroom.resetBoardView()} title="১০০% ও শুরুতে · reset to 100%">১০০%</TaskButton>
            <TaskButton onClick={() => classroom.zoomBoardAt(1.2)} title="বড় · zoom in">+</TaskButton>
          </div>
          <TaskButton onClick={() => classroom.apply({ kind: 'FIT_BOARD' })} title="পুরো পাতা এক স্ক্রিনে · fit all writing">এক পাতায় · Fit all</TaskButton>
        </TaskMenu>

        <TaskMenu icon="▣" label="ভিউ · View" title="পর্দা · screen and board view">
          <TaskButton onClick={onFocus} title="বোর্ড পুরো পর্দায় · full-screen board">
            {mode === 'focus' ? '↙ Normal board' : '⛶ Full screen'}
          </TaskButton>
          <TaskButton onClick={onMinimize} title="বোর্ড ছোট করুন · minimize the board">
            {mode === 'min' ? '▣ Restore board' : '▁ Minimize'}
          </TaskButton>
          <TaskButton onClick={() => classroom.resetBoardView()} title="জুম ও স্ক্রল শুরুতে · reset zoom and scroll">Reset view</TaskButton>
        </TaskMenu>

        {selected > 0 && (
          <TaskMenu icon="✥" label={`${selected} বাছা · Selected`} title="বাছা অংশ · selected objects">
            <ObjectTools classroom={classroom} />
          </TaskMenu>
        )}

        <span className="board-task-spacer" />
        <span className="board-task-readout" title="পাতার অবস্থান · page position">{top}–{bottom} / {Math.round(page)}</span>
      </div>
    </div>
  );
}
