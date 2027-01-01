import { useCallback, useEffect, useState } from 'react';
import {
  checkSubmission,
  closeAssignment,
  createAssignment,
  downloadAssignmentCsv,
  fetchAssignments,
  type Assignment,
} from '../homework';
import { homeworkAvailable } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';

/**
 * The teacher's homework book: set a piece of work, read what came back, tick a paper as looked at,
 * and close it. Answers are self-declared names and typed text — the gateway keeps no score, because a
 * score with no identity and no rubric would look like an assessment it is not.
 */
export function HomeworkPanel() {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [gateway, setGateway] = useState(false);
  const [list, setList] = useState<Assignment[]>([]);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!online) {
      setGateway(false);
      return;
    }
    let cancelled = false;
    void homeworkAvailable().then((ok) => {
      if (cancelled) return;
      setGateway(ok);
      if (!ok) setList([]);
    });
    return () => {
      cancelled = true;
    };
  }, [online]);

  const refresh = useCallback(async () => {
    try {
      setList((await fetchAssignments()) ?? []);
    } catch {
      // a failed refresh keeps the last list on screen; the timer tries again
    }
  }, []);

  useEffect(() => {
    if (!gateway) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [gateway, refresh]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setNote('');
    try {
      await work();
      await refresh();
      setNote(done);
    } catch (err) {
      setNote(`হয়নি · failed: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!online) {
    return (
      <section className="card homework-card">
        <h3>বাড়ির কাজ · homework</h3>
        <small>
          ক্লাসরুম সার্ভার চালু করলে ছাত্ররা লিংক থেকেই উত্তর জমা দিতে পারবে। · Start the classroom server (LAN)
          or the online gateway so students can hand in answers from the class link.
        </small>
      </section>
    );
  }

  const dueAt = due ? new Date(due).getTime() : 0;

  return (
    <section className="card homework-card">
      <h3>বাড়ির কাজ · homework</h3>
      {!gateway ? (
        <small>সার্ভার উত্তর দিচ্ছে না · the classroom server is not answering</small>
      ) : (
        <>
          <form
            className="homework-set"
            onSubmit={(event) => {
              event.preventDefault();
              const clean = title.trim();
              if (!clean) return;
              void act(async () => {
                await createAssignment(clean, instructions, Number.isFinite(dueAt) && dueAt > 0 ? dueAt : 0);
                setTitle('');
                setInstructions('');
                setDue('');
              }, 'কাজ দেওয়া হয়েছে · assignment set');
            }}
          >
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="কাজের শিরোনাম · assignment title"
              aria-label="কাজের শিরোনাম · assignment title"
            />
            <textarea
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              maxLength={2000}
              rows={2}
              placeholder="নির্দেশনা · instructions (optional)"
              aria-label="নির্দেশনা · instructions"
            />
            <div className="homework-row">
              <label>
                <span>শেষ সময় · due</span>
                <input type="datetime-local" value={due} onChange={(event) => setDue(event.target.value)} />
              </label>
              <button type="submit" disabled={busy || !title.trim()}>
                দাও · set
              </button>
            </div>
          </form>

          {list.length === 0 ? (
            <small>এখনো কোনো কাজ দেওয়া হয়নি · nothing set yet</small>
          ) : (
            <ul className="homework-list">
              {list.map((item) => {
                const answers = item.submissions ?? [];
                const unchecked = answers.filter((answer) => !answer.checked).length;
                return (
                  <li key={item.id} className={item.closed ? 'closed' : ''}>
                    <button
                      type="button"
                      className="homework-head"
                      aria-expanded={open === item.id}
                      onClick={() => setOpen(open === item.id ? null : item.id)}
                    >
                      <strong>{item.title}</strong>
                      <span>
                        {answers.length} উত্তর · answers
                        {unchecked > 0 ? ` · ${unchecked} নতুন` : ''}
                        {item.closed ? ' · বন্ধ · closed' : ''}
                      </span>
                    </button>
                    {open === item.id && (
                      <div className="homework-body">
                        {item.instructions && <p>{item.instructions}</p>}
                        {item.dueAt > 0 && (
                          <small>শেষ সময় · due {new Date(item.dueAt).toLocaleString()}</small>
                        )}
                        {answers.length === 0 ? (
                          <small>এখনো কেউ উত্তর দেয়নি · no answers yet</small>
                        ) : (
                          <ul className="homework-answers">
                            {answers.map((answer) => (
                              <li key={answer.name} className={answer.checked ? 'checked' : ''}>
                                <span className="homework-name">{answer.name}</span>
                                <p>{answer.text}</p>
                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-pressed={answer.checked}
                                  onClick={() =>
                                    void act(
                                      () => checkSubmission(item.id, answer.name, !answer.checked),
                                      answer.checked ? 'আবার নতুন · marked new' : 'দেখা হয়েছে · marked seen',
                                    )
                                  }
                                >
                                  {answer.checked ? '✓ দেখা হয়েছে' : 'দেখা হয়নি · mark read'}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="homework-row">
                          <button
                            type="button"
                            disabled={busy || answers.length === 0}
                            onClick={() => void act(() => downloadAssignmentCsv(item.id, item.title), 'CSV নামছে · CSV downloaded')}
                          >
                            CSV
                          </button>
                          <button
                            type="button"
                            disabled={busy || item.closed}
                            onClick={() => void act(() => closeAssignment(item.id), 'কাজ বন্ধ · assignment closed')}
                          >
                            বন্ধ করো · close
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      {note && <small className="homework-note">{note}</small>}
    </section>
  );
}
