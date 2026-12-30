import { useEffect, useState } from 'react';
import { gatewayAvailable } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';
import { raiseHand, readStudentName, saveStudentName, type HandMode } from '../hands';

/** The student's one-tap "I want to speak" cue. The teacher sees it in HandsPanel. */
export function StudentHand({ hasRelay }: { hasRelay: boolean }) {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [mode, setMode] = useState<HandMode | null>(null);
  const [name, setName] = useState(() => readStudentName());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [raised, setRaised] = useState(false);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!hasRelay || !online) {
      setMode(null);
      return;
    }
    let cancelled = false;
    void gatewayAvailable().then((ok) => {
      if (!cancelled) setMode(ok ? 'gateway' : 'relay');
    });
    return () => {
      cancelled = true;
    };
  }, [hasRelay, online]);

  if (!hasRelay || !online || !mode) return null;

  const raise = async () => {
    const clean = name.trim();
    if (!clean) {
      setNote('আপনার নাম লিখুন · enter your name');
      return;
    }
    saveStudentName(clean);
    setBusy(true);
    try {
      await raiseHand(clean, mode);
      setRaised(true);
      setNote('শিক্ষক দেখতে পাচ্ছেন · the teacher can see your hand');
    } catch (err) {
      setNote(`হাত তোলা যায়নি · could not raise: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="student-hand panel">
      <header>
        <strong>✋ হাত তোলা · Raise hand</strong>
        <small>শিক্ষক ডাকলে বলুন · speak when the teacher calls you</small>
      </header>
      {!name.trim() && (
        <label>
          আপনার নাম · your name
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} />
        </label>
      )}
      <button type="button" className={raised ? 'hand-on' : ''} disabled={busy} onClick={() => void raise()}>
        {raised ? '✋ হাত তোলা হয়েছে · Hand raised' : '✋ হাত তোলো · Raise hand'}
      </button>
      {raised && <small>শিক্ষক হাত নামালে আবার চাপুন · raise again after the teacher lowers it</small>}
      {note && <small role="status">{note}</small>}
    </section>
  );
}
