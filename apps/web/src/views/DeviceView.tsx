import { useEffect, useMemo, useRef, useState } from 'react';
import { deviceRows, deviceVerdict, readPointerHints, readSurface, touchFirst } from '../engine/device';
import { buildStamp } from '../build-stamp';

/**
 * "এই যন্ত্রে কী কাজ করে?" — the page the school opens after installing the APK or the Windows build.
 * Every row is a live probe of this browser/WebView, so the answer is about the device in the hand.
 */
export function DeviceView() {
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  const rows = useMemo(() => deviceRows(readSurface(window)), []);
  const writes = useMemo(() => {
    const hints = readPointerHints(window);
    const pen = (navigator as Navigator & { maxTouchPoints?: number }).maxTouchPoints ?? 0;
    return { touch: touchFirst(hints), pen };
  }, []);
  const verdict = deviceVerdict(rows);
  const [mic, setMic] = useState<'unknown' | 'granted' | 'refused'>('unknown');
  const [pad, setPad] = useState<{ kind: string; marks: number }>({ kind: '', marks: 0 });
  const padPath = useRef<{ x: number; y: number }[]>([]);
  const [padTrail, setPadTrail] = useState<string>('');

  // The pad answers the only question that matters for a finger: does this app get the touch at all,
  // and as what? It draws the same trail the board would, so a failure is visible on the phone itself.
  const padPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: Math.round(e.clientX - box.left), y: Math.round(e.clientY - box.top) };
  };
  const padStart = (e: React.PointerEvent<HTMLDivElement>) => {
    const at = padPoint(e);
    padPath.current = [at];
    setPadTrail(`${at.x},${at.y}`);
    setPad((p) => ({ kind: e.pointerType || 'pointer', marks: p.marks + 1 }));
  };
  const padMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    if (padPath.current.length === 0) return;
    padPath.current = [...padPath.current, padPoint(e)];
    setPadTrail(padPath.current.map((p) => `${p.x},${p.y}`).join(' '));
  };
  const padEnd = () => {
    padPath.current = [];
  };

  useEffect(() => {
    document.title = lang === 'bn' ? 'V-Class — এই যন্ত্রে কী কাজ করে' : 'V-Class — what works on this device';
  }, [lang]);

  const tryMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMic('granted');
    } catch {
      setMic('refused');
    }
  };

  return (
    <main className="device-page">
      <header className="device-head">
        <div>
          <h1>{lang === 'bn' ? 'এই যন্ত্রে কী কাজ করে' : 'What works on this device'}</h1>
          <p className="device-sub">
            {lang === 'bn'
              ? 'প্রতিটি সারি এই ব্রাউজারে সত্যিই পরীক্ষা করা — অনুমান নয়।'
              : 'Every row is a real test run in this browser — not a guess.'}
          </p>
        </div>
        <div className="device-head-pills">
          <span className={`device-pill ${verdict.teaching ? 'ok' : 'warn'}`}>
            {lang === 'bn' ? 'শিক্ষক' : 'teacher'}: {verdict.teaching ? (lang === 'bn' ? 'চলবে' : 'ready') : lang === 'bn' ? 'আংশিক' : 'partial'}
          </span>
          <span className={`device-pill ${verdict.learning ? 'ok' : 'warn'}`}>
            {lang === 'bn' ? 'শিক্ষার্থী' : 'student'}: {verdict.learning ? (lang === 'bn' ? 'চলবে' : 'ready') : lang === 'bn' ? 'আংশিক' : 'partial'}
          </span>
          <button type="button" className="device-lang" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>
            {lang === 'bn' ? 'EN' : 'বাং'}
          </button>
        </div>
      </header>

      <p className="device-draw">
        {lang === 'bn'
          ? writes.touch
            ? '✍ বোর্ডে আঙুল বা পেন দিয়েই লিখুন — বোর্ড খোলার সময় "চক" বেছে নেওয়া থাকে। সরাতে "হাত", মুছতে "ডাস্টার"।'
            : '✍ মাউস দিয়ে বোর্ডে লিখুন ও টেনে সরান; এই যন্ত্রে টাচ নেই।'
          : writes.touch
            ? '✍ Write on the board with a finger or a pen — the chalk tool is selected when the board opens. Use the hand tool to move, the duster to rub out.'
            : '✍ Write on the board with the mouse and drag to move things; this device has no touch.'}
      </p>

      <p className="device-score">
        {lang === 'bn'
          ? `${verdict.ok} / ${verdict.total} পরীক্ষা পাশ`
          : `${verdict.ok} of ${verdict.total} checks pass`}
      </p>

      <ul className="device-list">
        {rows.map((row) => (
          <li key={row.id} className={row.ok ? 'ok' : 'fail'}>
            <span className="mark" aria-hidden="true">{row.ok ? '✓' : '✕'}</span>
            <span className="text">
              <strong>{lang === 'bn' ? row.label.bn : row.label.en}</strong>
              <small>{lang === 'bn' ? row.label.en : row.label.bn}</small>
              {!row.ok && <em>{lang === 'bn' ? row.need.bn : row.need.en}</em>}
            </span>
          </li>
        ))}
      </ul>

      <section className="device-draw-pad">
        <h2>{lang === 'bn' ? 'আঙুল / পেন পরীক্ষা (এখানে আঁকুন)' : 'Finger / pen test (draw here)'}</h2>
        <div
          className="device-pad"
          role="img"
          aria-label={lang === 'bn' ? 'আঁকার জায়গা' : 'drawing area'}
          onPointerDown={padStart}
          onPointerMove={padMove}
          onPointerUp={padEnd}
          onPointerCancel={padEnd}
          onPointerLeave={padEnd}
        >
          {padTrail ? (
            <svg viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden>
              <polyline
                points={padTrail}
                fill="none"
                stroke="currentColor"
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
        </div>
        <p>
          {pad.kind === ''
            ? lang === 'bn'
              ? 'এখানে আঙুল বা পেন দিয়ে একটা দাগ টানুন।'
              : 'Drag a finger or a pen here.'
            : lang === 'bn'
              ? `✓ ইনপুট পাওয়া গেছে: ${pad.kind} · টান ${pad.marks}`
              : `✓ input seen: ${pad.kind} · stroke ${pad.marks}`}
        </p>
        <p className="device-build">{`build v${buildStamp()}`}</p>
      </section>

      <section className="device-mic">
        <h2>{lang === 'bn' ? 'মাইক অনুমতি (একবার চাপুন)' : 'Microphone permission (tap once)'}</h2>
        <button type="button" onClick={() => void tryMic()} className="device-try">
          {lang === 'bn' ? 'মাইক পরীক্ষা করুন' : 'Test the microphone'}
        </button>
        <p>
          {mic === 'granted'
            ? lang === 'bn'
              ? '✓ মাইক কাজ করছে — ক্লাসে শিক্ষকের কণ্ঠ যাবে।'
              : '✓ The microphone works — the class will hear the teacher.'
            : mic === 'refused'
              ? lang === 'bn'
                ? '✕ মাইকের অনুমতি মেলেনি — ব্রাউজার/ফোনের সেটিংসে V-Class-কে মাইক দিন।'
                : '✕ Permission was refused — allow the microphone for V-Class in the browser or phone settings.'
              : lang === 'bn'
                ? 'অনুমতি চাইলে "Allow" চাপুন।'
                : 'Press "Allow" when the browser asks.'}
        </p>
      </section>

      <footer className="device-foot">
        <a href="./">{lang === 'bn' ? 'শিক্ষকের ক্লাসে ফিরুন' : 'Back to the classroom'}</a>
        <span>
          {lang === 'bn'
            ? 'ফোন থেকে স্ক্রিন শেয়ার হয় না — ল্যাপটপ থেকে স্ক্রিন দেখান। স্কুলের সার্ভার চালু থাকতে হবে।'
            : 'A phone cannot present a screen — present from a laptop. The school server must be running.'}
        </span>
      </footer>
    </main>
  );
}
