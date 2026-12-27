import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { createShare, encodeShare, shareUrl, type AccessMode, type ShareSettings } from '../share';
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
 * Teacher-side sharing. Everything here runs locally: the link is built on the device and the QR
 * code is rendered in the browser, so sharing works with no internet connection.
 */
export function SharePanel() {
  const [mode, setMode] = useState<AccessMode>('public');
  const [password, setPassword] = useState('');
  const [minutes, setMinutes] = useState(60);
  const [link, setLink] = useState<{ url: string; settings: ShareSettings } | null>(null);
  const [qr, setQr] = useState('');
  const [note, setNote] = useState('');
  const [relayBase, setRelayBase] = useState(() => readStored()?.base ?? '');
  const [relayToken, setRelayToken] = useState(() => readStored()?.token ?? '');
  const [relayUse, setRelayUse] = useState(() => Boolean(readStored()?.base));
  const [relay, setRelay] = useState<RelayStatus>(relayStatus);

  useEffect(() => onRelayStatus(() => setRelay(relayStatus())), []);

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
    const settings = await createShare({ mode, password: password.trim(), expiresInMinutes: minutes, title: 'V-Class lesson' });
    const base = relayReady ? parseRelayBase(relayBase) : null;
    if (base) {
      const room = sanitiseRoom(settings.id);
      saveRelayConfig({ base, room, token: relayToken.trim() });
    }
    const params = base ? { relay: base, room: sanitiseRoom(settings.id) } : undefined;
    const url = shareUrl(encodeShare(settings), undefined, params);
    setLink({ url, settings });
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

  const stop = () => {
    setLink(null);
    setQr('');
    setNote('শেয়ার বন্ধ। আগে কপি করা লিংক কেউ রাখলে সেটি তখনো খুলবে — পূর্ণ বাতিলের জন্য relay milestone দরকার।');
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
            <button className="primary" onClick={() => void create()}>
              Create share link
            </button>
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
              apps/desktop চালু করলে টার্মিনালে ঠিকানা আর টোকেন দেখাবে। স্টুডেন্টরা ওই ঠিকানা খুললে লাইভ বোর্ড দেখবে।
              / Start the launcher to get the address and token; students open that address.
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
                {link.settings.mode === 'expiring'
                  ? `expires ${new Date(link.settings.expiresAt ?? 0).toLocaleTimeString()}`
                  : link.settings.mode === 'password'
                    ? 'password protected'
                    : 'public link'}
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
                <button className="ghost" onClick={stop}>Stop sharing</button>
              </div>
            </div>
          </div>
          <small className="hint">
            QR স্ক্যান করলে স্টুডেন্ট ভিউ খুলবে। সোশ্যাল অ্যাপের ভিতরে লাইভ ক্লাস চলে না — সেগুলো লিংক শেয়ার করে,
            ক্লাস ব্রাউজারে খোলে। / Social apps carry the link; the class itself opens in a browser.
          </small>
        </>
      )}
      {note && <div className="result ok">{note}</div>}
    </div>
  );
}
