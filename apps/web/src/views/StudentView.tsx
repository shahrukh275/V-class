import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSyncChannel } from '../sync';
import { readRelayConfig, subscribeRelay } from '../relay';
import { useClassroom } from '../useClassroom';
import { Stage } from '../components/Stage';
import { StudentRecordings } from '../components/StudentRecordings';
import { StudentAudio } from '../components/StudentAudio';
import { StudentVideo } from '../components/StudentVideo';
import { StudentQuiz } from '../components/StudentQuiz';
import { StudentCheckIn } from '../components/StudentCheckIn';
import { JoinCard } from '../components/JoinCard';
import { StudentHomework } from '../components/StudentHomework';
import { NotifyBell } from '../components/NotifyBell';
import { StudentFeed } from '../components/StudentFeed';
import { StudentHand } from '../components/StudentHand';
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
  // the teacher's live camera, when the student has joined the media link: it becomes the teacher
  const [teacherLive, setTeacherLive] = useState<MediaStream | null>(null);
  const legacyShare = useMemo(() => readShareFromHash(window.location.hash), []);
  const serverShareId = useMemo(() => {
    const fromHash = readShareIdFromHash(window.location.hash);
    // a server link carries only the id; a portable link carries the payload
    return legacyShare ? null : fromHash;
  }, [legacyShare]);
  const room = useMemo(() => new URLSearchParams(window.location.search).get('room') ?? '', []);
  // a printed card carries the child's code, so the scan that joined the class also names them (ADR-129)
  const cardCode = useMemo(() => new URLSearchParams(window.location.search).get('code') ?? '', []);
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
  const [clock, setClock] = useState(() => new Date());
  const [fullBoard, setFullBoard] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFullBoard(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullBoard = () => {
    const next = !fullBoard;
    setFullBoard(next);
    if (next) {
      const request = document.documentElement.requestFullscreen;
      if (request) void request.call(document.documentElement).catch(() => {});
    } else if (document.fullscreenElement) {
      const exit = document.exitFullscreen;
      if (exit) void exit.call(document).catch(() => {});
    }
  };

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

  // the board can also arrive through the same-browser BroadcastChannel (no server at all), so content
  // on the board counts as a live class even when no relay stream is open
  const hasContent = classroom.board.live().length > 0;
  const live = linked || hasContent;
  const time = clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className={`student-view${fullBoard ? ' full-board' : ''}`}>
      <header className="student-topbar">
        <div className="student-brand">
          <span className="student-logo" aria-hidden="true">V</span>
          V-Class<span className="student-brand-dot" aria-hidden="true" />
          <strong>ক্লাস · Live class</strong>
        </div>
        <div className={`student-live${live ? ' on' : ''}`} role="status">
          <span className="dot" aria-hidden="true" />
          {source === 'reconnecting'
            ? 'সংযোগ আবার খোঁজা হচ্ছে · Reconnecting'
            : linked
              ? classroom.writing.state === 'PAUSED'
                ? 'বিরতি · Paused'
                : 'ক্লাস চলছে · Live'
              : hasContent
                ? 'বোর্ড লাইভ · Board live'
                : 'অপেক্ষা · Waiting'}
        </div>
        <div className="student-topbar-right">
          <span
            className="student-ai-pill"
            title="Your teacher is taking this class."
          >
            {classroom.teacherHidden ? 'কণ্ঠে শিক্ষক · voice' : 'শ্রেণিকক্ষ · live class'}
          </span>
          <NotifyBell />
          <time className="student-clock" aria-label="Class clock">{time}</time>
          <button
            type="button"
            className="student-full"
            onClick={toggleFullBoard}
            title="পুরো পর্দায় বোর্ড · full-screen board"
            aria-label="পুরো পর্দায় বোর্ড · full-screen board"
          >
            ⛶
          </button>
        </div>
      </header>

      {classroom.currentProblem && (
        <div className="student-topic" title={classroom.currentProblem}>
          <span className="label">চলমান · now</span>
          <span className="value">{classroom.currentProblem}</span>
        </div>
      )}

      <div className="student-stage-wrap">
        {/* A teacher who opened the student link on the class tablet tried to write on this board and
            saw nothing happen: this screen is read-only by design, and it says so. */}
        <div className="student-readonly">
          <span aria-hidden="true">✋</span>
          শিক্ষার্থীর পর্দা — এখানে লেখা যায় না · student screen, read-only
        </div>
        <Stage classroom={classroom} interactive={false} teacherLive={teacherLive} />
        {classroom.teacherHidden && (
          <div className="student-voice-only">
            <span className="dot" aria-hidden="true" />
            শিক্ষক কণ্ঠে উপস্থিত · your teacher is here by voice
          </div>
        )}
      </div>

      <StudentRecordings />

      {fullBoard && (
        <button
          type="button"
          className="student-full-exit"
          onClick={toggleFullBoard}
          title="বোর্ড থেকে বের হোন · exit full-screen board"
          aria-label="বোর্ড থেকে বের হোন · exit full-screen board"
        >
          ⤡ <span>বের হোন · exit</span>
        </button>
      )}

      <footer className="student-statusbar">
        <span className="student-status-text">
          {source === 'reconnecting'
            ? 'সংযোগ আবার খোঁজা হচ্ছে — Reconnecting'
            : linked
              ? classroom.writing.state === 'PAUSED'
                ? 'শিক্ষক বিরতিতে — Live'
                : classroom.writing.state === 'WRITING'
                  ? 'শিক্ষক লিখছেন… — teacher is writing'
                  : classroom.teacherHidden
                  ? 'শিক্ষক কণ্ঠে পাঠ পরিচালনা করছেন — teaching by voice'
                  : 'শিক্ষক পাঠ পরিচালনা করছেন — Live'
              : hasContent
                ? 'শিক্ষকের বোর্ড আপনার সামনে — live board'
                : 'শিক্ষকের জন্য অপেক্ষা… / waiting for the teacher'}
          {source === 'relay' && <span className="relay-tag"> · LAN</span>}
        </span>
        <span className="student-disclosure">
          {classroom.teacherHidden
            ? 'শিক্ষক কণ্ঠে উপস্থিত; বোর্ড ও কণ্ঠই পাঠ। · Your teacher is here by voice; the board and the voice are the lesson.'
            : 'শিক্ষক পাঠ পরিচালনা করছেন। · Your teacher is taking this class.'}
        </span>
      </footer>

      {!linked && !hasContent && !closed && !expired && (
        <div className="student-curtain" role="status">
          <div className="student-curtain-card">
            <div className="student-curtain-spinner" aria-hidden="true" />
            <strong>শিক্ষকের অপেক্ষায় · Waiting for the teacher</strong>
            <small>ক্লাস শুরু হলে বোর্ড নিজে থেকেই আসবে। · The board appears by itself once the class starts.</small>
          </div>
        </div>
      )}

      <StudentAudio hasRelay={hasRelay} />
      <StudentVideo
        hasRelay={hasRelay}
        onTeacherStream={setTeacherLive}
        teacherHidden={classroom.teacherHidden}
        presenting={classroom.presenting}
        annotations={classroom.annotations}
      />
      <JoinCard room={room} initialCode={cardCode} />
      <StudentCheckIn hasRelay={hasRelay} />
      <StudentHomework hasRelay={hasRelay} />
      <StudentQuiz hasRelay={hasRelay} />
      <StudentHand hasRelay={hasRelay} />
      <StudentFeed hasRelay={hasRelay} />
      {(legacyShare || serverShareId) && (
        <div className="student-share-tag">
          shared link · {legacyShare ? legacyShare.id : serverShareId}
          {room && serverShareId ? ` · ${room}` : ''}
        </div>
      )}
    </div>
  );
}
