import { useCallback, useEffect, useState } from 'react';
import { marksAvailable } from '../assessment';
import {
  DEFAULT_RUBRIC,
  downloadMarkSheetCsv,
  fetchMarkSheet,
  passMark,
  sanitiseRubric,
  saveRubric,
  weightedTotal,
  type MarkSheet,
  type Rubric,
} from '../marks';
import { onRelayConfigChange, readRelayConfig } from '../relay';

const ROLL_LABEL: Record<string, string> = {
  present: 'উপস্থিত · present',
  absent: 'অনুপস্থিত · absent',
  unknown: 'রোলে নেই · not on the roll',
};

/**
 * The subject mark sheet: it derives one row per name from the register, the homework book and the
 * live quiz, weighed by a rubric the teacher sets. There is no score without a rubric, and the name is
 * the student's own word — the CSV is the record a school keeps.
 */
export function MarkSheetPanel() {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [available, setAvailable] = useState(false);
  const [sheet, setSheet] = useState<MarkSheet | null>(null);
  const [missing, setMissing] = useState(false);
  const [rubric, setRubric] = useState<Rubric>(DEFAULT_RUBRIC);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!online) {
      setAvailable(false);
      return;
    }
    let cancelled = false;
    void marksAvailable().then((ok) => {
      if (cancelled) return;
      setAvailable(ok);
      if (!ok) setSheet(null);
    });
    return () => {
      cancelled = true;
    };
  }, [online]);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchMarkSheet();
      setMissing(next === null);
      setSheet(next);
      if (next) setRubric(next.rubric);
    } catch {
      // a failed refresh keeps the last sheet on screen
    }
  }, []);

  useEffect(() => {
    if (!available) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(timer);
  }, [available, refresh]);

  if (!online) {
    return (
      <section className="card marks-card">
        <h3>নম্বরপত্র · mark sheet</h3>
        <small>
          রিলে চালু করলে হাজিরা, বাড়ির কাজ ও কুইজ থেকে নম্বরপত্র তৈরি হবে। · Start a relay (LAN server or
          gateway) and the sheet is derived from the register, the homework book and the quizzes.
        </small>
      </section>
    );
  }

  if (!available) return null;

  const rows = sheet?.rows ?? [];
  const preview = (row: MarkSheet['rows'][number]) => (sheet ? weightedTotal(row, rubric) : row.total);
  const average = (() => {
    const marks = rows.map((row) => preview(row)).filter((value): value is number => value !== null);
    if (!marks.length) return null;
    return Math.round(marks.reduce((sum, value) => sum + value, 0) / marks.length);
  })();

  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setNote('');
    try {
      await work();
      setNote(done);
    } catch (err) {
      setNote(`হয়নি · failed: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  if (missing) {
    return (
      <section className="card marks-card">
        <h3>নম্বরপত্র · mark sheet</h3>
        <small>
          এই সার্ভার নম্বরপত্র দেয় না — হাজিরা, বাড়ির কাজ ও কুইজ আলাদা খাতায় থাকবে। · This server does not
          answer the mark sheet yet; the register, the homework book and the quizzes stay separate.
        </small>
      </section>
    );
  }

  return (
    <section className="card marks-card">
      <h3>নম্বরপত্র · mark sheet</h3>
      <small>
        হাজিরা, বাড়ির কাজ ও কুইজ মিলিয়ে একটি নম্বরপত্র। নাম ছাত্র নিজে লেখে, তাই এটি শ্রেণির খাতা — স্কুলের
        সার্টিফিকেট নয়। · One sheet from the register, the homework book and the live quiz. The name is the
        student's own word, so this is a class record, not a school transcript.
      </small>

      <div className="row marks-rubric">
        <label>
          কুইজ · quiz
          <input
            type="number"
            min={0}
            max={100}
            value={rubric.quizWeight}
            aria-label="Quiz weight"
            onChange={(e) => setRubric((old) => ({ ...old, quizWeight: sanitiseRubric({ ...old, quizWeight: Number(e.target.value) }).quizWeight }))}
          />
        </label>
        <label>
          বাড়ির কাজ · homework
          <input
            type="number"
            min={0}
            max={100}
            value={rubric.homeworkWeight}
            aria-label="Homework weight"
            onChange={(e) => setRubric((old) => ({ ...old, homeworkWeight: sanitiseRubric({ ...old, homeworkWeight: Number(e.target.value) }).homeworkWeight }))}
          />
        </label>
        <label>
          পাস নম্বর · pass
          <input
            type="number"
            min={0}
            max={100}
            value={rubric.passPercent}
            aria-label="Pass percent"
            onChange={(e) => setRubric((old) => ({ ...old, passPercent: sanitiseRubric({ ...old, passPercent: Number(e.target.value) }).passPercent }))}
          />
        </label>
      </div>

      <div className="row">
        <button
          className="primary"
          disabled={busy}
          onClick={() => void act(async () => {
            const next = await saveRubric(rubric);
            setSheet(next);
            setRubric(next.rubric);
          }, 'সংরক্ষিত · rubric saved')}
        >
          রুব্রিক সংরক্ষণ · Save rubric
        </button>
        <button className="secondary" disabled={busy} onClick={() => void act(refresh, 'হালনাগাদ · refreshed')}>
          হালনাগাদ · Refresh
        </button>
        <button
          className="secondary"
          disabled={busy || !rows.length}
          onClick={() => void act(downloadMarkSheetCsv, 'CSV নামানো হলো · CSV downloaded')}
        >
          CSV
        </button>
      </div>

      <small className="marks-summary">
        {sheet
          ? `রোলে ${sheet.class.students}, উপস্থিত ${sheet.class.present} · ${sheet.class.students} on the sheet, ${sheet.class.present} present` +
            (sheet.quiz.questions ? ` · কুইজ: ${sheet.quiz.title} (${sheet.quiz.questions} প্রশ্নে)` : ' · কোনো কুইজ নেই · no live quiz') +
            ` · বাড়ির কাজ ${sheet.homework.of}টি · ${sheet.homework.of} assignment(s)` +
            (average === null ? '' : ` · গড় · average ${average}%`)
          : 'নম্বরপত্র তৈরি হচ্ছে… · building the sheet…'}
      </small>

      {note && <div className={note.includes('failed') || note.includes('হয়নি') ? 'result bad' : 'result ok'}>{note}</div>}

      {rows.length > 0 && (
        <div className="marks-table-wrap">
          <table className="marks-table">
            <thead>
              <tr>
                <th>ছাত্র · student</th>
                <th>হাজিরা · roll</th>
                <th>কুইজ · quiz</th>
                <th>বাড়ির কাজ · homework</th>
                <th>নম্বর · mark</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const total = preview(row);
                const pass = passMark(total, rubric);
                return (
                  <tr key={row.student} className={pass ? 'marks-pass' : 'marks-fail'}>
                    <td>{row.student}</td>
                    <td>{ROLL_LABEL[row.roll] ?? row.roll}</td>
                    <td>
                      {row.quiz.percent === null
                        ? '—'
                        : `${row.quiz.correct}/${row.quiz.of} · ${row.quiz.percent}%`}
                    </td>
                    <td>
                      {row.homework.percent === null
                        ? '—'
                        : `${row.homework.ticked}/${row.homework.of} · ${row.homework.percent}%`}
                    </td>
                    <td>
                      {total === null ? '—' : `${total}%`} {total === null ? '' : pass ? '✓' : '✗'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
