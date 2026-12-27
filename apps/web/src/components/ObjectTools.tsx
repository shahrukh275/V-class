import type { Classroom } from '../engine/classroom';

const INKS = ['#12263a', '#c2261f', '#1d7dfa', '#0a7d43', '#b45309'];
const HIGHLIGHT = '#fde68a';

/**
 * What a teacher reaches for while the class is running: turn it, copy it, colour it.
 *
 * It acts only on the selected object, and every button is a real board change (one undo step). With
 * nothing selected the row says so instead of pretending a click did something.
 */
export function ObjectTools({ classroom, selectedId }: { classroom: Classroom; selectedId: string | null }) {
  if (!selectedId) {
    return (
      <div className="object-tools object-tools-idle">
        <small>কোনো লেখা/ছবি বাছা হয়নি · select something on the board to turn, copy or colour it</small>
      </div>
    );
  }

  const object = classroom.board.live().find((o) => o.id === selectedId);
  const rotation = object?.geometry.rotation ?? 0;

  return (
    <div className="object-tools">
      <button onClick={() => classroom.rotateObject(selectedId, -15)} title="turn 15° left">
        ↺ 15°
      </button>
      <button onClick={() => classroom.rotateObject(selectedId, 15)} title="turn 15° right">
        ↻ 15°
      </button>
      <button onClick={() => classroom.rotateObject(selectedId, 90)} title="turn 90°">
        90°
      </button>
      <span className="object-tools-value">{rotation}°</span>
      <span className="object-tools-sep" />
      <button onClick={() => classroom.duplicateObject(selectedId)} title="copy this here">
        copy
      </button>
      <span className="object-tools-sep" />
      {INKS.map((ink) => (
        <button
          key={ink}
          className="swatch"
          style={{ background: ink }}
          onClick={() => classroom.setInk(selectedId, ink)}
          title={`write in ${ink}`}
          aria-label={`ink ${ink}`}
        />
      ))}
      <button
        className={object?.style.highlight ? 'swatch swatch-on' : 'swatch swatch-off'}
        onClick={() => classroom.setHighlight(selectedId, object?.style.highlight ? null : HIGHLIGHT)}
        title="highlight this"
      >
        highlight
      </button>
    </div>
  );
}
