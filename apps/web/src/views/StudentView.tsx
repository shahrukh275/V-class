import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSyncChannel } from '../sync';
import { readRelayConfig, subscribeRelay } from '../relay';
import { useClassroom } from '../useClassroom';
import { Stage } from '../components/Stage';
import { StudentAudio } from '../components/StudentAudio';
import { StudentVideo } from '../components/StudentVideo';
import { StudentQuiz } from '../components/StudentQuiz';
import { StudentCheckIn } from '../components/StudentCheckIn';
import { StudentFeed } from '../components/StudentFeed';
import {
  ShareRequestError,
  checkShare,
  openServerShare,
  readShareFromHash,
  readShareIdFromHash,
  serverShareInfo,
  type ShareSettings,
} from '../share';

/**
 * Student presentation view. No controls, no handles, no cursor — it only renders the classroom
 * state published by the teacher window.
 *
 * Two kinds of link reach this page:
 *
 * - a **server share** (`#s=<16 hex>`): the server holds the session, so joining trades the link
 *   (and password) for a ticket cookie and the board stream refuses everyone else. The teacher can
 *   revoke it, and a revoked stream ends here instead of reconnecting forever.
 * - a **portable link** (the older payload in the fragment): workable with no server at all, and
 *   honest about it — expiry is enforced, revocation is not possible once a copy has left.
 */
export function StudentView() {
  const { classroom } = useClassroom();
  const [linked, setLinked] = useState(false);
  const legacyShare = useMemo(() => readShareFromHash(window.location.hash), []);
  const serverShareId = useMemo(() => {
    const fromHash = readShareIdFromHash(window.location.hash);
    // a server link carries only the id; a portable link carries the payload
    return legacyShare ? null : fromHash;
  }, [legacyShare]);
  const room = useMemo(() => new URLSearchParams(window.location.search).get('room') ?? '', []);
  const hasRelay = useMemo(() => Boolean(readRelayConfig()), []);

  const [gate, setGate] = useState<ShareSettings | null>(null);
  const [needsJoin, setNeedsJoin] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(!serverShareId);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [closed, setClosed] = useState('');
  const [expired, setExpired] = useState(false);
  const [source, setSource] = useState<'local' | 'relay' | 'reconnecting'>('local');

  // portable link: what the payload itself can enforce
  useEffect(() => {
    if (!legacyShare) return;
    void checkShare(legacyShare).then((r) => {
      if (r.reason === 'expired') setExpired(true);
      else if (r.reason === 'password-required') setGate(legacyShare);
    });
  }, [legacyShare]);

  // server share: ask the server, not the link, what this visitor may see
  const join = useCallback(
    async (withPassword?: string) => {
      if (!serverShareId) return;
      setJoining(true);
      setError('');
      try {
        await openServerShare(serverShareId, withPassword, undefined, room);
        setJoined(true);
        setNeedsJoin(false);
        setGate(null);
      } catch (e) {
        const err = e as ShareRequestError;
        if (err.status === 404) setClosed('এই লিংকটি এই ক্লাসরুমের নয় / this link does not belong to this classroom');
        else if (err.status === 410) setExpired(true);
        else if (err.status === 403) setClosed(err.message);
        else if (err.status === 429) setError('অনেকবার চেষ্টা হয়েছে / too many attempts — ask the teacher for a new link');
        else setError(err.message);
      } finally {
        setJoining(false);
      }
    },
    [serverShareId, room],
  );

  useEffect(() => {
    if (!serverShareId) return;
    let cancelled = false;
    void (async () => {
      try {
        const info = await serverShareInfo(serverShareId, undefined, room);
        if (cancelled) return;
        if (info.revoked || info.state === 'revoked') {
          setClosed('শিক্ষক শেয়ার বন্ধ করেছেন / the teacher stopped sharing this class');
          return;
        }
        if (info.state === 'expired') {
          setExpired(true);
          return;
        }
        if (info.authorized) {
          setJoined(true);
          return;
        }
        if (info.hasPassword) {
          setNeedsJoin(true);
          return;
        }
        // a public class still needs its ticket; asking for it straight away keeps the page silent
        await join();
      } catch (e) {
        if (cancelled) return;
        const err = e as ShareRequestError;
        setClosed(
          err.status === 404
            ? 'এই লিংকটি এই ক্লাসরুমের নয় / this link does not belong to this classroom'
            : 'ক্লাসরুম সার্ভার পাওয়া যায়নি / the classroom server is not answering — ask the teacher for the address',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [serverShareId, join]);

  useEffect(() => {
    if (gate) return;
    if (serverShareId && !joined) return;
    if (closed || expired) return;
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
        (reason) => setClosed(reason),
        'adpcm',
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
  }, [classroom, gate, joined, serverShareId, closed, expired]);

  useEffect(() => {
    if (!legacyShare?.expiresAt) return;
    const left = legacyShare.expiresAt - Date.now();
    if (left <= 0) {
      setExpired(true);
      return;
    }
    const timer = window.setTimeout(() => setExpired(true), left);
    return () => window.clearTimeout(timer);
  }, [legacyShare]);

  const unlock = async () => {
    if (serverShareId) {
      await join(password);
      return;
    }
    if (!gate) return;
    const r = await checkShare(gate, password);
    if (r.ok) {
      setGate(null);
      setError('');
      return;
    }
    setError(r.reason === 'wrong-password' ? 'ভুল পাসওয়ার্ড / wrong password' : 'লিংকটি ব্যবহার করা যাচ্ছে না / link cannot be used');
  };

  if (closed) {
    return (
      <div className="student-view gate">
        <div className="gate-card">
          <h2>শেয়ার বন্ধ / sharing ended</h2>
          <p>{closed}</p>
          <p>শিক্ষকের কাছে নতুন লিংক চান। / ask the teacher for a fresh link.</p>
        </div>
      </div>
    );
  }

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

  if (gate || needsJoin) {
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
            <button className="primary" disabled={joining} onClick={() => void unlock()}>
              {joining ? '…' : 'Join'}
            </button>
          </div>
          {error && <div className="result bad">{error}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="student-view">
      <Stage classroom={classroom} interactive={false} />
      <StudentAudio hasRelay={hasRelay} />
      <StudentVideo hasRelay={hasRelay} />
      <StudentCheckIn hasRelay={hasRelay} />
      <StudentQuiz hasRelay={hasRelay} />
      <StudentFeed hasRelay={hasRelay} />
      <div className="student-badge" role="note" aria-label="Virtual teacher disclosure">
        <span className="dot" aria-hidden="true" />
        <span className="student-badge-copy">
          <strong>ভার্চুয়াল শিক্ষক · Virtual teacher</strong>
          <small>এটি AI avatar; আপনার শিক্ষক পাঠ পরিচালনা করছেন। · This is an AI avatar; your teacher directs the lesson.</small>
        </span>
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
      {(legacyShare || serverShareId) && (
        <div className="student-share-tag">
          shared link · {legacyShare ? legacyShare.id : serverShareId}
          {room && serverShareId ? ` · ${room}` : ''}
        </div>
      )}
    </div>
  );
}
