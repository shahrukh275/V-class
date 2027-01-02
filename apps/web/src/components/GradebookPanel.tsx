import { useCallback, useEffect, useState } from 'react';
import { buildGradebook, classAverage, gradebookCsv, gradebookInputFromMarks, type GradebookRow } from '../gradebook';
import { fetchMarkSheet } from '../marks';
import { loadRoster, type Roster } from '../roster';
import { saveBlob } from '../save-file';

/**
 * One row per student for the whole subject (ADR-118): the roll, the register, the quiz and the homework in one
 * place. It joins on the roll, so two students who share a name stay two rows. With no gateway it still shows the
 * roll and says honestly that there are no marks to add yet.
 */
export function GradebookPanel({ room }: { room: string }) {
  const [roster, setRoster] = useState<Roster | null>(() => loadRoster(room));
  const [rows, setRows] = useState<GradebookRow[]>([]);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    const book = loadRoster(room);
    setRoster(book);
    if (!book) {
      setRows([]);
      setNote('আগে রোল বানান · make the class roll first');
      return;
    }
    const sheet = await fetchMarkSheet().catch(() => null);
    if (!sheet) {
      setRows(buildGradebook(book));
      setNote('মার্ক শিট পাওয়া যায়নি · no mark sheet yet (board and roll only)');
      return;
    }
    setRows(buildGradebook(book, gradebookInputFromMarks(sheet)));
    setNote('');
  }, [room]);

  useEffect(() => {
    void load();
  }, [load]);

  const download = () => {
    if (rows.length === 0) return;
    const blob = new Blob([gradebookCsv(rows)], { type: 'text/csv;charset=utf-8' });
    void saveBlob(blob, `gradebook-${room}.csv`);
    setNote('গ্রেডবুক নামানো হয়েছে · gradebook downloaded');
  };

  const average = classAverage(rows);

  return (
    <section className="panel gradebook" aria-label="ফলাফল · Gradebook">
      <header className="panel-head">
        <span>📊 ফলাফল · Gradebook</span>
        {average !== null && <span className="page-count">শ্রেণি গড় · class {average}%</span>}
      </header>

      {rows.length > 0 ? (
        <table className="gradebook-table">
          <thead>
            <tr>
              <th>রোল</th>
              <th>নাম</th>
              <th>উপস্থিতি</th>
              <th>কুইজ</th>
              <th>হোমওয়ার্ক</th>
              <th>সর্বমোট</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="gradebook-roll">{row.roll}</td>
                <td className="gradebook-name">{row.name}</td>
                <td>{row.present}/{row.present + row.absent || 0}</td>
                <td>{row.quizPercent === null ? '—' : `${row.quizPercent}%`}</td>
                <td>{row.homeworkOf ? `${row.homeworkDone}/${row.homeworkOf}` : '—'}</td>
                <td className={row.overallPercent === null ? '' : 'gradebook-total'}>
                  {row.overallPercent === null ? '—' : `${row.overallPercent}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="hint">{roster ? 'কোনো ছাত্র নেই · the roll is empty' : 'রোল নেই · no roll yet'}</p>
      )}

      <div className="manip-row">
        <button type="button" className="chip" onClick={() => void load()}>
          ↻ নতুন করে পড়ো · Refresh
        </button>
        {rows.length > 0 && (
          <button type="button" className="chip" onClick={download}>
            ⬇ CSV
          </button>
        )}
      </div>

      {note && <p className="status">{note}</p>}
      <p className="hint">
        এটা ক্লাসের হিসাবের খাতা · this is the class&apos;s bookkeeping — the roll is a join code, not an identity
      </p>
    </section>
  );
}
