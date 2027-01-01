import { useEffect, useRef, useState } from 'react';
import { barcodeSupport, parseShareTarget } from '../engine/scan';

interface DetectedCode {
  rawValue: string;
}
interface Detector {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
}
type DetectorCtor = new (options?: { formats?: string[] }) => Detector;

/**
 * The page a phone opens to join a class: scan the teacher's QR, or paste the link. It never needs the
 * internet — the barcode API is local to the device — and it falls back to pasting where the browser
 * has no scanner. Nothing here runs the scanned text; `parseShareTarget` rebuilds the student URL.
 */
export function JoinView({ onJoin }: { onJoin?: (url: string) => void }) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [scanning, setScanning] = useState(false);
  const video = useRef<HTMLVideoElement | null>(null);
  const halt = useRef<() => void>(() => {});
  const canScan = barcodeSupport();

  useEffect(() => {
    document.title = 'V-Class — ক্লাসে যোগ দিন / join the class';
    return () => halt.current();
  }, []);

  const join = (raw: string) => {
    const target = parseShareTarget(raw);
    if (!target) {
      setNote('লিংকটা পড়া গেল না · that code is not a class link');
      return;
    }
    setNote('ঢুকছি… · joining…');
    halt.current();
    if (onJoin) onJoin(target.url);
    else window.location.assign(target.url);
  };

  const scan = async () => {
    const Detector = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Detector) {
      setNote('এই ব্রাউজারে স্ক্যানার নেই · this browser has no scanner — paste the link');
      return;
    }
    setNote('');
    setScanning(true);
    let timer = 0;
    let stream: MediaStream | null = null;
    halt.current = () => {
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      halt.current = () => {};
      setScanning(false);
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const element = video.current;
      if (!element || !stream) throw new Error('no video');
      element.srcObject = stream;
      await element.play();
      const detector = new Detector({ formats: ['qr_code'] });
      const tick = async () => {
        const frame = video.current;
        if (!frame) return;
        try {
          const codes = await detector.detect(frame);
          if (codes.length) {
            join(codes[0].rawValue);
            return;
          }
        } catch {
          // a frame that cannot be read is normal; the next one may work
        }
        timer = window.setTimeout(() => void tick(), 240);
      };
      timer = window.setTimeout(() => void tick(), 240);
    } catch {
      setNote('ক্যামেরা চালু হয়নি · the camera did not start — paste the link instead');
      halt.current();
    }
  };

  return (
    <div className="student-view gate">
      <div className="gate-card">
        <h2>ক্লাসে যোগ দিন · join the class</h2>
        <p>
          শিক্ষকের QR স্ক্যান করুন, নয়তো লিংকটা পেস্ট করুন। · Scan the teacher&apos;s QR code, or paste the link.
        </p>
        <div className="row">
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && join(text)}
            placeholder="?view=student&room=… #s=…"
            aria-label="Class link"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="primary" disabled={!text.trim()} onClick={() => join(text)}>
            যোগ দিন · join
          </button>
        </div>
        {canScan && (
          <div className="row">
            <button className="ghost" onClick={() => void scan()}>
              📷 {scanning ? 'স্ক্যান হচ্ছে… · scanning…' : 'QR স্ক্যান · scan the code'}
            </button>
          </div>
        )}
        {(scanning || (canScan && text === '')) && (
          <video ref={video} muted playsInline style={{ width: '100%', borderRadius: 12, display: scanning ? 'block' : 'none' }} />
        )}
        {!canScan && (
          <small>
            এই ব্রাউজারে ক্যামেরা স্ক্যানার নেই · this browser has no QR scanner; paste the link the teacher sent.
          </small>
        )}
        {note && <div className="result bad">{note}</div>}
        <small>
          কোনো ইন্টারনেট লাগে না — ক্লাস চলে শিক্ষকের নিজের নেটওয়ার্কে। · Nothing here needs the internet; the class
          runs on the teacher&apos;s own network.
        </small>
      </div>
    </div>
  );
}
