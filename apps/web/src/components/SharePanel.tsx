import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ShareRequestError,
  createServerShare,
  createShare,
  encodeShare,
  serverShareSupport,
  listServerShares,
  rememberShareLink,
  revokeServerShare,
  serverShareLink,
  shareUrl,
  type AccessMode,
  type ServerShare,
  type ShareSettings,
} from '../share';
import { teacherToken } from '../session-store';
import {
  parseRelayBase,
  relayStatus,
  onRelayStatus,
  readStored,
  saveRelayConfig,
  sanitiseRoom,
  type RelayStatus,
} from '../relay';

/**
 * Teacher-side sharing.
 *
 * With the classroom server running the link is a **server share**: the server holds the
 * session, the student trades the link (and password) for a ticket, and the teacher can stop any link
 * here — including the ones already open on a student's screen. Without the server the panel falls
 * back to a portable link, which works offline and says plainly that it cannot be recalled.
 *
 * Either way nothing leaves the machine: the QR code and the links are made in the browser.
 */
export function SharePanel() {
  const [mode, setMode] = useState<AccessMode>('public');
  const [password, setPassword] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [link, setLink] = useState<{ url: string; settings: ShareSettings | ServerShare; server: boolean } | null>(null);
  const [support, setSupport] = useState<'ticket' | 'none' | 'unreachable'>('unreachable');
  const [sessions, setSessions] = useState<ServerShare[]>([]);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState('');
  const [note, setNote] = useState('');
  const [relayBase, setRelayBase] = useState(() => readStored()?.base ?? '');
  const [relayToken, setRelayToken] = useState(() => readStored()?.token ?? teacherToken() ?? '');
  const [relayUse, setRelayUse] = useState(() => Boolean(readStored()?.base));
  const [relay, setRelay] = useState<RelayStatus>(relayStatus);

  useEffect(() => onRelayStatus(() => setRelay(relayStatus())), []);

  const refreshSessions = async (token = relayToken) => {
    try {
      setSessions(await listServerShares(token));
    } catch {
      setSessions([]);
    }
  };

  useEffect(() => {
    void (async () => {
      const state = await serverShareSupport();
      setSupport(state);
      if (state !== 'ticket') return;
      // the page came from the server: that address is the relay, no typing needed
      if (!readStored()?.base) {
        setRelayBase(location.origin);
        setRelayUse(true);
      }
      // A teacher page opened with `#token=…` (the Android app's own flow) already holds the token:
      // adopt it so the class publishes without the teacher typing it a second time.
      const held = readStored()?.token || teacherToken();
      if (held && !readStored()?.token) {
        saveRelayConfig({ base: location.origin, room: readStored()?.room ?? 'classroom', token: held });
        setRelayToken(held);
        setRelayUse(true);
      }
      await refreshSessions(held ?? '');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const relayReady = relayUse && parseRelayBase(relayBase) !== null && relayToken.trim().length > 0;

  const saveRelay = () => {
    if (!relayUse) {
      saveRelayConfig(null);
      setNote('রিলে বন্ধ / relay off — one-machine classroom only');
      return;
    }
    const base = parseRelayBase(relayBase);
    if (!base) {
      setNote('রিলে ঠিকানা ভুল / enter the relay address like 192.168.0.12:7777');
      return;
    }
    saveRelayConfig({ base, room: readStored()?.room ?? 'classroom', token: relayToken.trim() });
    setNote('রিলে সেট হয়েছে, পাঠানো শুরু হবে / relay saved');
  };

  const create = async () => {
    setNote('');
    if (mode === 'password' && password.trim().length < 4) {
      setNote('পাসওয়ার্ড অন্তত ৪ অক্ষর দিন / use at least 4 characters');
      return;
    }

    if (support === 'ticket') {
      setBusy(true);
      try {
        const share = await createServerShare(
          { mode: mode === 'expiring' ? 'public' : mode, password: password.trim(), expiresInMinutes: mode === 'expiring' ? minutes : undefined },
          relayToken.trim() || undefined,
        );
        // publish into the classroom the server just made; the room is not the teacher's to choose
        saveRelayConfig({ base: location.origin, room: share.room, token: relayToken.trim() });
        setRelayBase(location.origin);
        setRelayUse(true);
        const url = serverShareLink(share.id, share.room);
        rememberShareLink(url);
        setLink({ url, settings: share, server: true });
        setQr(await QRCode.toDataURL(url, { margin: 1, width: 200, errorCorrectionLevel: 'M' }));
        setNote('সার্ভার এই শেয়ার রাখছে — যেকোনো সময় বন্ধ করা যাবে / the server holds this share; you can stop it any time');
        await refreshSessions();
      } catch (e) {
        const err = e as ShareRequestError;
        setNote(
          err.status === 403
            ? 'শিক্ষকের টোকেন দরকার / the server needs the teacher token to create a share'
            : `শেয়ার তৈরি হয়নি / could not create the share: ${err.message}`,
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    const settings = await createShare({ mode, password: password.trim(), expiresInMinutes: minutes, title: 'V-Class lesson' });
    const base = relayReady ? parseRelayBase(relayBase) : null;
    if (base) {
      const room = sanitiseRoom(settings.id);
      saveRelayConfig({ base, room, token: relayToken.trim() });
    }
    const params = base ? { relay: base, room: sanitiseRoom(settings.id) } : undefined;
    const url = shareUrl(encodeShare(settings), undefined, params);
    rememberShareLink(url);
    setLink({ url, settings, server: false });
    setQr(await QRCode.toDataURL(url, { margin: 1, width: 200, errorCorrectionLevel: 'M' }));
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setNote('লিংক কপি হয়েছে / link copied');
    } catch {
      setNote(link.url);
    }
  };

  const stop = async () => {
    if (link?.server) {
      const id = (link.settings as ServerShare).id;
      setBusy(true);
      try {
        const outcome = await revokeServerShare(id, relayToken.trim() || undefined);
        setNote(`শেয়ার বন্ধ · ${outcome.closed} জনের স্ক্রিন থেকেও বন্ধ হয়েছে / stopped · ${outcome.closed} viewer(s) disconnected`);
      } catch (e) {
        setNote(`বন্ধ করা যায়নি / could not stop it: ${(e as ShareRequestError).message}`);
      } finally {
        setBusy(false);
        await refreshSessions();
      }
    } else {
      setNote('শেয়ার বন্ধ। আগে কপি করা লিংক কেউ রাখলে সেটি তখনো খুলবে — সার্ভার চালু থাকলে লিংক সত্যিই বাতিল করা যায়।');
    }
    setLink(null);
    setQr('');
  };

  const stopSession = async (session: ServerShare) => {
    setBusy(true);
    try {
      const outcome = await revokeServerShare(session.id, relayToken.trim() || undefined);
      setNote(`বন্ধ · ${outcome.closed} জনের স্ক্রিন থেকেও বন্ধ / stopped · ${outcome.closed} viewer(s) disconnected`);
      await refreshSessions();
    } catch (e) {
      setNote(`বন্ধ করা যায়নি / could not stop it: ${(e as ShareRequestError).message}`);
    } finally {
      setBusy(false);
    }
  };

  const text = link ? encodeURIComponent(`V-Class live class: ${link.url}`) : '';
  const target = link ? encodeURIComponent(link.url) : '';

  return (
    <div className="panel share">
      <h3>Share with students</h3>
      {!link && (
        <>
          <div className="seg wide">
            {(['public', 'password', 'expiring'] as const).map((m) => (
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
                {m === 'public' ? 'সবার জন্য' : m === 'password' ? 'পাসওয়ার্ড' : 'সময়সীমা'}
              </button>
            ))}
          </div>
          {mode === 'password' && (
            <div className="row">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="class password"
                aria-label="Share password"
              />
            </div>
          )}
          {mode === 'expiring' && (
            <div className="row">
              <input
                type="number"
                min={1}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value) || 60)}
                aria-label="Minutes until the link expires"
              />
              <small>মিনিট পর লিংক বন্ধ হবে / minutes</small>
            </div>
          )}
          <div className="row">
            <button className="primary" disabled={busy} onClick={() => void create()}>
              {busy ? '…' : 'Create share link'}
            </button>
            <small>
              {support === 'ticket'
                ? 'সার্ভার-নিয়ন্ত্রিত · বাতিলযোগ্য / server-enforced · revocable'
                : support === 'none'
                  ? 'এই সার্ভার শেয়ার চালায় না / this server does not enforce shares'
                  : 'সার্ভার নেই · পোর্টেবল লিংক / no server · portable link'}
            </small>
          </div>
        </>
      )}

      <div className="relay-box">
        <label className="relay-row">
          <input type="checkbox" checked={relayUse} onChange={(e) => setRelayUse(e.target.checked)} />
          <span>স্থানীয় নেটওয়ার্কে ছাত্রদের দেখাও / students on this network</span>
        </label>
        {relayUse && (
          <>
            <div className="row">
              <input
                value={relayBase}
                onChange={(e) => setRelayBase(e.target.value)}
                placeholder="192.168.0.12:7777"
                aria-label="Relay address"
              />
              <input
                type="password"
                value={relayToken}
                onChange={(e) => setRelayToken(e.target.value)}
                placeholder="teacher token"
                aria-label="Relay publish token"
              />
            </div>
            <div className="row">
              <button className="ghost" onClick={saveRelay}>
                Save relay
              </button>
              <small>
                {relay.phase === 'publishing'
                  ? `relay live · #${relay.seq} · ${relay.viewers} watching`
                  : relay.phase === 'error'
                    ? relay.message
                    : 'রিলে বন্ধ / not publishing'}
              </small>
            </div>
            <small className="hint">
              vclass-server চালু করলে টার্মিনালে ঠিকানা আর টোকেন দেখাবে। স্টুডেন্টরা ওই ঠিকানা খুললে লাইভ বোর্ড দেখবে।
              / Start vclass-server to get the address and token; students open that address.
            </small>
          </>
        )}
      </div>

      {link && (
        <>
          <div className="share-body">
            {qr && <img className="qr" src={qr} alt="QR code for the student view" width={160} height={160} />}
            <div className="share-side">
              <code className="link">{link.url}</code>
              <small>
                {link.server
                  ? `server share · ${(link.settings as ServerShare).room} · password or public, revocable`
                  : (link.settings as ShareSettings).mode === 'expiring'
                    ? `expires ${new Date((link.settings as ShareSettings).expiresAt ?? 0).toLocaleTimeString()}`
                    : (link.settings as ShareSettings).mode === 'password'
                      ? 'password protected · portable link'
                      : 'public link · portable'}
              </small>
              <small>
                ফোনে স্ক্যান করে ঢুকতে চাইলে শিক্ষার্থীরা এই পেজ খুলবে · a phone can open{' '}
                <code>{`${new URL(link.url).origin}/?view=join`}</code> and scan the QR instead of pasting.
              </small>
              <div className="row">
                <button onClick={() => void copy()}>Copy link</button>
                <button onClick={() => window.open(link.url, 'vclass-student', 'width=1280,height=800')}>Open student view</button>
              </div>
              <div className="row share-targets">
                <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noreferrer">WhatsApp</a>
                <a href={`https://t.me/share/url?url=${target}&text=${encodeURIComponent('V-Class live class')}`} target="_blank" rel="noreferrer">Telegram</a>
                <a href={`https://www.facebook.com/sharer/sharer.php?u=${target}`} target="_blank" rel="noreferrer">Facebook</a>
                <a href={`mailto:?subject=${encodeURIComponent('V-Class live class')}&body=${text}`}>Email</a>
                {'share' in navigator && (
                  <button onClick={() => void navigator.share({ title: 'V-Class live class', url: link.url })}>Share…</button>
                )}
              </div>
              <div className="row">
                <button className="ghost" disabled={busy} onClick={() => void stop()}>
                  {link.server ? 'Stop sharing — revoke this link' : 'Stop sharing'}
                </button>
              </div>
            </div>
          </div>
          <small className="hint">
            QR স্ক্যান করলে স্টুডেন্ট ভিউ খুলবে। সোশ্যাল অ্যাপের ভিতরে লাইভ ক্লাস চলে না — সেগুলো লিংক শেয়ার করে,
            ক্লাস ব্রাউজারে খোলে। / Social apps carry the link; the class itself opens in a browser.
          </small>
        </>
      )}
      {support === 'ticket' && sessions.length > 0 && (
        <div className="share-sessions">
          <h4>Live share links</h4>
          {sessions.map((session) => (
            <div key={session.id} className="row share-session">
              <code>{session.room}</code>
              <small>
                {session.state === 'live' ? 'live' : session.state} · {session.viewers} watching
                {session.hasPassword ? ' · password' : ''}
              </small>
              {session.state === 'live' ? (
                <button className="ghost" disabled={busy} onClick={() => void stopSession(session)}>
                  Stop
                </button>
              ) : (
                <small>revoked</small>
              )}
            </div>
          ))}
        </div>
      )}
      {note && <div className="result ok">{note}</div>}
    </div>
  );
}
