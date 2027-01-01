import { useEffect, useRef, useState } from 'react';
import { checkIn, fetchRegisterStatus, normaliseStudentName, STUDENT_NAME_KEY } from '../attendance';
import { loadIdentity } from '../roster';
import { onRelayConfigChange } from '../relay';
import { announce, type ClassState } from '../engine/notify';

/**
 * The student's half of the register. It shows itself only while the teacher has the roll open, so a
 * class that never takes attendance sees nothing new. The name is remembered between lessons.
 */
export function StudentCheckIn({ hasRelay }: { hasRelay: boolean }) {
  const [open, setOpen] = useState(false);
  const [present, setPresent] = useState(0);
  const [name, setName] = useState(() => {
    try {
      // a claimed join code names this student, so the roll call uses the teacher's spelling (ADR-116)
      const claimed = loadIdentity(new URLSearchParams(window.location.search).get('room') ?? '');
      return claimed?.name ?? localStorage.getItem(STUDENT_NAME_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [mine, setMine] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const poll = useRef(0);

  useEffect(() => {
    if (!hasRelay) return;
    let cancelled = false;
    let seen: ClassState | null = null;
    const read = () => {
      void fetchRegisterStatus().then((status) => {
        if (cancelled || !status) return;
        announce(seen, { rollOpen: status.open });
        seen = { rollOpen: status.open };
        setOpen(status.open);
        setPresent(status.present);
        if (!status.open) setMine(false);
      });
    };
    read();
    poll.current = window.setInterval(read, 10_000);
    // a background tab is throttled to about one timer per second, so re-read on return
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

  useEffect(() => onRelayConfigChange(() => setOpen(false)), []);

  if (!open) return null;

  const submit = async () => {
    const clean = normaliseStudentName(name);
    if (!clean) {
      setNote('আপনার নাম লিখুন · enter your name');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      const result = await checkIn(clean);
      setMine(true);
      setPresent(result.present);
      setNote(result.seen ? 'আপনি আগেই হাজিরা দিয়েছেন · you already checked in' : 'হাজিরা নেওয়া হয়েছে · you are marked present');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown';
      setNote(
        message.includes('not open')
          ? 'হাজিরা এখন বন্ধ · the roll just closed'
          : `হয়নি · failed: ${message}`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="student-checkin">
      <h3>উপস্থিতি · attendance</h3>
      <small>শিক্ষক হাজিরা খুলেছেন · the teacher has the roll open ({present} জন)</small>
      <label>
        <span>আপনার নাম · your name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} />
      </label>
      <button type="button" onClick={() => void submit()} disabled={busy || mine}>
        {mine ? '✓ হাজিরা দেওয়া হয়েছে · checked in' : 'হাজিরা দিন · I am here'}
      </button>
      {note && <small>{note}</small>}
    </section>
  );
}
