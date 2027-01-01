import { useEffect, useMemo, useState } from 'react';
import type { Classroom } from '../engine/classroom';
import { bankCsv, essayLines, paperLines, parseBank, pickPaper, type BankQuestion } from '../engine/question-bank';
import { saveBlob } from '../save-file';

const KEY = 'vclass.bank.v1';

function load(): BankQuestion[] {
  try {
    return parseBank(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]'));
  } catch {
    return [];
  }
}

/**
 * The teacher's own question bank: a list typed or pasted here, kept in this browser, never uploaded. It
 * writes a paper (questions up to a marks target, deterministic) or an essay scaffold straight onto the
 * board as one undoable block, and the bank leaves as a CSV the teacher can open in a spreadsheet.
 */
export function QuestionBankPanel({ classroom }: { classroom?: Classroom }) {
  const [bank, setBank] = useState<BankQuestion[]>(() => load());
  const [draft, setDraft] = useState('');
  const [subject, setSubject] = useState('');
  const [marks, setMarks] = useState(10);
  const [topic, setTopic] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(bank));
    } catch {
      /* a full or blocked store is not a reason to lose the panel */
    }
  }, [bank]);

  const subjects = useMemo(() => [...new Set(bank.map((question) => question.subject).filter(Boolean))], [bank]);

  const addDraft = () => {
    const added = parseBank({ questions: [{ prompt: draft, subject, marks }] });
    if (added.length === 0) {
      setNote('প্রশ্ন লিখুন · type the question first');
      return;
    }
    setBank((current) => [...current, { ...added[0], id: `q-${Date.now()}` }]);
    setDraft('');
    setNote('');
  };

  const writePaper = () => {
    const paper = pickPaper(bank, { subject: subject || undefined, marks });
    if (paper.length === 0) {
      setNote('এই নম্বরে কোনো প্রশ্ন মেলে না · no question fits those marks');
      return;
    }
    if (!classroom) {
      setNote('বোর্ড পাওয়া যায়নি · the board is not open in this tab');
      return;
    }
    classroom.writeSheet(paperLines(paper, classroom.lang === 'en' ? 'en' : 'bn'));
    setNote(`${paper.length} প্রশ্ন বোর্ডে লেখা হল · ${paper.length} question(s) written to the board`);
  };

  const writeEssay = () => {
    if (!classroom) {
      setNote('বোর্ড পাওয়া যায়নি · the board is not open in this tab');
      return;
    }
    classroom.writeSheet(essayLines(topic, classroom.lang === 'en' ? 'en' : 'bn'));
    setNote('রচনার ছক বোর্ডে · the essay scaffold is on the board, in one undo');
  };

  const exportCsv = () => {
    if (bank.length === 0) return;
    void saveBlob(new Blob([bankCsv(bank)], { type: 'text/csv;charset=utf-8' }), 'vclass-question-bank.csv');
  };

  return (
    <section className="panel question-bank">
      <h3>প্রশ্ন-ব্যাংক · question bank</h3>
      <small>
        ব্যাংকটি এই ব্রাউজারেই থাকে, কোথাও যায় না। সংখ্যা না মিললে কোনো প্রশ্ন জোর করে বসানো হয় না। · The bank
        stays in this browser and nothing is uploaded. A question is never stretched to fit the marks.
      </small>

      <div className="bank-row">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="প্রশ্ন · question"
          aria-label="প্রশ্ন · question"
        />
      </div>
      <div className="bank-row">
        <input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          placeholder="বিষয় · subject"
          aria-label="বিষয় · subject"
          list="vclass-bank-subjects"
        />
        <datalist id="vclass-bank-subjects">
          {subjects.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <input
          type="number"
          min={1}
          max={100}
          value={marks}
          onChange={(event) => setMarks(Number(event.target.value))}
          aria-label="নম্বর · marks"
        />
        <button type="button" onClick={addDraft}>
          ➕ যোগ · add
        </button>
      </div>

      <div className="bank-row">
        <span className="bank-count">{bank.length} প্রশ্ন · {bank.length} question(s)</span>
        <button type="button" onClick={writePaper} disabled={bank.length === 0}>
          📝 কাগজ লেখো · write paper
        </button>
        <button type="button" onClick={exportCsv} disabled={bank.length === 0}>
          ⬇ CSV
        </button>
        <button type="button" onClick={() => setBank([])} disabled={bank.length === 0}>
          🧽 খালি করো · clear
        </button>
      </div>

      <div className="bank-row">
        <input
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          placeholder="রচনার বিষয় · essay topic"
          aria-label="রচনার বিষয় · essay topic"
        />
        <button type="button" onClick={writeEssay}>
          🧩 রচনার ছক · essay scaffold
        </button>
      </div>

      {note && <small className="bank-note">{note}</small>}
    </section>
  );
}
