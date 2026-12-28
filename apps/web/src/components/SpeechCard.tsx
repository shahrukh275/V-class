import { useMemo, useState } from 'react';
import { createSpeechEngine } from '../engine/speech';

/**
 * Browser-owned TTS. The host OS supplies the Bengali/English voice; V-Class ships no neural voice
 * model, so this card is honest about availability and does not claim lip-sync.
 */
export function SpeechCard({ lang }: { lang: 'bn' | 'en' | 'mixed' }) {
  const engine = useMemo(() => createSpeechEngine(), []);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');

  const speak = () => {
    if (!text.trim()) {
      setNote('কথা লিখুন · type what the virtual teacher should say');
      return;
    }
    const ok = engine.speak(text, lang === 'en' ? 'en' : 'bn', () => setNote(''));
    setNote(ok ? 'বলছে… · speaking…' : 'এই ব্রাউজারে Bengali/English voice নেই · no browser voice is available');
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
          🔊 বলাও · speak
        </button>
        <button type="button" onClick={() => engine.stop()}>
          থামাও · stop
        </button>
      </div>
      {note && <small className="speech-note">{note}</small>}
    </section>
  );
}
