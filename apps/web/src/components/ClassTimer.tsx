import { useEffect, useMemo, useState } from 'react';

const PRESETS = [1, 3, 5, 10];

function clock(total: number): string {
  const safe = Math.max(0, Math.round(total));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/**
 * A classroom timer that lives over the board, not on it: it is never saved into the lesson and
 * never sent to a student. The deadline is a timestamp, so a throttled background tab still ends
 * at the right second.
 */
export function ClassTimer({ onClose }: { onClose: () => void }) {
  const [preset, setPreset] = useState(5);
  const [left, setLeft] = useState(preset * 60);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const finished = left <= 0;
  const running = endsAt !== null;

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const next = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(next);
      if (next === 0) setEndsAt(null);
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [endsAt]);

  const label = useMemo(() => clock(left), [left]);

  return (
    <section className={`class-timer${finished ? ' class-timer-done' : ''}`} aria-label="ক্লাস টাইমার · class timer">
      <header>
        <strong>⏱ ক্লাস টাইমার · Class timer</strong>
        <button type="button" onClick={onClose} aria-label="বন্ধ · close">×</button>
      </header>
      <div className="class-timer-clock" aria-live="polite">{finished ? 'সময় শেষ · Time up' : label}</div>
      <div className="class-timer-presets">
        {PRESETS.map((minute) => (
          <button
            key={minute}
            type="button"
            className={preset === minute && !running ? 'on' : ''}
            onClick={() => {
              setPreset(minute);
              setEndsAt(null);
              setLeft(minute * 60);
            }}
          >
            {minute} মিনিট
          </button>
        ))}
      </div>
      <div className="class-timer-actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (running) setEndsAt(null);
            else if (left > 0) setEndsAt(Date.now() + left * 1000);
            else {
              setLeft(preset * 60);
              setEndsAt(Date.now() + preset * 60 * 1000);
            }
          }}
        >
          {running ? 'বিরতি · Pause' : finished ? 'আবার · Restart' : 'শুরু · Start'}
        </button>
        <button
          type="button"
          onClick={() => {
            setEndsAt(null);
            setLeft(preset * 60);
          }}
        >
          রিসেট · Reset
        </button>
      </div>
    </section>
  );
}
