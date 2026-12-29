import { useEffect, useMemo, useRef, useState } from 'react';
import { createSpeechEngine } from '../engine/speech';
import { pushMouthLevel } from '../engine/lipsync';
import { visemeTimeline, VisemePlayer } from '../engine/visemes';

/**
 * Browser-owned TTS. The host OS supplies the Bengali/English voice; V-Class ships no neural voice
 * model. The mouth follows a deterministic viseme estimate from the spoken text, not a measured
 * phoneme alignment — the card says so and does not claim a model-grade lip sync.
 */
export function SpeechCard({ lang }: { lang: 'bn' | 'en' | 'mixed' }) {
  const engine = useMemo(() => createSpeechEngine(), []);
  const mouth = useRef(new VisemePlayer());
  const [text, setText] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => () => mouth.current.stop(), []);

  const speak = () => {
    if (!text.trim()) {
      setNote('কথা লিখুন · type what the virtual teacher should say');
      return;
    }
    const spokenLang = lang === 'en' ? 'en' : 'bn';
    const timeline = visemeTimeline(text, spokenLang);
    const ok = engine.speak(text, spokenLang, () => {
      mouth.current.stop();
      setNote('');
    });
    if (ok) mouth.current.start(timeline, pushMouthLevel);
    setNote(
      ok
        ? 'বলছে… · speaking… (approximate visemes)'
        : 'এই ব্রাউজারে Bengali/English voice নেই · no browser voice is available',
    );
  };

  return (
    <section className="card speech-card">
      <h3>ভার্চুয়াল শিক্ষকের কণ্ঠ · virtual teacher voice</h3>
      <p>
        <small>
          ব্রাউজার/OS-এর voice ব্যবহার হয়; কোনো model ডাউনলোড হয় না। বাংলা voice না থাকলে ইংরেজি voice দিয়ে পড়ার
          চেষ্টা হবে। · Uses the browser/OS voice; no model is downloaded. If Bengali is unavailable, the
          host may fall back.
        </small>
      </p>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={3}
        maxLength={600}
        placeholder="আজ আমরা ভগ্নাংশ শিখব…"
        aria-label="Virtual teacher speech"
      />
      <div className="row">
        <button type="button" className="primary" onClick={speak}>
          ▶ বলাও · speak
        </button>
        <button
          type="button"
          onClick={() => {
            engine.stop();
            mouth.current.stop();
          }}
        >
          থামাও · stop
        </button>
      </div>
      {note && <small className="speech-note">{note}</small>}
    </section>
  );
}
