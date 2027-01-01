import { useState } from 'react';
import type { Classroom } from '../engine/classroom';

/**
 * The small things a teacher picks up: dice to roll with the class, a spinner for a random pick, a fraction bar
 * for the parts of a whole, and a clock for reading the time. Each lands on the board as ordinary objects, so one
 * undo removes it (ADR-113).
 */
export function ManipulativesPanel({ classroom }: { classroom?: Classroom }) {
  const [dice, setDice] = useState(2);
  const [faces, setFaces] = useState('১, ২, ৩, ৪');
  const [parts, setParts] = useState(4);
  const [time, setTime] = useState('03:00');
  const [note, setNote] = useState('');

  const roll = () => {
    const made = classroom?.addManipulative('dice', { count: dice }) ?? [];
    setNote(made.length ? '🎲 গড়াগড়ি · rolled' : 'বোর্ড নেই · no board');
  };
  const spin = () => {
    const made = classroom?.addManipulative('spinner', { faces: faces.split(/[,\u0964\n]/).map((face) => face.trim()) }) ?? [];
    setNote(made.length ? '🎯 ঘুরল · spun' : 'বোর্ড নেই · no board');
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
        <button type="button" className="chip" onClick={roll}>🎲 ছক্কা · Dice</button>
        <select className="chip" value={dice} onChange={(event) => setDice(Number(event.target.value))} title="কতটি · how many">
          {[1, 2, 3, 4, 5, 6].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>

      <div className="manip-row">
        <button type="button" className="chip" onClick={spin}>🎯 চাকা · Spinner</button>
        <input className="chip" value={faces} onChange={(event) => setFaces(event.target.value)} title="ঘরের নামগুলো · the faces" />
      </div>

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
