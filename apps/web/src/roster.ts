import { normaliseStudentName } from './attendance';

/**
 * A class roll with a join code per student (ADR-116). There are no accounts: the teacher types the roll, each
 * student gets a short code, and the code is the only thing that says "this is me" for a quiz, a check-in or a
 * homework paper. It is a classroom bookkeeping key, not authentication.
 */
export interface RosterEntry {
  id: string;
  name: string;
  code: string;
  /** the order the teacher typed, so the roll prints like a school register */
  roll: number;
}

export interface Roster {
  room: string;
  entries: RosterEntry[];
  createdAt: number;
}

export interface StudentIdentity {
  id: string;
  name: string;
  code: string;
  joinedAt: number;
}

/** No 0/O/1/I/L: a code is read aloud and copied off a phone screen. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const MAX_ROLL = 200;

export function makeJoinCode(random: () => number = Math.random): string {
  let code = '';
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[Math.min(CODE_ALPHABET.length - 1, Math.floor(random() * CODE_ALPHABET.length))];
  }
  return code;
}

/** One name per line (or comma separated); blanks dropped, each name trimmed and capped. */
export function parseNameList(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((name) => normaliseStudentName(name))
    .filter(Boolean)
    .slice(0, MAX_ROLL);
}

export function normaliseCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

/**
 * Build a roll from typed names. A repeated name is refused rather than merged, because one row per name is
 * exactly how two students with the same name used to lose their marks (ADR-116).
 */
export function buildRoster(
  room: string,
  names: string[],
  random: () => number = Math.random,
  now = Date.now(),
): { roster: Roster; duplicates: string[]; refused: boolean } {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  const unique: string[] = [];
  for (const name of names) {
    const key = name.toLowerCase();
    if (seen.has(key)) {
      if (!duplicates.includes(name)) duplicates.push(name);
      continue;
    }
    seen.add(key);
    unique.push(name);
  }
  if (duplicates.length > 0) {
    return { roster: { room, entries: [], createdAt: now }, duplicates, refused: true };
  }
  const codes = new Set<string>();
  const entries = unique.slice(0, MAX_ROLL).map((name, index) => {
    let code = makeJoinCode(random);
    let guard = 0;
    while (codes.has(code) && guard < 32) {
      code = makeJoinCode(random);
      guard += 1;
    }
    // a pinned generator can hand out the same code forever; nudge the last character until it is free
    let step = 0;
    while (codes.has(code) && step < CODE_ALPHABET.length) {
      const suffix = CODE_ALPHABET[(index * 7 + step) % CODE_ALPHABET.length];
      code = `${code.slice(0, CODE_LENGTH - 1)}${suffix}`;
      step += 1;
    }
    codes.add(code);
    return { id: `st_${index + 1}`, name, code, roll: index + 1 };
  });
  return { roster: { room, entries, createdAt: now }, duplicates, refused: false };
}

export function findEntryByCode(roster: Roster | null, rawCode: string): RosterEntry | null {
  const code = normaliseCode(rawCode);
  if (!roster || code.length !== CODE_LENGTH) return null;
  return roster.entries.find((entry) => entry.code === code) ?? null;
}

export function rosterKey(room: string): string {
  return `vclass.roster.${room || 'classroom'}`;
}

export function identityKey(room: string): string {
  return `vclass.identity.${room || 'classroom'}`;
}

function readJson<T>(key: string): T | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function loadRoster(room: string): Roster | null {
  const roster = readJson<Roster>(rosterKey(room));
  if (!roster || !Array.isArray(roster.entries)) return null;
  const entries = roster.entries.filter(
    (entry) => entry && typeof entry.name === 'string' && typeof entry.code === 'string' && entry.code.length === CODE_LENGTH,
  );
  return entries.length ? { room: roster.room ?? room, entries, createdAt: roster.createdAt ?? 0 } : null;
}

export function saveRoster(roster: Roster): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(rosterKey(roster.room), JSON.stringify(roster));
}

/** The student's own card: claim it once with the code, and the device remembers it. */
export function claimIdentity(roster: Roster | null, rawCode: string, now = Date.now()): StudentIdentity | null {
  const entry = findEntryByCode(roster, rawCode);
  if (!entry) return null;
  return { id: entry.id, name: entry.name, code: entry.code, joinedAt: now };
}

export function saveIdentity(room: string, identity: StudentIdentity): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(identityKey(room), JSON.stringify(identity));
}

export function loadIdentity(room: string): StudentIdentity | null {
  const identity = readJson<StudentIdentity>(identityKey(room));
  if (!identity || typeof identity.name !== 'string' || !identity.name) return null;
  return identity;
}

export function clearIdentity(room: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(identityKey(room));
}

/** The roll as a printable sheet: roll number, name, join code. */
export function rosterCsv(roster: Roster): string {
  const rows = ['roll,name,code', ...roster.entries.map((entry) => `${entry.roll},"${entry.name.replace(/"/g, '""')}",${entry.code}`)];
  return `${rows.join('\n')}\n`;
}
