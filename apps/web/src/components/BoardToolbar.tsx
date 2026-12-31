import type { Classroom } from '../engine/classroom';
import type { FigureKind, ShapeKind } from '../engine/types';

type BoardMode = 'normal' | 'focus' | 'min';

const SHAPES: Array<{ shape: ShapeKind; bn: string; en: string }> = [
  { shape: 'line', bn: 'রেখা', en: 'Line' },
  { shape: 'arrow', bn: 'তীর', en: 'Arrow' },
  { shape: 'numberline', bn: 'সংখ্যারেখা', en: 'Number line' },
];

const FIGURES: Array<{ kind: FigureKind; bn: string; en: string; sizes: number[] }> = [
  { kind: 'square', bn: 'বর্গ', en: 'Square', sizes: [4] },
  { kind: 'rectangle', bn: 'আয়ত', en: 'Rectangle', sizes: [4, 3] },
  { kind: 'circle', bn: 'বৃত্ত', en: 'Circle', sizes: [3] },
  { kind: 'triangle', bn: 'ত্রিভুজ', en: 'Triangle', sizes: [3, 4, 5] },
  { kind: 'parabola', bn: 'পরাবৃত্ত', en: 'Parabola', sizes: [1] },
  { kind: 'hyperbola', bn: 'অধিবৃত্ত', en: 'Hyperbola', sizes: [1, 1] },
  { kind: 'ellipse', bn: 'উপবৃত্ত', en: 'Ellipse', sizes: [3, 2] },
];

/**
 * The controls a teacher needs while standing at the board: history, the duster, every geometry
 * tool, and the vertical window. It sits above the board, so a phone never has to scroll the page
 * back to the top bar to rub something out.
 */
export function BoardToolbar({
  classroom,
  mode,
  onFocus,
  onMinimize,
}: {
  classroom: Classroom;
  mode: BoardMode;
  onFocus: () => void;
  onMinimize: () => void;
}) {
  const scroll = classroom.boardScroll;
  const max = classroom.maxBoardScroll;
  const at = classroom.writeAt;

  return (
    <div className={`board-toolbar${mode === 'focus' ? ' board-toolbar-focus' : ''}`} role="toolbar" aria-label="বোর্ড টুলবার · Board toolbar">
      <div className="board-toolbar-group">
        <button type="button" onClick={() => classroom.apply({ kind: 'UNDO' })} title="আনডু · undo the last board change">
          ↶ Undo
        </button>
        <button type="button" onClick={() => classroom.apply({ kind: 'REDO' })} title="রিডু · redo the last undone change">
          ↷ Redo
        </button>
      </div>

      <div className="board-toolbar-group" role="group" aria-label="বোর্ড টুল · Board tool">
        {(
          [
            ['select', 'হাত · Select'],
            ['duster', 'ডাস্টার · Duster'],
            ['chalk', 'চক · Chalk'],
            ['note', 'নোট · Note'],
          ] as const
        ).map(([tool, text]) => (
          <button
            key={tool}
            type="button"
            className={classroom.tool === tool ? 'on' : ''}
            onClick={() => classroom.setTool(tool)}
            title={text}
          >
            {text}
          </button>
        ))}
      </div>

      <div className="board-toolbar-group" role="group" aria-label="জ্যামিতি · Geometry">
        <span className="board-toolbar-label">জ্যামিতি · Geometry</span>
        {SHAPES.map((entry) => (
          <button
            key={entry.shape}
            type="button"
            onClick={() => classroom.drawShape(entry.shape, `${entry.bn} · ${entry.en}`)}
            title={`${entry.bn} আঁকো · draw a ${entry.en.toLowerCase()}`}
          >
            {entry.bn}
          </button>
        ))}
        {FIGURES.map((entry) => (
          <button
            key={entry.kind}
            type="button"
            onClick={() => classroom.drawFigure(entry.kind, entry.sizes, 'cm')}
            title={`${entry.bn} আঁকো · draw a ${entry.en.toLowerCase()}`}
          >
            {entry.bn}
          </button>
        ))}
        <button type="button" onClick={() => classroom.addTable(3, 3)} title="টেবিল আঁকো · draw a movable 3×3 table">
          টেবিল · Table
        </button>
      </div>

      <div className="board-toolbar-group" role="group" aria-label="লেখার জায়গা · Writing place">
        <button
          type="button"
          className={classroom.placingWriteAt ? 'on' : ''}
          onClick={() => (classroom.placingWriteAt ? classroom.cancelWriteHere() : classroom.beginWriteHere())}
          title="বোর্ডে যেখানে চাপবেন, পরের লেখা সেখানেই বসবে · the next dictated block starts where you tap"
        >
          {classroom.placingWriteAt ? 'বাতিল · Cancel' : 'এখানে লিখব · Write here'}
        </button>
        {at && (
          <button type="button" onClick={() => classroom.clearWriteHere()} title="লেখার জায়গা মুছুন · clear the write point">
            ✕ ({Math.round(at.x)}, {Math.round(at.y)})
          </button>
        )}
      </div>

      <div className="board-toolbar-group board-toolbar-scroll" role="group" aria-label="বোর্ড স্ক্রল · Board scroll">
        <button type="button" onClick={() => classroom.scrollBoardBy(-220)} title="উপরে দেখুন · scroll up">
          ↑ উপরে
        </button>
        <button type="button" onClick={() => classroom.scrollBoardBy(220)} title="নিচে দেখুন · scroll down">
          ↓ নিচে
        </button>
        <button type="button" onClick={() => classroom.scrollBoardTo(0)} title="শুরুতে যান · top of the page">
          ⤒ শুরু
        </button>
        <button type="button" onClick={() => classroom.scrollBoardTo(max)} title="শেষ লেখায় যান · latest writing">
          ⤓ শেষ
        </button>
        <label className="board-scroll-range" title="বোর্ডের কোথায় আছেন · where you are on the board">
          <span>{Math.round(scroll)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(0, max)}
            step={10}
            value={Math.min(scroll, max)}
            onChange={(e) => classroom.scrollBoardTo(Number(e.target.value))}
            aria-label="বোর্ড স্ক্রলের অবস্থান · Board scroll position"
          />
          <span>{Math.round(max)}</span>
        </label>
      </div>

      <div className="board-toolbar-group">
        <button type="button" onClick={onFocus} className={mode === 'focus' ? 'on' : ''} title="বোর্ড বড় করুন · board full screen">
          {mode === 'focus' ? '↙ স্বাভাবিক · Normal' : '⛶ বড় · Full'}
        </button>
        <button type="button" onClick={onMinimize} title="বোর্ড ছোট করুন · minimize the board">
          {mode === 'min' ? '▣ খুলুন · Restore' : '▁ ছোট · Minimize'}
        </button>
      </div>
    </div>
  );
}
