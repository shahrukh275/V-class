import type { ReactNode } from 'react';
import { BookSearch } from './BookSearch';
import type { Classroom } from '../engine/classroom';
import { TEMPLATES } from '../engine/templates';
import type { FigureKind, ShapeKind } from '../engine/types';

type BoardMode = 'normal' | 'focus' | 'min';

const SHAPES: Array<{ shape: ShapeKind; bn: string; en: string }> = [
  { shape: 'line', bn: 'রেখা', en: 'Line' },
  { shape: 'arrow', bn: 'তীর', en: 'Arrow' },
  { shape: 'numberline', bn: 'সংখ্যারেখা', en: 'Number line' },
  { shape: 'protractor', bn: 'প্রোট্রাক্টর', en: 'Protractor' },
  { shape: 'ruler', bn: 'স্কেল', en: 'Ruler' },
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

function closeMenu(event: React.MouseEvent<HTMLElement>) {
  const details = event.currentTarget.closest('details');
  if (details) details.open = false;
}

function Menu({ label, icon, children, className = '' }: { label: string; icon?: string; children: ReactNode; className?: string }) {
  return (
    <details className={`board-menu ${className}`}>
      <summary aria-label={label} title={label}>
        {icon && <span className="board-menu-icon" aria-hidden="true">{icon}</span>}
        <span className="board-menu-title">{label}</span>
      </summary>
      <div className="board-menu-pop">{children}</div>
    </details>
  );
}

function Item({ onClick, active, title, children }: { onClick: () => void; active?: boolean; title?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      className={active ? 'on' : ''}
      title={title}
      onClick={(event) => {
        onClick();
        closeMenu(event);
      }}
    >
      {children}
    </button>
  );
}

/**
 * The menu above the board. It is deliberately one bar with named categories: the teacher can reach
 * history, the duster, every geometry tool, the writing mode and the book without scanning a wall of
 * buttons, and nothing here is repeated in the header or the dock below the board.
 */
export function BoardToolbar({
  classroom,
  onBookFile,
  bookBusy,
  onTimer,
}: {
  classroom: Classroom;
  mode?: BoardMode;
  onFocus?: () => void;
  onMinimize?: () => void;
  onBookFile?: (file: File) => void;
  bookBusy?: string;
  onTimer?: () => void;
}) {
  const at = classroom.writeAt;
  const book = classroom.book;
  const tool = classroom.tool;

  return (
    <div className="board-toolbar" role="toolbar" aria-label="বোর্ড মেনু · Board menu">
      <div className="board-toolbar-history">
        <button type="button" className="board-quick" onClick={() => classroom.apply({ kind: 'UNDO' })} title="আনডু · undo the last board change">
          ↶ <span>Undo</span>
        </button>
        <button type="button" className="board-quick" onClick={() => classroom.apply({ kind: 'REDO' })} title="রিডু · redo the last undone change">
          ↷ <span>Redo</span>
        </button>
        <button
          type="button"
          className={`board-quick${tool === 'duster' ? ' on' : ''}`}
          onClick={() => classroom.setTool(tool === 'duster' ? 'select' : 'duster')}
          title="ডাস্টার · rub out a stroke or block"
        >
          ⌫ <span>Duster</span>
        </button>
        <button
          type="button"
          className={`board-quick${tool === 'chalk' ? ' on' : ''}`}
          onClick={() => classroom.setTool(tool === 'chalk' ? 'select' : 'chalk')}
          title="চক · write free-hand"
        >
          ✎ <span>Pen</span>
        </button>
        <button
          type="button"
          className={`board-quick${tool === 'highlighter' ? ' on' : ''}`}
          onClick={() => classroom.setTool(tool === 'highlighter' ? 'select' : 'highlighter')}
          title="হাইলাইটার · mark a line without hiding it"
        >
          ▮ <span>Highlight</span>
        </button>
        <button
          type="button"
          className={`board-quick${classroom.snapShapes ? ' on' : ''}`}
          onClick={() => classroom.setSnapShapes(!classroom.snapShapes)}
          title="আকৃতি · straighten a hand-drawn line, ring, box or triangle (one undo gives the chalk back)"
        >
          ◻ <span>Shape</span>
        </button>
        <button
          type="button"
          className={`board-quick${tool === 'laser' ? ' on' : ''}`}
          onClick={() => classroom.setTool(tool === 'laser' ? 'select' : 'laser')}
          title="লেজার পয়েন্টার · point at the board; nothing is saved"
        >
          ⊙ <span>Laser</span>
        </button>
      </div>

      <Menu label="টুল · Tools" icon="⚙">
        {(
          [
            ['select', 'নির্বাচন · Select'],
            ['pan', 'হাত · Pan'],
            ['note', 'নোট · Note'],
            ['highlighter', 'হাইলাইটার · Highlighter'],
            ['laser', 'লেজার · Laser pointer'],
          ] as const
        ).map(([value, text]) => (
          <Item key={value} active={tool === value} onClick={() => classroom.setTool(value)} title={text}>
            {text}
          </Item>
        ))}
        <span className="board-menu-sep" />
        <Item onClick={() => classroom.apply({ kind: 'ERASE_LAST_LINE' })}>শেষ লাইন মুছো · Erase last line</Item>
        <Item onClick={() => classroom.clearBoard()}>বোর্ড মুছো · Clear board</Item>
        {onTimer && (
          <>
            <span className="board-menu-sep" />
            <Item onClick={onTimer}>⏱ ক্লাস টাইমার · Class timer</Item>
          </>
        )}
      </Menu>

      <Menu label="জ্যামিতি · Geometry" icon="📐" className="board-menu-wide">
        <span className="board-menu-label">রেখা ও চিহ্ন · lines</span>
        <div className="board-menu-grid">
          {SHAPES.map((entry) => (
            <Item key={entry.shape} onClick={() => classroom.drawShape(entry.shape, `${entry.bn} · ${entry.en}`)} title={`${entry.bn} আঁকো · draw a ${entry.en.toLowerCase()}`}>
              {entry.bn} <small>{entry.en}</small>
            </Item>
          ))}
        </div>
        <span className="board-menu-label">আকার · figures</span>
        <div className="board-menu-grid">
          {FIGURES.map((entry) => (
            <Item key={entry.kind} onClick={() => classroom.drawFigure(entry.kind, entry.sizes, 'cm')} title={`${entry.bn} আঁকো · draw a ${entry.en.toLowerCase()}`}>
              {entry.bn} <small>{entry.en}</small>
            </Item>
          ))}
          <Item onClick={() => classroom.addTable(3, 3)} title="টেবিল আঁকো · draw a movable 3×3 table">
            টেবিল <small>Table</small>
          </Item>
        </div>
      </Menu>

      <Menu label={book ? `নথি ${book.page + 1}/${book.pages.length} · Document` : 'নথি · Document'} icon="📄">
        {onBookFile && (
          <label className="board-book-import" title="PDF, DOCX বা PPTX বোর্ডের মাঝখানে খুলুন · open a PDF, DOCX or PPTX in the middle of the board">
            {bookBusy || '📄 PDF · DOCX · PPTX খুলুন'}
            <input
              type="file"
              accept={
                typeof window !== 'undefined' && window.VClassHost
                  ? '*/*'
                  : 'application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.pptx,.docx'
              }
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onBookFile(file);
                e.target.value = '';
                const details = e.currentTarget.closest('details');
                if (details) details.open = false;
              }}
            />
          </label>
        )}
        <span className="board-menu-label">বন্ধ ইন্টারনেটে পড়া হয় · reads offline</span>
        {book && (
          <>
            <Item onClick={() => classroom.bookPrev()}>◀ আগের পাতা · Previous</Item>
            <Item onClick={() => classroom.bookNext()}>পরের পাতা · Next ▶</Item>
          </>
        )}
      </Menu>

      <Menu label={classroom.dictationMode ? 'লেখা · Writing on' : 'আলোচনা · Discussing'} icon="✎">
        <Item active={classroom.dictationMode} onClick={() => classroom.apply({ kind: 'WRITE_MODE' })} title="Voice writing on: what you say is written on the board">
          লেখা চালু · Write mode
        </Item>
        <Item active={!classroom.dictationMode} onClick={() => classroom.apply({ kind: 'DISCUSSION' })} title="Discussion: writing stops, what you say is not written">
          আলোচনা · Discussion
        </Item>
        <span className="board-menu-sep" />
        <Item onClick={() => classroom.apply({ kind: 'WRITING_START' })}>শুরু · Start</Item>
        <Item onClick={() => classroom.apply({ kind: 'WRITING_CONTINUE' })}>চালাও · Continue</Item>
        <Item onClick={() => classroom.apply({ kind: 'WRITING_PAUSE' })}>থামি · Pause</Item>
        <Item onClick={() => classroom.apply({ kind: 'WRITING_RESUME' })}>আবার · Resume</Item>
        <Item onClick={() => classroom.apply({ kind: 'WRITING_STOP' })}>শেষ · Finish</Item>
      </Menu>

      <button
        type="button"
        className={`board-write-here${classroom.placingWriteAt ? ' on' : ''}`}
        onClick={() => (classroom.placingWriteAt ? classroom.cancelWriteHere() : classroom.beginWriteHere())}
        title="বোর্ডে যেখানে চাপবেন, পরের লেখা সেখানেই বসবে · the next dictated block starts where you tap"
        aria-label={classroom.placingWriteAt ? 'বাতিল · cancel write here' : 'এখানে লিখব · write here'}
      >
        <span className="board-write-here-label">
          {classroom.placingWriteAt ? '✕ বাতিল · Cancel' : '✎ এখানে লিখব · Write here'}
        </span>
        {at && !classroom.placingWriteAt && <small> {Math.round(at.x)},{Math.round(at.y)}</small>}
      </button>
      {at && (
        <button type="button" className="board-icon" onClick={() => classroom.clearWriteHere()} title="লেখার জায়গা মুছুন · clear the write point">
          ✕
        </button>
      )}

      <Menu label="বোর্ড · Board" icon="▦">
        <Item onClick={() => classroom.cycleBoardTheme()}>বোর্ডের রং · Board colour</Item>
        <Item onClick={() => classroom.cycleWallpaper()}>পেছনের নকশা · Wallpaper</Item>
        <Item onClick={() => classroom.apply({ kind: 'FIT_BOARD' })}>এক পাতায় · Fit all</Item>
      </Menu>

      <Menu label="টেমপ্লেট · Templates" icon="⊞" className="board-menu-wide">
        <span className="board-menu-label">শুরু করার খাতা · ready-made sheets</span>
        <div className="board-menu-grid">
          {TEMPLATES.map((template) => (
            <Item
              key={template.id}
              onClick={() => classroom.applyTemplate(template.id)}
              title={template.description}
            >
              {template.bn} <small>{template.en}</small>
            </Item>
          ))}
        </div>
      </Menu>

      {book && (
        <Menu label={`বই ${book.page + 1}/${book.pages.length} · Book`} icon="▭" className="board-menu-book">
          <div className="board-book-row">
            <Item onClick={() => classroom.bookPrev()}>◀ আগের পাতা · Previous</Item>
            <Item onClick={() => classroom.bookNext()}>পরের পাতা · Next ▶</Item>
            <Item active={book.auto} onClick={() => classroom.toggleBookAuto()}>
              {book.auto ? '■ অটো বন্ধ · Stop auto' : '▶ অটো · Auto 5s'}
            </Item>
          </div>
          <BookSearch classroom={classroom} />
          <span className="board-menu-label">বইয়ের দিক · park the book</span>
          <div className="board-menu-grid">
            {(
              [
                ['left', '◀ বাঁ দিক · Left'],
                ['right', 'ডান দিক · Right ▶'],
                ['top', '▲ উপর · Top'],
                ['bottom', '▼ নিচ · Bottom'],
                ['center', '▣ মাঝখানে · Center'],
                ['free', 'মুক্ত · Free'],
              ] as const
            ).map(([dock, text]) => (
              <Item key={dock} active={book.dock === dock} onClick={() => classroom.dockBook(dock)} title={`বইটি ${text} দিকে রাখো · park the book ${dock}`}>
                {text}
              </Item>
            ))}
            <Item onClick={() => classroom.removeBook()}>✕ বই সরাও · Remove</Item>
          </div>
        </Menu>
      )}
    </div>
  );
}
