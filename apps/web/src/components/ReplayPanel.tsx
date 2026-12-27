import { useEffect, useRef, useState } from 'react';
import type { Classroom } from '../engine/classroom';
import { createReplayer, type Tape } from '../replay';

/**
 * Lesson replay. The teacher walks the tape of the class and then returns to the live board exactly
 * where they left it; replay never edits the tape.
 */
export function ReplayPanel({ classroom, tape }: { classroom: Classroom; tape: Tape }) {
  const [count, setCount] = useState(tape.size());
  const [cursor, setCursor] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const replayer = useRef(createReplayer(tape, (s) => classroom.load(s), () => classroom.snapshot()));

  // the tape grows as the class runs; show that without re-rendering the whole board
  useEffect(() => {
    const timer = window.setInterval(() => setCount(tape.size()), 1000);
    return () => window.clearInterval(timer);
  }, [tape]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const next = replayer.current.index() + 1;
      if (next >= tape.size()) {
        setPlaying(false);
        return;
      }
      replayer.current.show(next);
      setCursor(next);
    }, 700);
    return () => window.clearInterval(timer);
  }, [playing, tape]);

  const enter = () => {
    replayer.current.enter();
    setCursor(replayer.current.index());
  };

  const scrub = (index: number) => {
    if (!replayer.current.active()) replayer.current.enter();
    replayer.current.show(index);
    setCursor(index);
  };

  const exit = () => {
    setPlaying(false);
    replayer.current.exit();
    setCursor(-1);
  };

  const active = cursor >= 0;

  return (
    <div className="panel">
      <h3>Replay</h3>
      {!active ? (
        <div className="row">
          <button onClick={enter} disabled={count === 0}>
            পুনরায় দেখুন / Replay lesson
          </button>
          <small>{count} frame{count === 1 ? '' : 's'} recorded</small>
        </div>
      ) : (
        <>
          <input
            type="range"
            min={0}
            max={Math.max(0, count - 1)}
            value={cursor}
            onChange={(e) => scrub(Number(e.target.value))}
            aria-label="Replay position"
          />
          <div className="row">
            <button onClick={() => setPlaying((p) => !p)}>{playing ? 'থামাও / Pause' : 'চালাও / Play'}</button>
            <button className="ghost" onClick={exit}>
              ফিরে যাও / Back to live
            </button>
            <small>
              frame {cursor + 1} / {count}
            </small>
          </div>
        </>
      )}
      <small className="hint">
        রিপ্লে কেবল দেখায় — বোর্ড বদলায় না। ফিরে গেলে আগের অবস্থাই থাকে। / Replay only looks; the live board
        is restored when you go back.
      </small>
    </div>
  );
}
