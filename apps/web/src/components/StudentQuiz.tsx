import { useEffect, useState } from 'react';
import { fetchActiveQuiz, submitAnswer, type ActiveQuiz } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';

const NAME_KEY = 'vclass.student-name';

/** The student's quiz/exam card. It appears only when the teacher has published a paper. */
export function StudentQuiz({ hasRelay }: { hasRelay: boolean }) {
  const [quiz, setQuiz] = useState<ActiveQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(NAME_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!hasRelay || !online) return;
    let cancelled = false;
    const read = () => {
      void fetchActiveQuiz()
        .then((next) => {
          if (cancelled) return;
          setQuiz((current) => {
            if (current?.id !== next?.id) {
              setAnswers({});
              setSubmitted(null);
            }
            return next;
          });
        })
        .catch(() => {});
    };
    read();
    const timer = window.setInterval(read, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hasRelay, online]);

  const send = async () => {
    if (!quiz) return;
    const clean = name.trim();
    if (!clean) {
      setNote('নাম লিখুন · enter your name');
      return;
    }
    if (Object.keys(answers).length !== quiz.questions.length) {
      setNote('সব প্রশ্নের উত্তর দিন · answer every question');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      localStorage.setItem(NAME_KEY, clean);
      for (const question of quiz.questions) {
        await submitAnswer(clean, question.id, answers[question.id]);
      }
      setSubmitted(quiz.id);
      setNote('জমা হয়েছে · submitted');
    } catch (err) {
      setNote(`জমা হয়নি · could not submit: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!hasRelay || !online || !quiz) return null;

  return (
    <section className="student-quiz" aria-label="Class assessment">
      <header>
        <strong>{quiz.title}</strong>
        <span>{quiz.mode === 'exam' ? 'পরীক্ষা · exam' : 'কুইজ · quiz'}</span>
      </header>
      {submitted === quiz.id ? (
        <p className="student-quiz-done">✓ উত্তর জমা হয়েছে · answers submitted</p>
      ) : (
        <>
          <label className="student-quiz-name">
            <span>আপনার নাম · your name</span>
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} />
          </label>
          {quiz.questions.map((question, index) => (
            <fieldset key={question.id}>
              <legend>
                {index + 1}. {question.prompt}
              </legend>
              {question.options.map((option, choice) => (
                <label key={choice} className={answers[question.id] === choice ? 'chosen' : ''}>
                  <input
                    type="radio"
                    name={`q-${question.id}`}
                    checked={answers[question.id] === choice}
                    onChange={() => setAnswers((current) => ({ ...current, [question.id]: choice }))}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>
          ))}
          <button type="button" className="primary" onClick={() => void send()} disabled={busy}>
            {busy ? '…' : 'জমা দিন · submit'}
          </button>
        </>
      )}
      {note && <small>{note}</small>}
    </section>
  );
}
