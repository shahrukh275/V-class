import { useState } from 'react';
import type { Classroom } from '../engine/classroom';
import type { ConnectorRoute } from '../engine/connectors';
import { READ_RATES, readObjects } from '../engine/read-aloud';
import { LETTERS } from '../engine/handwriting';

const INKS = ['#12263a', '#c2261f', '#1d7dfa', '#0a7d43', '#b45309'];
const HIGHLIGHT = '#fde68a';

/**
 * What a teacher reaches for while the class is running: turn it, copy it, colour it, size it.
 *
 * It acts on the whole selection (shift-click adds an object), and every change is one board step, so
 * one undo takes the gesture back. With nothing selected the row says so instead of pretending.
 */
/** The route cycle the connector button walks: straight → elbow → curve → straight (ADR-148). */
const NEXT_ROUTE: Record<ConnectorRoute, ConnectorRoute> = { straight: 'elbow', elbow: 'curve', curve: 'straight' };
const NEXT_ROUTE_LABEL: Record<ConnectorRoute, string> = {
  straight: '⌐ কোণা করো · Elbow',
  elbow: '◠ বাঁকা করো · Curve',
  curve: '⟶ সোজা করো · Straighten',
};

export function ObjectTools({ classroom }: { classroom: Classroom }) {
  const selected = classroom.selected;
  const [rate, setRate] = useState(0.8);
  const [note, setNote] = useState('');

  if (selected.length === 0) {
    return (
      <div className="object-tools object-tools-idle">
        <small>
          কিছু বাছা হয়নি · drag a line to pull it out; tap a block and use the arrows to move
          it; or drag empty board to pick several lines
        </small>
      </div>
    );
  }

  const first = classroom.board.live().find((o) => o.id === selected[0]);
  const rotation = first?.geometry.rotation ?? 0;
  const fontSize = first?.style.fontSize ?? 30;
  const objects = selected.map((id) => classroom.board.live().find((o) => o.id === id)).filter(Boolean);
  const connector = selected.length === 1 ? classroom.board.live().find((o) => o.id === selected[0] && o.connector) : undefined;
  const allHighlighted = objects.every((o) => o?.style.highlight);
  const allLocked = objects.length > 0 && objects.every((o) => o?.locked);
  const anyGrouped = objects.some((o) => o?.group);

  return (
    <div className="object-tools">
      {classroom.placingSelection && (
        <span className="object-tools-hint">
          বোর্ডে নতুন জায়গা ছোঁও · tap the new place on the board
        </span>
      )}
      <span className="object-tools-count">
        {selected.length > 1 ? `${selected.length} বাছা · selected` : '1 বাছা · selected'}
      </span>
      {note && <span className="object-tools-hint">{note}</span>}
      {objects.some((object) => object?.type === 'stroke') && (
        <>
          <button
            className="chip"
            title="হাতে লেখা অঙ্ক পড়ো · read the selected chalk as a digit"
            onClick={() => {
              const stroke = objects.find((object) => object?.type === 'stroke');
              if (!stroke) return;
              const read = classroom.readHandwriting(stroke.id);
              setNote(read ? `পড়া হয়েছে · read as ${read.text}` : 'বুঝতে পারিনি · not sure, the ink stays');
            }}
          >
            ✍ অঙ্ক পড়ো · Read digit
          </button>
          <button
            className="chip"
            title="হাতে লেখা বড় হাতের অক্ষর পড়ো · read the selected chalk as a capital letter"
            onClick={() => {
              const stroke = objects.find((object) => object?.type === 'stroke');
              if (!stroke) return;
              const read = classroom.readLetter(stroke.id);
              setNote(read ? `পড়া হয়েছে · read as ${read.text}` : 'বুঝতে পারিনি · not sure, the ink stays');
            }}
          >
            🅰 অক্ষর পড়ো · Read letter
          </button>
          <select
            className="chip"
            defaultValue=""
            title="এই হাতের লেখাটা কোন অঙ্ক বা অক্ষর, শেখাও · teach the recogniser this stroke"
            onChange={(event) => {
              const value = event.target.value;
              event.target.value = '';
              const stroke = objects.find((object) => object?.type === 'stroke');
              if (!stroke || value === '') return;
              const ok = classroom.teachHandwriting(stroke.id, /^[0-9]$/.test(value) ? Number(value) : value);
              setNote(ok ? `শেখানো হয়েছে · taught ${value}` : 'শেখানো গেল না · could not teach');
            }}
          >
            <option value="">✎ শেখাও · Teach…</option>
            <optgroup label="অঙ্ক · digits">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                <option key={digit} value={digit}>
                  {digit}
                </option>
              ))}
            </optgroup>
            <optgroup label="অক্ষর · letters">
              {LETTERS.map((letter) => (
                <option key={letter} value={letter}>
                  {letter}
                </option>
              ))}
            </optgroup>
          </select>
        </>
      )}
      {objects.some((object) => object?.type === 'shape') && (
        <label className="chip" title="আকৃতিতে ছবি বসাও · fill the selected shape with a local picture">
          🖼 ছবি ভরো · Fill
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              const shape = objects.find((object) => object?.type === 'shape');
              if (!file || !shape) return;
              const reader = new FileReader();
              reader.onload = () => {
                const src = String(reader.result ?? '');
                const ok = classroom.fillShape(shape.id, src, file.name || 'ছবি');
                setNote(ok ? 'ছবি বসেছে · filled' : 'ছবি বসানো গেল না · could not fill');
              };
              reader.readAsDataURL(file);
            }}
          />
        </label>
      )}
      {selected.length === 2 && (
        <>
          <button
            onClick={() => {
              const result = classroom.connectSelection('straight');
              setNote(result.message);
            }}
            title="এই দুটি বস্তুকে সোজা তীর দিয়ে জোড়ো · join the two objects with a straight arrow that follows them"
          >
            ⟶ জোড়ো · Connect
          </button>
          <button
            onClick={() => {
              const result = classroom.connectSelection('elbow');
              setNote(result.message);
            }}
            title="কোণা তীর দিয়ে জোড়ো · join the two objects with an arrow that turns once"
          >
            ⌐ কোণা · Elbow
          </button>
        </>
      )}
      {connector && (
        <>
          <button
            onClick={() => {
              const next = NEXT_ROUTE[connector.connector?.route ?? 'straight'];
              const ok = classroom.setConnectorRoute(connector.id, next);
              setNote(ok ? `${{ straight: 'সোজা হয়েছে · now straight', elbow: 'কোণা হয়েছে · now an elbow', curve: 'বাঁকা হয়েছে · now a curve' }[next]}` : 'বদলানো গেল না · could not change');
            }}
            title="তীরটা সোজা, কোণা বা বাঁকা — বদলাও · switch this arrow between straight, an elbow and a curve"
          >
            {NEXT_ROUTE_LABEL[connector.connector?.route ?? 'straight']}
          </button>
          <input
            className="chip object-caption"
            defaultValue={connector.connector?.caption ?? ''}
            placeholder="তীরের লেখা · label"
            title="তীরের পাশে লেখা · a caption beside the arrow"
            onBlur={(event) => {
              const caption = event.target.value.trim();
              const ok = classroom.setConnectorCaption(connector.id, caption);
              setNote(ok ? (caption ? `লেখা হলো · ${caption}` : 'লেখা মুছল · label cleared') : 'লেখা গেল না · could not label');
            }}
          />
        </>
      )}
      <span className="object-tools-label">পড়ো · read</span>
      <button
        onClick={() => {
          const spoken = readObjects(objects.filter(Boolean) as never, classroom.lang, rate);
          setNote(spoken ? `পড়া হচ্ছে · reading ${spoken} বস্তু` : 'এই ডিভাইসে কণ্ঠ নেই · no voice on this device');
        }}
        title="বাছা অংশ পড়ে শোনাও · read the selection out loud with the host voice"
      >
        🔊 পড়ো · Read
      </button>
      <select className="chip" value={rate} onChange={(event) => setRate(Number(event.target.value))} title="গতি · speed">
        {READ_RATES.map((value) => (
          <option key={value} value={value}>
            {value}×
          </option>
        ))}
      </select>
      <span className="object-tools-label">সরাও · move</span>
      <button
        className={classroom.placingSelection ? 'active' : ''}
        onClick={() => (classroom.placingSelection ? classroom.cancelMoveSelection() : classroom.beginMoveSelection())}
        title="বোর্ডে নতুন জায়গা ছোঁও · tap the new place on the board, or cancel"
      >
        {classroom.placingSelection ? 'বাতিল · Cancel' : 'এখানে সরাও · Move here'}
      </button>
      <button onClick={() => classroom.nudgeSelection(-40, 0)} title="move the selection left · বাঁয়ে">
        ←
      </button>
      <button onClick={() => classroom.nudgeSelection(40, 0)} title="move the selection right · ডানে">
        →
      </button>
      <button onClick={() => classroom.nudgeSelection(0, -40)} title="move the selection up · উপরে">
        ↑
      </button>
      <button onClick={() => classroom.nudgeSelection(0, 40)} title="move the selection down · নিচে">
        ↓
      </button>
      {classroom.selectionHasMultilineText && (
        <button
          onClick={() => classroom.splitSelectionIntoLines()}
          title="প্রতিটি লাইন আলাদা করুন · split this paragraph into one line per object, then move any line on its own"
        >
          ভাঙো · Split lines
        </button>
      )}
      <span className="object-tools-sep" />
      <button onClick={() => classroom.rotateSelection(-15)} title="turn 15° left">
        ↺ 15°
      </button>
      <button onClick={() => classroom.rotateSelection(15)} title="turn 15° right">
        ↻ 15°
      </button>
      <button onClick={() => classroom.rotateSelection(90)} title="turn 90°">
        90°
      </button>
      <span className="object-tools-value">{rotation}°</span>
      <span className="object-tools-sep" />
      <button onClick={() => classroom.sizeSelection(-4)} title="smaller text">
        A−
      </button>
      <span className="object-tools-value">{fontSize}</span>
      <button onClick={() => classroom.sizeSelection(4)} title="bigger text">
        A+
      </button>
      <span className="object-tools-sep" />
      <button onClick={() => selected.forEach((id) => classroom.duplicateObject(id))} title="copy these here">
        copy
      </button>
      <span className="object-tools-sep" />
      <button onClick={() => classroom.toggleLockSelection()} title="lock · তালা" aria-pressed={allLocked}>
        {allLocked ? 'unlock' : 'lock'}
      </button>
      <button onClick={() => classroom.bringSelectionToFront()} title="bring to front · সামনে">
        front
      </button>
      <button onClick={() => classroom.sendSelectionToBack()} title="send to back · পিছনে">
        back
      </button>
      {selected.length > 1 && (
        <button onClick={() => classroom.groupSelection()} title="group · গ্রুপ">
          group
        </button>
      )}
      {anyGrouped && (
        <button onClick={() => classroom.ungroupSelection()} title="ungroup · গ্রুপ ভাঙো">
          ungroup
        </button>
      )}
      <span className="object-tools-sep" />
      {INKS.map((ink) => (
        <button
          key={ink}
          className="swatch"
          style={{ background: ink }}
          onClick={() => classroom.inkSelection(ink)}
          title={`write in ${ink}`}
          aria-label={`ink ${ink}`}
        />
      ))}
      <button
        className={allHighlighted ? 'swatch swatch-on' : 'swatch swatch-off'}
        onClick={() => classroom.highlightSelection(allHighlighted ? null : HIGHLIGHT)}
        title="highlight the selection"
      >
        highlight
      </button>
      {selected.length > 1 && (
        <>
          <span className="object-tools-sep" />
          <span className="object-tools-label">সারি · align</span>
          <button onClick={() => classroom.alignSelection('left')} title="align left · বামে">
            ⇤
          </button>
          <button onClick={() => classroom.alignSelection('center')} title="align centre · মাঝে">
            ↔
          </button>
          <button onClick={() => classroom.alignSelection('right')} title="align right · ডানে">
            ⇥
          </button>
          <button onClick={() => classroom.alignSelection('top')} title="align top · উপরে">
            ⤒
          </button>
          <button onClick={() => classroom.alignSelection('middle')} title="align middle · মাঝ বরাবর">
            ↕
          </button>
          <button onClick={() => classroom.alignSelection('bottom')} title="align bottom · নিচে">
            ⤓
          </button>
        </>
      )}
      {selected.length > 2 && (
        <>
          <span className="object-tools-sep" />
          <span className="object-tools-label">সমান ফাঁক · distribute</span>
          <button onClick={() => classroom.distributeSelection('horizontal')} title="even gaps horizontally · আড়াআড়ি">
            ⇹
          </button>
          <button onClick={() => classroom.distributeSelection('vertical')} title="even gaps vertically · খাড়া">
            ⇳
          </button>
        </>
      )}
    </div>
  );
}
