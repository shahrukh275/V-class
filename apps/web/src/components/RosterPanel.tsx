import { useState } from 'react';
import type { Classroom } from '../engine/classroom';
import {
  buildRoster,
  loadRoster,
  parseNameList,
  publishRosterToGateway,
  rosterCsv,
  saveRoster,
  type Roster,
} from '../roster';
import { saveBlob } from '../save-file';

/**
 * The class roll and its join codes (ADR-116). No accounts: the teacher types the names once, every student gets a
 * six-character code, and the roll prints or downloads as a sheet the class can stick on the wall.
 */
export function RosterPanel({ classroom, room }: { classroom?: Classroom; room: string }) {
  const [names, setNames] = useState('');
  const [roster, setRoster] = useState<Roster | null>(() => loadRoster(room));
  const [note, setNote] = useState('');

  const make = async () => {
    const parsed = parseNameList(names);
    // with a gateway the roll lives on the server, so a student's token can name them for every write (ADR-117)
    try {
      const published = await publishRosterToGateway(parsed);
      if (published) {
        setRoster(published);
        setNames('');
        setNote(`${published.entries.length} জনের রোল সার্ভারে · roll is on the gateway`);
        return;
      }
    } catch (error) {
      setNote(`রোল হয়নি · ${error instanceof Error ? error.message : 'the roll was refused'}`);
      return;
    }
    const result = buildRoster(room, parsed);
    if (result.refused) {
      setNote(`একই নাম দুইবার · the same name twice: ${result.duplicates.join(', ')} — যোগ করে আলাদা করুন`);
      return;
    }
    if (result.roster.entries.length === 0) {
      setNote('নাম লিখুন · type the class names first');
      return;
    }
    saveRoster(result.roster);
    setRoster(result.roster);
    setNames('');
    setNote(`${result.roster.entries.length} জনের রোল তৈরি · roll ready`);
  };

  const download = () => {
    if (!roster) return;
    const blob = new Blob([rosterCsv(roster)], { type: 'text/csv;charset=utf-8' });
    void saveBlob(blob, `roll-${room}.csv`);
    setNote('রোল নামানো হয়েছে · roll downloaded');
  };

  return (
    <section className="panel roster" aria-label="শ্রেণি-তালিকা · Class roll">
      <header className="panel-head">
        <span>🧾 রোল · Class roll</span>
        {roster && <span className="page-count">{roster.entries.length} জন · students</span>}
      </header>

      <textarea
        className="chip roster-names"
        rows={3}
        value={names}
        onChange={(event) => setNames(event.target.value)}
        placeholder="প্রতি লাইনে একটি নাম · one name per line"
        aria-label="শিক্ষার্থীদের নাম · student names"
      />
      <div className="manip-row">
        <button type="button" className="chip" onClick={make}>
          {roster ? '↻ নতুন রোল · Rebuild' : '✓ রোল বানাও · Build roll'}
        </button>
        {roster && (
          <button type="button" className="chip" onClick={download}>
            ⬇ CSV
          </button>
        )}
      </div>

      {roster && (
        <ol className="roster-list">
          {roster.entries.map((entry) => (
            <li key={entry.id}>
              <span className="roster-roll">{entry.roll}</span>
              <span className="roster-name">{entry.name}</span>
              <code className="roster-code">{entry.code}</code>
            </li>
          ))}
        </ol>
      )}

      {note && <p className="status">{note}</p>}
      <p className="hint">
        কোডই ছাত্রের পরিচয় · the code is the student&apos;s identity for a check-in, a quiz and homework — it is a
        classroom key, not an account {classroom ? '' : ''}
      </p>
    </section>
  );
}
