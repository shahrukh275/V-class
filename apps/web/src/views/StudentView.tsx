import { useEffect, useMemo, useState } from 'react';
import { createSyncChannel } from '../sync';
import { readRelayConfig, subscribeRelay } from '../relay';
import { useClassroom } from '../useClassroom';
import { Stage } from '../components/Stage';
import { checkShare, readShareFromHash, type ShareSettings } from '../share';

/**
 * Student presentation view. No controls, no handles, no cursor — it only renders the classroom
 * state published by the teacher window.
 *
 * When the page was opened from a share link it enforces what the link allows: expiry and, for
 * password links, the password. Enforcement is client-side: a copy of a token that already left
 * the device cannot be recalled without a relay.
 */
export function StudentView() {
  const { classroom } = useClassroom();
  const [linked, setLinked] = useState(false);
  const share = useMemo(() => readShareFromHash(window.location.hash), []);
  const [gate, setGate] = useState<ShareSettings | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [source, setSource] = useState<'local' | 'relay' | 'reconnecting'>('local');

  useEffect(() => {
    if (!share) return;
    void checkShare(share).then((r) => {
      if (r.reason === 'expired') setExpired(true);
      else if (r.reason === 'password-required') setGate(share);
    });
  }, [share]);

  useEffect(() => {
    if (gate) return;
    const stopRelay = (() => {
      const config = readRelayConfig();
      if (!config) return () => {};
      return subscribeRelay(
        config,
        (snapshot) => {
          classroom.load(snapshot);
          setLinked(true);
          setSource('relay');
        },
        (phase) => setSource(phase === 'live' ? 'relay' : 'reconnecting'),
      );
    })();

    // same-machine students keep working even when no relay is running
    const sync = createSyncChannel('student');
    const off = sync.onSnapshot((snapshot) => {
      classroom.load(snapshot);
      setLinked(true);
      setSource((current) => (current === 'relay' ? 'relay' : 'local'));
    });
    sync.requestSnapshot();
    const retry = window.setInterval(() => sync.requestSnapshot(), 2000);
    return () => {
      stopRelay();
      off();
      window.clearInterval(retry);
      sync.close();
    };
  }, [classroom, gate]);

  useEffect(() => {
    if (!share?.expiresAt) return;
    const left = share.expiresAt - Date.now();
    if (left <= 0) {
      setExpired(true);
      return;
    }
    const timer = window.setTimeout(() => setExpired(true), left);
    return () => window.clearTimeout(timer);
  }, [share]);

  const unlock = async () => {
    if (!gate) return;
    const r = await checkShare(gate, password);
    if (r.ok) {
      setGate(null);
      setError('');
      return;
    }
    setError(r.reason === 'wrong-password' ? 'ভুল পাসওয়ার্ড / wrong password' : 'লিংকটি ব্যবহার করা যাচ্ছে না / link cannot be used');
  };

  if (expired) {
    return (
      <div className="student-view gate">
        <div className="gate-card">
          <h2>লিংকের সময় শেষ / link expired</h2>
          <p>শিক্ষকের কাছে নতুন লিংক চান। / ask the teacher for a fresh link.</p>
        </div>
      </div>
    );
  }

  if (gate) {
    return (
      <div className="student-view gate">
        <div className="gate-card">
          <h2>পাসওয়ার্ড দিন / class password</h2>
          <div className="row">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void unlock()}
              aria-label="Class password"
            />
            <button className="primary" onClick={() => void unlock()}>Join</button>
          </div>
          {error && <div className="result bad">{error}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="student-view">
      <Stage classroom={classroom} interactive={false} />
      <div className="student-badge">
        <span className="dot" /> AI-generated instructor
      </div>
      <div className="student-hint">
        {source === 'reconnecting'
          ? 'সংযোগ আবার খোঁজা হচ্ছে — Reconnecting'
          : linked
            ? classroom.writing.state === 'PAUSED'
              ? 'শিক্ষক বিরতিতে — Live'
              : 'ক্লাস চলছে — Live'
            : 'শিক্ষকের জন্য অপেক্ষা… / waiting for the teacher'}
        {source === 'relay' && <span className="relay-tag"> · LAN</span>}
      </div>
      {share && <div className="student-share-tag">shared link · {share.id}</div>}
    </div>
  );
}
