import { useEffect, useState } from 'react';
import { closeQuiz, fetchResults, gatewayAvailable, publishQuiz, scoreSheet, scoreSheetCsv, type ActiveQuiz, type NewQuestion, type QuizResults } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';

/** Teacher-side quiz/exam authoring for the online gateway. Local-only classes still use the board. */
export function AssessmentPanel() {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [gateway, setGateway] = useState(false);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'quiz' | 'exam'>('quiz');
  const [durationMin, setDurationMin] = useState('0');
  const [questions, setQuestions] = useState<NewQuestion[]>([]);
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correct, setCorrect] = useState(0);
  const [active, setActive] = useState<ActiveQuiz | null>(null);
  const [results, setResults] = useState<QuizResults | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!online || !gateway) {
      setGateway(false);
      return;
    }
    let cancelled = false;
    void gatewayAvailable().then((ok) => {
      if (!cancelled) setGateway(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [online]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const read = () => {
      void fetchResults()
        .then((next) => {
          if (!cancelled) setResults(next);
        })
        .catch(() => {});
    };
    read();
    const timer = window.setInterval(read, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [active]);

  const add = () => {
    const clean = options.map((option) => option.trim());
    if (!prompt.trim() || clean.filter(Boolean).length < 2) {
      setNote('প্রশ্ন ও অন্তত দুটি উত্তর দিন · enter a question and at least two options');
      return;
    }
    const kept = clean.filter(Boolean);
    let answer = 0;
    for (let i = 0; i < correct; i += 1) if (clean[i]) answer += 1;
    setQuestions((current) => [...current, { prompt: prompt.trim(), options: kept, answer: Math.min(answer, kept.length - 1) }]);
    setPrompt('');
    setOptions(['', '', '', '']);
    setCorrect(0);
    setNote('');
  };

  const publish = async () => {
    if (!title.trim() || questions.length === 0) {
      setNote('শিরোনাম ও অন্তত একটি প্রশ্ন দিন · add a title and at least one question');
      return;
    }
    const minutes = Number(durationMin);
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 360) {
      setNote('সময় ০–৩৬০ মিনিট দিন · duration must be 0–360 minutes');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      const quiz = await publishQuiz({ title: title.trim(), mode, questions, durationSec: Math.round(minutes * 60) });
      setActive(quiz);
      setResults(null);
      setNote(`${quiz.questions.length} প্রশ্ন প্রকাশিত · published`);
    } catch (err) {
      setNote(`প্রকাশ করা যায়নি · could not publish: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      await closeQuiz();
      setActive(null);
      setResults(null);
      setNote('পরীক্ষা বন্ধ · assessment closed');
    } catch (err) {
      setNote(`বন্ধ করা যায়নি · could not close: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!online) {
    return (
      <section className="card assessment-card">
        <h3>কুইজ ও পরীক্ষা · quiz & exam</h3>
        <small>
          অনলাইন gateway চালু করলে এখান থেকে MCQ/পরীক্ষা প্রকাশ করা যাবে। · Start the online gateway to publish
          a quiz or exam here. LAN-only classes use the board.
        </small>
      </section>
    );
  }

  return (
    <section className="card assessment-card">
      <h3>কুইজ ও পরীক্ষা · quiz & exam</h3>
      {active ? (
        <>
          <div className="assessment-live">
            <strong>{active.title}</strong>
            <span>{active.mode === 'exam' ? 'পরীক্ষা · exam' : 'কুইজ · quiz'} · {active.questions.length} প্রশ্ন</span>
          </div>
          {results && (
            <div className="assessment-results">
              <div>
                {results.correct}/{results.total} সঠিক · correct · {results.questions} প্রশ্ন
              </div>
              {(() => {
                const sheet = scoreSheet(results);
                if (sheet.length === 0) return null;
                return (
                  <div className="assessment-sheet">
                    <table>
                      <thead>
                        <tr>
                          <th>ছাত্র · student</th>
                          <th>নম্বর · score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sheet.map((row) => (
                          <tr key={row.student}>
                            <td>{row.student}</td>
                            <td>
                              {row.correct}/{row.total}
                              {row.answered < row.total && <em> ({row.answered} উত্তর)</em>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <button
                      type="button"
                      onClick={() => {
                        const csv = scoreSheetCsv(sheet, active.title);
                        const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
                        const link = document.createElement('a');
                        link.href = href;
                        link.download = 'marks.csv';
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                        URL.revokeObjectURL(href);
                      }}
                    >
                      নম্বরপত্র CSV · marks CSV
                    </button>
                  </div>
                );
              })()}
              {results.answers.slice(-8).map((answer, index) => (
                <div key={`${answer.student}-${answer.question}-${index}`} className={answer.correct ? 'ok' : 'bad'}>
                  {answer.student} · {answer.correct ? '✓' : '✗'} {answer.question.slice(0, 18)}
                </div>
              ))}
            </div>
          )}
          <button type="button" onClick={() => void stop()} disabled={busy}>
            পরীক্ষা বন্ধ · close assessment
          </button>
        </>
      ) : (
        <>
          <label>
            <span>শিরোনাম · title</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} />
          </label>
          <div className="seg">
            <button className={mode === 'quiz' ? 'on' : ''} onClick={() => setMode('quiz')}>কুইজ · quiz</button>
            <button className={mode === 'exam' ? 'on' : ''} onClick={() => setMode('exam')}>পরীক্ষা · exam</button>
          </div>
          <label>
            <span>সময় (মিনিট, ০ = নেই) · time limit (minutes, 0 = none)</span>
            <input
              type="number"
              min={0}
              max={360}
              value={durationMin}
              onChange={(event) => setDurationMin(event.target.value)}
            />
          </label>
          <label>
            <span>প্রশ্ন · question</span>
            <input value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={500} />
          </label>
          {options.map((option, index) => (
            <label key={index} className="assessment-option">
              <input
                type="radio"
                name="assessment-correct"
                checked={correct === index}
                onChange={() => setCorrect(index)}
                aria-label={`correct option ${index + 1}`}
              />
              <input
                value={option}
                onChange={(event) => setOptions((current) => current.map((value, i) => (i === index ? event.target.value : value)))}
                placeholder={`${index + 1}. উত্তর · option`}
                maxLength={240}
              />
            </label>
          ))}
          <button type="button" onClick={add}>প্রশ্ন যোগ করুন · add question</button>
          {questions.length > 0 && (
            <ol className="assessment-list">
              {questions.map((question, index) => (
                <li key={`${question.prompt}-${index}`}>
                  {question.prompt} <small>({question.options.length})</small>
                </li>
              ))}
            </ol>
          )}
          <button type="button" className="primary" onClick={() => void publish()} disabled={busy}>
            {busy ? '…' : 'প্রকাশ করুন · publish'}
          </button>
        </>
      )}
      {note && <small className="assessment-note">{note}</small>}
    </section>
  );
}
