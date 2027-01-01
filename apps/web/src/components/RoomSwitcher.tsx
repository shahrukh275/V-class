import { useState } from 'react';
import type { Classroom } from '../engine/classroom';
import { roomBook, saveRoom } from '../engine/rooms';
import { readRelayConfig, saveRelayConfig } from '../relay';

/**
 * Several rooms in one tab. The board in front of the teacher is saved under its room, the chosen room's class
 * is loaded, and the relay is pointed at the new room so the class that is open is the class that is shared.
 */
export function RoomSwitcher({ classroom }: { classroom: Classroom }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');

  const go = (room: string) => {
    const trimmed = room.trim();
    if (!trimmed) return;
    if (!classroom.switchRoom(trimmed)) {
      setNote('এই ঘরেই আছেন · already in this room');
      return;
    }
    saveRoom(trimmed, classroom.snapshot());
    const relay = readRelayConfig();
    // the same server and the same token, a different room: the publisher follows the config change
    if (relay) saveRelayConfig({ ...relay, room: trimmed });
    setOpen(false);
    setName('');
    setNote(`এখন ঘর: ${trimmed} · now in ${trimmed}`);
  };

  return (
    <div className="room-switcher">
      <button type="button" className={open ? 'on' : ''} onClick={() => setOpen((current) => !current)} aria-expanded={open}>
        🚪 ঘর · rooms
      </button>
      {open && (
        <div className="room-switcher-sheet">
          <strong>খোলা ঘর বদলান · switch the open room</strong>
          <div className="room-switcher-row">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="ঘরের নাম · room name"
              aria-label="ঘরের নাম · room name"
            />
            <button type="button" onClick={() => go(name)}>
              খোলো · open
            </button>
          </div>
          <ul>
            {roomBook().map((entry) => (
              <li key={entry.room}>
                <button type="button" onClick={() => go(entry.room)} aria-pressed={entry.room === classroom.room}>
                  {entry.room === classroom.room ? '● ' : ''}
                  {entry.title || entry.room}
                  {entry.subject ? ` · ${entry.subject}` : ''} · {entry.objects}
                </button>
              </li>
            ))}
            {roomBook().length === 0 && <li className="room-switcher-empty">এখনো একটিই ঘর · only this room so far</li>}
          </ul>
          <small>
            প্রতিটি ঘরের বোর্ড আলাদা করে এই ব্রাউজারে রাখা হয়। · Each room's board is kept separately in this
            browser; nothing is uploaded.
          </small>
        </div>
      )}
      {note && <small className="room-switcher-note">{note}</small>}
    </div>
  );
}
