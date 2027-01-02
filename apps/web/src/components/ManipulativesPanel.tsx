import { useEffect, useRef, useState } from 'react';
import type { Classroom } from '../engine/classroom';
import { diceRandom, rollFrames, spinFaces, spinRandom } from '../engine/manipulatives';

/** The six faces as the glyphs a class reads off a die. */
const DIE_GLYPHS = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/**
 * The small things a teacher picks up: dice to roll with the class, a spinner for a random pick, a fraction bar
 * for the parts of a whole, and a clock for reading the time. Each lands on the board as ordinary objects, so one
 * undo removes it (ADR-113).
 *
 * The dice and the wheel now move before they answer: the panel plays the frames the engine rolled, and the
 * face the class watched last is the face written on the board, because the same roll is handed to the builder.
 */
export function ManipulativesPanel({ classroom }: { classroom?: Classroom }) {
  const [dice, setDice] = useState(2);
  const [faces, setFaces] = useState('১, ২, ৩, ৪');
  const [parts, setParts] = useState(4);
  const [time, setTime] = useState('03:00');
  const [note, setNote] = useState('');
  const [tumble, setTumble] = useState('');
  const [spinning, setSpinning] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const play = (frames: string[], done: () => void) => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    frames.forEach((frame, index) => {
      const id = window.setTimeout(
        () => {
          setTumble(frame);
          if (index === frames.length - 1) done();
        },
        60 + index * 90,
      );
      timers.current.push(id);
    });
  };

  const roll = () => {
    if (!classroom || spinning) return;
    const facesRolled = rollFrames(dice, 12);
    const last = facesRolled[facesRolled.length - 1];
    setSpinning(true);
    play(
      facesRolled.map((frame) => frame.map((face) => DIE_GLYPHS[face - 1]).join(' ')),
      () => {
        const made = classroom.addManipulative('dice', { count: dice, random: diceRandom(last) });
        setSpinning(false);
        setNote(made.length ? `🎲 ${last.join(' + ')} = ${last.reduce((sum, face) => sum + face, 0)}` : 'বোর্ড নেই · no board');
      },
    );
  };

  const spin = () => {
    if (!classroom || spinning) return;
    const options = faces.split(/[,\u0964\n]/).map((face) => face.trim()).filter(Boolean);
    if (options.length === 0) {
      setNote('কোনো ঘর নেই · no faces');
      return;
    }
    const path = spinFaces(options, 14);
    const landed = path[path.length - 1];
    setSpinning(true);
    play(path, () => {
      const made = classroom.addManipulative('spinner', { faces: options, random: spinRandom(options, landed) });
      setSpinning(false);
      setNote(made.length ? `🎯 ${landed}` : 'বোর্ড নেই · no board');
    });
  };

  const bar = () => {
    const made = classroom?.addManipulative('fraction', { parts }) ?? [];
    setNote(made.length ? `ভগ্নাংশ ${parts} ভাগ · ${parts} parts` : 'বোর্ড নেই · no board');
  };
  const clock = () => {
    const [hour, minute] = time.split(':').map((value) => Number(value));
    const made = classroom?.addManipulative('clock', { hour, minute }) ?? [];
    setNote(made.length ? `ঘড়ি ${time}` : 'বোর্ড নেই · no board');
  };

  return (
    <section className="panel manipulatives" aria-label="হাতের উপকরণ · Manipulatives">
      <header className="panel-head">
        <span>🎲 উপকরণ · Manipulatives</span>
      </header>

      <div className="manip-row">
        <button type="button" className="chip" onClick={roll} disabled={spinning}>🎲 ছক্কা · Dice</button>
        <select className="chip" value={dice} onChange={(event) => setDice(Number(event.target.value))} title="কতটি · how many">
          {[1, 2, 3, 4, 5, 6].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>

      <div className="manip-row">
        <button type="button" className="chip" onClick={spin} disabled={spinning}>🎯 চাকা · Spinner</button>
        <input className="chip" value={faces} onChange={(event) => setFaces(event.target.value)} title="ঘরের নামগুলো · the faces" />
      </div>

      {tumble && (
        <p className="manip-tumble" aria-live="polite" role="status">
          {tumble}
        </p>
      )}

      <div className="manip-row">
        <button type="button" className="chip" onClick={bar}>▭ ভগ্নাংশ · Fraction</button>
        <select className="chip" value={parts} onChange={(event) => setParts(Number(event.target.value))} title="কত ভাগ · how many parts">
          {[2, 3, 4, 5, 6, 8, 10, 12].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>

      <div className="manip-row">
        <button type="button" className="chip" onClick={clock}>🕒 ঘড়ি · Clock</button>
        <input className="chip" type="time" value={time} onChange={(event) => setTime(event.target.value)} title="সময় · the time" />
      </div>

      {note && <p className="status">{note}</p>}
      <p className="hint">সবই সাধারণ বোর্ড-বস্তু · everything is an ordinary board object, so one undo removes it</p>
    </section>
  );
}
