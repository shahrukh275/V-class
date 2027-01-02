import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Classroom } from '../engine/classroom';
import {
  buildRoster,
  loadRoster,
  parseNameList,
  publishRosterToGateway,
  removeFromRoster,
  ROTATE_REASONS,
  rosterCardLink,
  rosterCsv,
  rotateEveryRosterCode,
  rotateRosterCode,
  saveRoster,
  type Roster,
} from '../roster';
import { printPageNative, saveBlob } from '../save-file';
import { lastShareLink } from '../share';

/**
 * The class roll and its join codes (ADR-116). No accounts: the teacher types the names once, every student gets a
 * six-character code, and the roll prints or downloads as a sheet the class can stick on the wall.
 */
export function RosterPanel({ classroom, room }: { classroom?: Classroom; room: string }) {
  const [names, setNames] = useState('');
  const [roster, setRoster] = useState<Roster | null>(() => loadRoster(room));
  const [note, setNote] = useState('');
  const [sheet, setSheet] = useState(false);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  // why a code is being reissued: the card keeps the note, so a class can read afterwards what happened (ADR-141)
  const [reason, setReason] = useState(ROTATE_REASONS[0] as string);
  const studentLink = lastShareLink();

  // a card's QR joins the class this browser last shared, with that child's code in the query (ADR-129)
  useEffect(() => {
    if (!sheet || !roster || !studentLink) {
      setQrs({});
      return;
    }
    let live = true;
    void (async () => {
      const next: Record<string, string> = {};
      for (const entry of roster.entries) {
        const link = rosterCardLink(studentLink, entry.code);
        if (!link) continue;
        try {
          next[entry.id] = await QRCode.toDataURL(link, { margin: 1, width: 240, errorCorrectionLevel: 'M' });
        } catch {
          // a browser that cannot draw a QR still prints the code
        }
      }
      if (live) setQrs(next);
    })();
    return () => {
      live = false;
    };
  }, [sheet, roster, studentLink]);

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

  // a reissue asks the server, because only the server can end the authority of the old code (ADR-127)
  const reissue = async (name: string) => {
    try {
      const rotated = await rotateRosterCode(name, reason);
      if (rotated) {
        setRoster(rotated);
        setNote(`${name}-এর নতুন কোড · a new code for ${name}`);
        return;
      }
    } catch (error) {
      setNote(`নতুন কোড হয়নি · ${error instanceof Error ? error.message : 'the reissue was refused'}`);
      return;
    }
    setNote('নতুন কোডের জন্য সার্ভার লাগে · a reissue needs the class server');
  };

  // a whole class at once: the server ends one code per call, so this is one call per child, stopping at a refusal
  const reissueAll = async () => {
    if (!roster) return;
    const result = await rotateEveryRosterCode(roster.entries.map((entry) => entry.name));
    if (result.roster) setRoster(result.roster);
    if (result.error === 'no-server') {
      setNote('নতুন কোডের জন্য সার্ভার লাগে · a reissue needs the class server');
      return;
    }
    if (result.error) {
      setNote(`${result.done} জনের কোড বদলেছে, তারপর থেমে গেছে · ${result.done} codes reissued, then: ${result.error}`);
      return;
    }
    setNote(`${result.done} জনের নতুন কোড · ${result.done} codes reissued`);
  };

  // removing republishes the shorter list: every other child keeps their code
  const remove = async (name: string) => {
    if (!roster) return;
    const trimmed = removeFromRoster(roster, name);
    if (trimmed.entries.length === 0) {
      setNote('শেষ ছাত্রকে বাদ দিলে রোল খালি হয়ে যায় · the roll needs at least one name');
      return;
    }
    try {
      const published = await publishRosterToGateway(trimmed.entries.map((entry) => entry.name));
      if (published) {
        setRoster(published);
        setNote(`${name} বাদ গেছে · ${name} is off the roll`);
        return;
      }
    } catch (error) {
      setNote(`বাদ দেওয়া হয়নি · ${error instanceof Error ? error.message : 'the change was refused'}`);
      return;
    }
    saveRoster(trimmed);
    setRoster(trimmed);
    setNote(`${name} বাদ গেছে · ${name} is off the roll`);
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
        {roster && (
          <button type="button" className="chip" onClick={() => void reissueAll()} title="সবার নতুন কোড · new codes for everyone">
            🔄 সব · All
          </button>
        )}
        {roster && (
          <button type="button" className="chip" onClick={() => setSheet((open) => !open)}>
            {sheet ? '✕ বন্ধ · Close' : '🎫 কোডপত্র · Card sheet'}
          </button>
        )}
      </div>

      {roster && (
        <label className="roster-reason hint">
          কোড বদলের কারণ · why a code is reissued
          <select value={reason} onChange={(event) => setReason(event.target.value)}>
            {ROTATE_REASONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      )}

      {roster && (
        <ol className="roster-list">
          {roster.entries.map((entry) => (
            <li key={entry.id}>
              <span className="roster-roll">{entry.roll}</span>
              <span className="roster-name">{entry.name}</span>
              <code className="roster-code">{entry.code}</code>
              {entry.rotateReason && (
                <span className="roster-rotated" title={entry.rotatedAt ? new Date(entry.rotatedAt).toLocaleString() : ''}>
                  {entry.rotateReason}
                </span>
              )}
              <span className="roster-actions">
                <button
                  type="button"
                  className="chip"
                  onClick={() => void reissue(entry.name)}
                  title={`নতুন কোড · new code (${reason})`}
                >
                  🔄
                </button>
                <button type="button" className="chip" onClick={() => void remove(entry.name)} title="রোল থেকে বাদ · remove">
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}

      {roster && sheet && (
        <div className="roster-sheet">
          <div className="manip-row no-print">
            <button type="button" className="chip" onClick={() => printPageNative()}>
              🖨 প্রিন্ট · Print
            </button>
            <span className="hint">
              {studentLink
                ? 'প্রতি ছাত্রের একটি কার্ড · one card per student — scan joins the class and names the child'
                : 'QR লাগলে আগে শেয়ার লিংক বানান · make a share link first and the cards print a QR'}
            </span>
          </div>
          <div className="roster-cards">
            {roster.entries.map((entry) => (
              <article className="roster-card" key={`card-${entry.id}`}>
                {qrs[entry.id] && (
                  <img className="roster-card-qr" src={qrs[entry.id]} alt={`QR for ${entry.name}`} width={120} height={120} />
                )}
                <span className="roster-card-roll">{entry.roll}</span>
                <span className="roster-card-name">{entry.name}</span>
                <span className="roster-card-code">{entry.code}</span>
                {entry.rotateReason && <span className="roster-card-rotated">{entry.rotateReason}</span>}
                <span className="roster-card-hint">এই কোডটি ক্লাসে একবার লিখুন · type this code once in the class</span>
              </article>
            ))}
          </div>
        </div>
      )}

      {note && <p className="status">{note}</p>}
      <p className="hint">
        কোডই ছাত্রের পরিচয় · the code is the student&apos;s identity for a check-in, a quiz and homework — it is a
        classroom key, not an account {classroom ? '' : ''}
      </p>
    </section>
  );
}
