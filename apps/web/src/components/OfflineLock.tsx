import { useEffect, useState, type FormEvent } from 'react';
import {
  clearOfflineFailures,
  markOfflineUnlocked,
  offlineLockRemaining,
  recordOfflineFailure,
  verifyOfflinePasswordSecure,
} from '../engine/offline-lock';

/**
 * The offline classroom is a full teacher board packed into the app, so it opens behind a password.
 * The password is checked against a PBKDF2 digest; wrong guesses are throttled and nothing opens.
 * One success writes a 30-day deadline in localStorage, which an uninstall clears.
 */
export function OfflineLock({
  onUnlock,
  verify = verifyOfflinePasswordSecure,
}: {
  onUnlock: () => void;
  verify?: (input: string) => boolean | Promise<boolean>;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const [waitMs, setWaitMs] = useState(() => offlineLockRemaining());

  useEffect(() => {
    if (waitMs <= 0) return;
    const timer = setInterval(() => setWaitMs(offlineLockRemaining()), 1000);
    return () => clearInterval(timer);
  }, [waitMs]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const remaining = offlineLockRemaining();
    if (remaining > 0) {
      setWaitMs(remaining);
      setError(`অনেকবার ভুল হয়েছে · wait ${Math.ceil(remaining / 1000)}s`);
      return;
    }
    const finish = (ok: boolean) => {
      if (ok) {
        clearOfflineFailures();
        markOfflineUnlocked();
        setError('');
        setWaitMs(0);
        onUnlock();
        return;
      }
      const wait = recordOfflineFailure();
      setTries((n) => n + 1);
      setValue('');
      setWaitMs(wait);
      setError(
        wait > 0
          ? `অনেকবার ভুল হয়েছে · wait ${Math.ceil(wait / 1000)}s`
          : 'ভুল পাসওয়ার্ড · wrong password',
      );
    };
    const answer = verify(value);
    if (typeof answer === 'boolean') finish(answer);
    else void answer.then(finish);
  };

  return (
    <main className="offline-lock">
      <form className="offline-lock-card" onSubmit={submit}>
        <svg className="offline-lock-badge" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="4" y="10" width="16" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
        </svg>
        <h1>অফলাইন ক্লাস · Offline class</h1>
        <p className="offline-lock-sub">
          পাসওয়ার্ড ছাড়া অফলাইন ক্লাস খুলবে না।
          <br />
          The offline classroom does not open without the password.
        </p>
        <label className="offline-lock-field">
          <span>পাসওয়ার্ড · password</span>
          <input
            type="password"
            value={value}
            autoFocus
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="go"
            spellCheck={false}
            aria-label="Offline class password"
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError('');
            }}
          />
        </label>
        <button type="submit" className="primary" disabled={value.length === 0 || waitMs > 0}>
          {waitMs > 0 ? `অপেক্ষা করুন · ${Math.ceil(waitMs / 1000)}s` : 'খুলুন · Unlock'}
        </button>
        <p className="offline-lock-error" role="alert" aria-live="assertive">
          {error}
        </p>
        <p className="offline-lock-note">
          একবার পাসওয়ার্ড দিলে ৩০ দিন খোলা থাকবে; অ্যাপ আনইনস্টল করলে আবার লাগবে।
          <br />
          One entry opens this installation for 30 days; uninstalling asks again.
          {tries > 0 ? ` · ${tries} / ${tries === 1 ? 'try' : 'tries'}` : ''}
        </p>
      </form>
    </main>
  );
}
