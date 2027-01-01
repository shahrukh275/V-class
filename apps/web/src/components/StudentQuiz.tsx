import { useEffect, useRef, useState } from 'react';
import { fetchActiveQuiz, remainingSeconds, submitAnswer, type ActiveQuiz } from '../assessment';
import { announce, type ClassState } from '../engine/notify';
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
  const [cameraOn, setCameraOn] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const cameraRef = useRef<MediaStream | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  const stopCamera = () => {
    cameraRef.current?.getTracks().forEach((track) => track.stop());
    cameraRef.current = null;
    if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
    setCameraOn(false);
    window.dispatchEvent(new CustomEvent('vclass:exam-camera', { detail: false }));
  };

  useEffect(() => {
    if (cameraOn && cameraVideoRef.current && cameraRef.current) {
      cameraVideoRef.current.srcObject = cameraRef.current;
      void cameraVideoRef.current.play().catch(() => {});
    }
  }, [cameraOn]);

  useEffect(() => {
    setNow(Date.now());
    if (!quiz?.durationSec) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [quiz?.id, quiz?.durationSec]);

  useEffect(() => stopCamera, []);

  useEffect(() => {
    if (quiz?.mode !== 'exam') stopCamera();
  }, [quiz?.mode]);

  const startCamera = async () => {
    setNote('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 20 } },
        audio: false,
      });
      cameraRef.current = stream;
      setCameraOn(true);
      window.dispatchEvent(new CustomEvent('vclass:exam-camera', { detail: true }));
    } catch (err) {
      setNote(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'পরীক্ষার জন্য ক্যামেরার অনুমতি দিন · allow the camera for this exam'
          : `ক্যামেরা খোলা যায়নি · the exam camera could not be opened (${err instanceof Error ? err.message : 'unknown'})`,
      );
      stopCamera();
    }
  };

  useEffect(() => {
    if (!hasRelay || !online) return;
    let cancelled = false;
    let seen: ClassState | null = null;
    const read = () => {
      void fetchActiveQuiz()
        .then((next) => {
          if (cancelled) return;
          // a quiz that opens while the student is looking at the board is the one thing a student misses
          announce(seen, {
            quizId: next?.id ?? null,
            quizTitle: next?.title ?? null,
            quizMode: next?.mode ?? null,
          });
          seen = { quizId: next?.id ?? null, quizTitle: next?.title ?? null, quizMode: next?.mode ?? null };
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
    const left = remainingSeconds(quiz, now);
    if (left === 0) {
      setNote('সময় শেষ · time is over');
      return;
    }
    const clean = name.trim();
    if (!clean) {
      setNote('নাম লিখুন · enter your name');
      return;
    }
    if (Object.keys(answers).length !== quiz.questions.length) {
      setNote('সব প্রশ্নের উত্তর দিন · answer every question');
      return;
    }
    if (quiz.mode === 'exam' && !cameraOn) {
      setNote('পরীক্ষায় ক্যামেরা চালু করা বাধ্যতামূলক · the camera must be on during an exam');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      localStorage.setItem(NAME_KEY, clean);
      for (const question of quiz.questions) {
        await submitAnswer(clean, question.id, answers[question.id], quiz.mode === 'exam' && cameraOn);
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
  const left = remainingSeconds(quiz, now);

  return (
    <section className="student-quiz" aria-label="Class assessment">
      <header>
        <strong>{quiz.title}</strong>
        <span>{quiz.mode === 'exam' ? 'পরীক্ষা · exam' : 'কুইজ · quiz'}</span>
        {left !== null && (
          <span className={left === 0 ? 'quiz-timer over' : 'quiz-timer'}>
            {left === 0 ? 'সময় শেষ · time is over' : `⏱ ${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`}
          </span>
        )}
      </header>
      {quiz.mode === 'exam' && (
        <div className="exam-camera">
          {cameraOn ? (
            <>
              <video ref={cameraVideoRef} muted playsInline autoPlay aria-label="Exam camera" />
              <small>ক্যামেরা চালু আছে · exam camera is on</small>
            </>
          ) : (
            <button type="button" className="primary" onClick={() => void startCamera()}>
              📷 পরীক্ষার ক্যামেরা চালু করুন · start exam camera
            </button>
          )}
        </div>
      )}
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
          <button
            type="button"
            className="primary"
            onClick={() => void send()}
            disabled={busy || left === 0 || (quiz.mode === 'exam' && !cameraOn)}
          >
            {busy ? '…' : 'জমা দিন · submit'}
          </button>
        </>
      )}
      {note && <small>{note}</small>}
    </section>
  );
}
