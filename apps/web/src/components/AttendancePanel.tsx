import { useCallback, useEffect, useState } from 'react';
import {
  closeRegister,
  downloadRegisterCsv,
  fetchRegister,
  markAttendance,
  normaliseStudentName,
  openRegister,
  type RegisterView,
} from '../attendance';
import { attendanceAvailable } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';

/**
 * The class register: who checked in, and whether the teacher agrees. It is a self-declared sheet,
 * not an identity system — the room link is the only credential a student has.
 */
export function AttendancePanel() {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [gateway, setGateway] = useState(false);
  const [roll, setRoll] = useState<RegisterView | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!online) {
      setGateway(false);
      return;
    }
    let cancelled = false;
    void attendanceAvailable().then((ok) => {
      if (cancelled) return;
      setGateway(ok);
      if (!ok) setRoll(null);
    });
    return () => {
      cancelled = true;
    };
  }, [online]);

  const refresh = useCallback(async () => {
    try {
      setRoll(await fetchRegister());
    } catch {
      // a refresh that fails keeps the last sheet on screen; the timer tries again
    }
  }, []);

  useEffect(() => {
    if (!gateway) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [gateway, refresh]);

  const act = async (work: () => Promise<RegisterView | void>, done: string) => {
    setBusy(true);
    setNote('');
    try {
      const next = await work();
      if (next) setRoll(next);
      else await refresh();
      setNote(done);
    } catch (err) {
      setNote(`হয়নি · failed: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!online) {
    return (
      <section className="card attendance-card">
        <h3>উপস্থিতি · attendance</h3>
        <small>
          অনলাইন gateway চালু করলে ছাত্ররা নাম দিয়ে হাজিরা দিতে পারবে। · Start the online gateway so students
          can check in by name. LAN-only classes keep a paper register.
        </small>
      </section>
    );
  }

  const students = roll?.students ?? [];

  return (
    <section className="card attendance-card">
      <h3>উপস্থিতি · attendance</h3>
      {!gateway ? (
        <small>gateway পাওয়া যাচ্ছে না · the gateway is not answering</small>
      ) : (
        <>
          <div className={`attendance-state ${roll?.open ? 'open' : 'closed'}`}>
            <strong>{roll?.open ? 'হাজিরা খোলা · roll open' : 'হাজিরা বন্ধ · roll closed'}</strong>
            <span>
              {roll?.present ?? 0}/{students.length} উপস্থিত · present
            </span>
          </div>
          <div className="attendance-actions">
            <button
              type="button"
              disabled={busy || roll?.open === true}
              onClick={() => void act(() => openRegister(), 'হাজিরা শুরু · roll opened')}
            >
              হাজিরা শুরু · open roll
            </button>
            <button
              type="button"
              disabled={busy || roll?.open !== true}
              onClick={() => void act(() => closeRegister(), 'হাজিরা বন্ধ · roll closed')}
            >
              হাজিরা বন্ধ · close roll
            </button>
            <button
              type="button"
              disabled={busy || students.length === 0}
              onClick={() => void act(() => downloadRegisterCsv(), 'CSV নামছে · CSV downloaded')}
            >
              CSV
            </button>
          </div>
          <form
            className="attendance-add"
            onSubmit={(event) => {
              event.preventDefault();
              const clean = normaliseStudentName(name);
              if (!clean) return;
              setName('');
              void act(() => markAttendance(clean, false), `${clean} অনুপস্থিত · marked absent`);
            }}
          >
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={64}
              placeholder="অনুপস্থিত ছাত্রের নাম · absent student"
              aria-label="অনুপস্থিত ছাত্রের নাম · absent student"
            />
            <button type="submit" disabled={busy || !name.trim()}>
              যোগ · add
            </button>
          </form>
          {students.length > 0 && (
            <ul className="attendance-roll">
              {students.map((student) => (
                <li key={student.name} className={student.present ? 'present' : 'absent'}>
                  <button
                    type="button"
                    className="attendance-toggle"
                    disabled={busy}
                    aria-pressed={student.present}
                    title={student.present ? 'উপস্থিত · present' : 'অনুপস্থিত · absent'}
                    onClick={() =>
                      void act(
                        () => markAttendance(student.name, !student.present),
                        student.present ? `${student.name} অনুপস্থিত` : `${student.name} উপস্থিত`,
                      )
                    }
                  >
                    {student.present ? '✓' : '✗'}
                  </button>
                  <span className="attendance-name">{student.name}</span>
                  {!student.checked && <em className="attendance-new">নতুন · new</em>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {note && <small className="attendance-note">{note}</small>}
    </section>
  );
}
