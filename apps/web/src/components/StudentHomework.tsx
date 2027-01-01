import { useEffect, useRef, useState } from 'react';
import { fetchOpenAssignments, submitAnswer, type OpenAssignment } from '../homework';
import { STUDENT_NAME_KEY } from '../attendance';
import { onRelayConfigChange } from '../relay';
import { announce, type ClassState } from '../engine/notify';

/**
 * The student's half of the homework book. It appears only while the teacher has work set and open, so
 * a class that never sets homework sees nothing new. The name is the one the register remembers.
 */
export function StudentHomework({ hasRelay }: { hasRelay: boolean }) {
  const [items, setItems] = useState<OpenAssignment[]>([]);
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(STUDENT_NAME_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [text, setText] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const poll = useRef(0);

  useEffect(() => {
    if (!hasRelay) return;
    let cancelled = false;
    let seen: ClassState | null = null;
    const read = () => {
      void fetchOpenAssignments().then((list) => {
        if (cancelled || !list) return;
        // a task set during the lesson is announced once, not on every poll
        announce(seen, { homeworkIds: list.map((item) => item.id) });
        seen = { homeworkIds: list.map((item) => item.id) };
        setItems(list);
      });
    };
    read();
    poll.current = window.setInterval(read, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') read();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(poll.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [hasRelay]);

  useEffect(() => onRelayConfigChange(() => setItems([])), []);

  if (items.length === 0) return null;

  const submit = async (item: OpenAssignment) => {
    setBusy(true);
    setNote('');
    try {
      const result = await submitAnswer(item.id, name, text);
      try {
        localStorage.setItem(STUDENT_NAME_KEY, name.trim());
      } catch {
        // a browser with storage blocked still hands the answer in
      }
      setSent((prev) => ({ ...prev, [item.id]: true }));
      setText('');
      setActive(null);
      setNote(result.replaces ? 'আগের উত্তর বদলে দেওয়া হয়েছে · your earlier answer was replaced' : 'জমা হয়েছে · handed in');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown';
      setNote(
        message.includes('deadline')
          ? 'সময় শেষ · the deadline has passed'
          : message.includes('closed')
            ? 'কাজ বন্ধ · this assignment just closed'
            : `হয়নি · failed: ${message}`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="student-homework">
      <h3>বাড়ির কাজ · homework</h3>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" className="homework-open" onClick={() => setActive(active === item.id ? null : item.id)}>
              <strong>{item.title}</strong>
              <span>
                {item.dueAt > 0 ? `শেষ সময় · due ${new Date(item.dueAt).toLocaleString()}` : 'সময়সীমা নেই · no deadline'}
                {item.answers > 0 ? ` · ${item.answers} উত্তর জমা` : ''}
              </span>
            </button>
            {active === item.id && (
              <div className="homework-answer">
                {item.instructions && <p>{item.instructions}</p>}
                <label>
                  <span>আপনার নাম · your name</span>
                  <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} />
                </label>
                <label>
                  <span>আপনার উত্তর · your answer</span>
                  <textarea
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    rows={3}
                    maxLength={4000}
                    placeholder="এখানে লিখুন · write here"
                  />
                </label>
                <button type="button" disabled={busy || !text.trim() || !name.trim()} onClick={() => void submit(item)}>
                  {sent[item.id] ? 'আবার জমা দাও · hand in again' : 'জমা দাও · hand in'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {note && <small>{note}</small>}
    </section>
  );
}
