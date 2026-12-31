import type { Classroom } from '../engine/classroom';
import { ObjectTools } from './ObjectTools';

type BoardMode = 'normal' | 'focus' | 'min';

/**
 * The dock below the board: where the written page is, how to move through it, and what can be done
 * with the selected block. It holds only controls that are not in the menu above the board.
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

  return (
    <div className={`board-dock${mode === 'focus' ? ' board-dock-focus' : ''}`}>
      <div className="board-dock-scroll">
        <button
          type="button"
          className={`board-dock-start${panelsOpen ? ' on' : ''}`}
          onClick={onPanels}
          aria-expanded={panelsOpen}
          title="সব টুল ও প্যানেল মেনু · all tools and panels (Windows 11 style)"
        >
          ⊞ <span>মেনু · Menu</span>
        </button>
        <span className="board-dock-sep" />
        <div className="board-dock-where">
          <strong>পাতা · page</strong>
          <span>{top}–{bottom} / {Math.round(page)}</span>
        </div>
        <button type="button" onClick={() => classroom.scrollBoardTo(0)} disabled={scroll <= 0} title="একদম উপরে · top of the written page">
          ⤒
        </button>
        <button type="button" onClick={() => classroom.scrollBoardBy(-220)} disabled={scroll <= 0} title="উপরে · see the writing above">
          ↑
        </button>
        <label className="board-scroll-range" title="বোর্ডের কোথায় আছেন · drag to move through the written page">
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
        <button type="button" onClick={() => classroom.scrollBoardBy(220)} disabled={scroll >= max} title="নিচে · see the writing below">
          ↓
        </button>
        <button type="button" onClick={() => classroom.scrollBoardTo(max)} disabled={scroll >= max} title="শেষ লেখা · latest writing">
          ⤓
        </button>
        <span className="board-dock-sep" />
        <button type="button" onClick={() => classroom.zoomBoardAt(1 / 1.2)} title="ছোট করে দেখুন · zoom out">
          −
        </button>
        <button type="button" onClick={() => classroom.resetBoardView()} title="১০০% ও শুরুতে · reset view to 100%">
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" onClick={() => classroom.zoomBoardAt(1.2)} title="বড় করে দেখুন · zoom in">
          +
        </button>
        <span className="board-dock-sep" />
        <button
          type="button"
          onClick={onFocus}
          className={mode === 'focus' ? 'on' : ''}
          title="বোর্ড পুরো পর্দায় · full-screen board (Esc exits)"
        >
          {mode === 'focus' ? '↙ স্বাভাবিক · Normal' : '⛶ পুরো পর্দা · Full screen'}
        </button>
        <button type="button" onClick={onMinimize} className={mode === 'min' ? 'on' : ''} title="বোর্ড ছোট করুন · minimize the board">
          {mode === 'min' ? '▣ বোর্ড খুলুন · Restore board' : '▁ ছোট · Minimize'}
        </button>
      </div>
      {classroom.selected.length > 0 && (
        <div className="board-dock-objects">
          <ObjectTools classroom={classroom} />
        </div>
      )}
    </div>
  );
}
