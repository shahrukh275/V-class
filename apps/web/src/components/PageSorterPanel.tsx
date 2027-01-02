import { useState } from 'react';
import { downloadBoardPages } from '../board-export';
import type { Classroom } from '../engine/classroom';
import type { BoardObject } from '../engine/types';
import { BOARD_WIDTH } from '../engine/types';

/**
 * The lesson's pages: a thumbnail per page, a tap to bring it onto the screen, drag a row onto another row to
 * put the page there, and buttons to move a page one step up, to throw it away, or to drop the seam again. A
 * page is a break line on the tall board (ADR-110), so nothing is rewritten — a move or a delete is one undo
 * step, and a page deleted by mistake comes back with one tap.
 */
export function PageSorterPanel({ classroom }: { classroom?: Classroom }) {
  const [note, setNote] = useState('');
  const [dragging, setDragging] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const pages = classroom ? classroom.pages() : [];
  const current = classroom ? classroom.currentPage() : 0;
  const objects = classroom ? classroom.board.live() : [];

  const cut = () => {
    if (!classroom) return;
    const line = classroom.addPageBreak();
    setNote(line ? `পাতা কাটা হয়েছে y=${line} · page cut at y=${line}` : 'এই জায়গায় কাটা যাবে না · cannot cut here');
  };

  const move = (from: number, to: number) => {
    if (!classroom || from === to) return;
    const done = classroom.movePage(from, to);
    setNote(
      done
        ? `পাতা ${from + 1} → ${to + 1} · page ${from + 1} moved to ${to + 1}`
        : 'পাতাটা সরানো যাবে না · this page cannot move',
    );
  };

  const saveEveryPage = async () => {
    const svg = document.querySelector<SVGSVGElement>('.board-svg');
    if (!classroom || !svg) return;
    const pages = classroom.pages();
    if (pages.length === 0) return;
    setNote('পাতাগুলো ছবি করে সেভ হচ্ছে… · saving each page as a picture…');
    try {
      const saved = await downloadBoardPages(svg, pages, classroom.snapshot().lang === 'bn');
      setNote(`প্রতি পাতা ছবি সেভ হয়েছে · ${saved} page picture${saved === 1 ? '' : 's'} saved, numbered`);
    } catch (e) {
      setNote(`ছবি করা যায়নি · the pictures failed: ${(e as Error).message}`);
    }
  };

  const remove = (index: number) => {
    if (!classroom) return;
    if (!globalThis.confirm?.(`পাতা ${index + 1} মুছে ফেলবেন? · delete page ${index + 1}?`)) return;
    const done = classroom.deletePage(index);
    setNote(done ? 'পাতা মুছে গেল · page removed' : 'এই পাতাটা মোছা যাবে না · cannot delete this page');
  };

  return (
    <section className="panel page-sorter" aria-label="পাতা · Pages">
      <header className="panel-head">
        <span>📑 পাতা · Pages</span>
        <button type="button" className="chip" onClick={cut} title="নিচে নতুন পাতা · new page below">
          ＋ পাতা · New page
        </button>
        <button type="button" className="chip" onClick={() => void saveEveryPage()} title="প্রতি পাতা আলাদা PNG, পাতা নম্বর সহ · each page as a named PNG">
          🖼 প্রতি পাতা PNG · Each page
        </button>
      </header>

      <p className="hint">
        মোট {pages.length} পাতা · {pages.length} page{pages.length === 1 ? '' : 's'} — থাম্বনেইলে চাপ দিলে বোর্ড সেই পাতায় যায়,
        এক সারি টেনে অন্য সারিতে ছাড়লে পাতা সেখানে যায়
      </p>

      <ol className="page-list">
        {pages.map((page) => {
          const inside = objects.filter((object) => object.geometry.y >= page.from && object.geometry.y < page.to);
          return (
            <li
              key={`${page.index}-${page.from}`}
              className={`page-row${page.index === current ? ' current' : ''}${hover === page.index ? ' drop' : ''}${
                dragging === page.index ? ' dragging' : ''
              }`}
              draggable
              onDragStart={(event) => {
                setDragging(page.index);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(page.index));
              }}
              onDragEnd={() => {
                setDragging(null);
                setHover(null);
              }}
              onDragOver={(event) => {
                if (dragging === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setHover(page.index);
              }}
              onDragLeave={() => setHover((at) => (at === page.index ? null : at))}
              onDrop={(event) => {
                event.preventDefault();
                const raw = Number(event.dataTransfer.getData('text/plain'));
                const from = Number.isInteger(raw) ? raw : dragging;
                setHover(null);
                setDragging(null);
                if (from === null) return;
                move(from, page.index);
              }}
            >
              <button
                type="button"
                className="page-thumb"
                onClick={() => classroom?.goToPage(page.index)}
                title={`পাতা ${page.index + 1} · page ${page.index + 1}`}
              >
                <Thumb objects={inside} from={page.from} to={page.to} />
                <span className="page-label">{page.index + 1}</span>
              </button>
              <div className="page-actions">
                <span className="page-count">{page.count} বস্তু</span>
                <button type="button" className="chip" disabled={page.index === 0} onClick={() => move(page.index, page.index - 1)} title="উপরে তোলো · move up">
                  ↑
                </button>
                <button type="button" className="chip" disabled={page.index === pages.length - 1} onClick={() => move(page.index, page.index + 1)} title="নিচে নামাও · move down">
                  ↓
                </button>
                {pages.length > 1 && (
                  <button type="button" className="chip" onClick={() => remove(page.index)} title="পাতাটা মুছো · delete this page">
                    🗑
                  </button>
                )}
                {page.index > 0 && (
                  <button
                    type="button"
                    className="chip"
                    onClick={() => classroom?.removePageBreak(page.index - 1)}
                    title="কাটা মুছো · remove seam"
                  >
                    ✕
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {pages.length <= 1 && <li className="hint">এখনো এক পাতা · one page so far</li>}
      </ol>

      {note && <p className="status">{note}</p>}
    </section>
  );
}

/** A page in miniature: every object is a box where the eye expects it, which is enough to tell pages apart. */
function Thumb({ objects, from, to }: { objects: BoardObject[]; from: number; to: number }) {
  const height = Math.max(120, to - from);
  return (
    <svg viewBox={`0 ${from} ${BOARD_WIDTH} ${height}`} preserveAspectRatio="xMidYMin meet" role="img" aria-hidden="true">
      <rect x={0} y={from} width={BOARD_WIDTH} height={height} fill="rgba(255,255,255,0.06)" />
      {objects.slice(0, 120).map((object) => (
        <rect
          key={object.id}
          x={object.geometry.x}
          y={object.geometry.y}
          width={Math.max(6, object.geometry.w)}
          height={Math.max(6, object.geometry.h)}
          fill="rgba(255,255,255,0.42)"
          rx={6}
        />
      ))}
    </svg>
  );
}
