import { useState } from 'react';
import type { Classroom } from '../engine/classroom';
import type { BoardObject } from '../engine/types';
import { BOARD_WIDTH } from '../engine/types';

/**
 * The lesson's pages: a thumbnail per page, a tap to bring it onto the screen, and buttons to move a page
 * above its neighbour or to drop the seam again. A page is a break line on the tall board (ADR-110), so
 * nothing is rewritten — moving a page moves the objects of the two pages as one undo step.
 */
export function PageSorterPanel({ classroom }: { classroom?: Classroom }) {
  const [note, setNote] = useState('');
  const pages = classroom ? classroom.pages() : [];
  const current = classroom ? classroom.currentPage() : 0;
  const objects = classroom ? classroom.board.live() : [];

  const cut = () => {
    if (!classroom) return;
    const line = classroom.addPageBreak();
    setNote(line ? `পাতা কাটা হয়েছে y=${line} · page cut at y=${line}` : 'এই জায়গায় কাটা যাবে না · cannot cut here');
  };

  const up = (index: number) => {
    if (!classroom) return;
    const done = classroom.movePageUp(index);
    setNote(done ? 'পাতা উপরে উঠল · page moved up' : 'এই পাতাটা সরানো যাবে না · this page cannot move');
  };

  return (
    <section className="panel page-sorter" aria-label="পাতা · Pages">
      <header className="panel-head">
        <span>📑 পাতা · Pages</span>
        <button type="button" className="chip" onClick={cut} title="নিচে নতুন পাতা · new page below">
          ＋ পাতা · New page
        </button>
      </header>

      <p className="hint">
        মোট {pages.length} পাতা · {pages.length} page{pages.length === 1 ? '' : 's'} — থাম্বনেইলে চাপ দিলে বোর্ড সেই পাতায় যায়
      </p>

      <ol className="page-list">
        {pages.map((page) => {
          const inside = objects.filter((object) => object.geometry.y >= page.from && object.geometry.y < page.to);
          return (
            <li key={`${page.index}-${page.from}`} className={`page-row${page.index === current ? ' current' : ''}`}>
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
                <button type="button" className="chip" disabled={page.index === 0} onClick={() => up(page.index - 1)} title="উপরে তোলো · move up">
                  ↑
                </button>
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
