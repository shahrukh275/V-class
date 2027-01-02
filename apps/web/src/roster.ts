import { normaliseStudentName } from './attendance';
import { withCode } from './share';
import { readRelayConfig } from './relay';
import { teacherToken } from './session-store';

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
  /** when this code was last reissued, and the teacher's note about why (ADR-141) */
  rotatedAt?: number;
  rotateReason?: string;
}

/** The shortest honest set of reasons a card is reissued; a typed note is allowed too. */
export const ROTATE_REASONS = ['কার্ড হারিয়ে গেছে', 'কোড ফাঁস হয়েছে', 'নতুন ডিভাইস'] as const;

/** A reason is a short note on a card and in the CSV, so it is capped the way the servers cap it. */
export const MAX_ROTATE_REASON = 80;

export function cleanRotateReason(raw: string): string {
  const trimmed = raw
    .replace(/[\u0000-\u001f\u007f]/gu, ' ')
    .split(/\s+/u)
    .filter(Boolean)
    .join(' ')
    .trim();
  return [...trimmed].slice(0, MAX_ROTATE_REASON).join('');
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
  /** the gateway's signed token for this student, present only when the class runs on a gateway roll (ADR-117) */
  token?: string;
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

/** The gateway base and room the page is talking to, or null when there is no gateway room. */
function gateway(): { base: string; room: string } | null {
  if (typeof window === 'undefined') return null;
  const relay = readRelayConfig();
  const room = relay?.room ?? new URLSearchParams(window.location.search).get('room') ?? '';
  if (!room) return null;
  return { base: relay?.base ?? window.location.origin, room };
}

function teacherHeaders(): Record<string, string> {
  const token = teacherToken();
  return { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-token': token } : {}) };
}

/**
 * Publish the roll to the gateway (ADR-117). The gateway mints the codes and keeps the roll, so a student's token
 * can name them for a check-in, a quiz and a homework paper. Without a gateway this returns null and the browser's
 * own roll is used.
 */
export async function publishRosterToGateway(names: string[]): Promise<Roster | null> {
  const target = gateway();
  if (!target) return null;
  const response = await fetch(`${target.base}/api/gateway/roster/${encodeURIComponent(target.room)}`, {
    method: 'POST',
    headers: teacherHeaders(),
    body: JSON.stringify({ names }),
  });
  const body = (await response.json().catch(() => ({}))) as { entries?: RosterEntry[]; error?: string; duplicates?: string[] };
  if (!response.ok) {
    throw new Error(body.duplicates?.length ? `duplicate: ${body.duplicates.join(', ')}` : body.error ?? `roll failed (${response.status})`);
  }
  if (!body.entries?.length) return null;
  const roster: Roster = { room: target.room, entries: body.entries, createdAt: Date.now() };
  saveRoster(roster);
  return roster;
}

/**
 * Reissue one student's join code (ADR-127). The server mints it, keeps the id and the roll number, and ends the
 * authority of the old code and of every token minted from it — so a code that leaked can be taken out of use.
 * Returns the roll with the new code, or null when there is no gateway to ask.
 */
export async function rotateRosterCode(name: string, reason = ''): Promise<Roster | null> {
  const target = gateway();
  if (!target) return null;
  const response = await fetch(`${target.base}/api/gateway/roster/${encodeURIComponent(target.room)}/rotate`, {
    method: 'POST',
    headers: teacherHeaders(),
    body: JSON.stringify({ name, reason: cleanRotateReason(reason) }),
  });
  const body = (await response.json().catch(() => ({}))) as { entry?: RosterEntry; error?: string };
  if (!response.ok || !body.entry) {
    throw new Error(body.error ?? `reissue failed (${response.status})`);
  }
  const current = loadRoster(target.room);
  if (!current) return null;
  const roster: Roster = {
    ...current,
    entries: current.entries.map((entry) =>
      entry.id === body.entry!.id
        ? {
            ...entry,
            code: body.entry!.code,
            rotatedAt: body.entry!.rotatedAt,
            rotateReason: body.entry!.rotateReason ?? '',
          }
        : entry,
    ),
  };
  saveRoster(roster);
  return roster;
}

/**
 * Take one student off the roll by publishing the list without them. A name that stays keeps its code (ADR-127), so
 * removing one child does not invalidate the code every other child has written down.
 */
export function removeFromRoster(roster: Roster, name: string): Roster {
  return { ...roster, entries: roster.entries.filter((entry) => entry.name !== name) };
}

/** Claim a code on the gateway: it answers this student's name and a token, and nothing else about the class. */
export async function joinViaGateway(rawCode: string): Promise<StudentIdentity | null> {
  const target = gateway();
  if (!target) return null;
  const response = await fetch(`${target.base}/api/gateway/roster/${encodeURIComponent(target.room)}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: normaliseCode(rawCode) }),
  });
  if (!response.ok) return null;
  const body = (await response.json().catch(() => ({}))) as { studentId?: string; name?: string; token?: string };
  if (!body.studentId || !body.name || !body.token) return null;
  return { id: body.studentId, name: body.name, code: normaliseCode(rawCode), joinedAt: Date.now(), token: body.token };
}

/**
 * Reissue every code on the roll. The server ends one code per call (ADR-127), so a class of thirty is thirty calls
 * that stop at the first refusal — the page never pretends a code changed when the server refused it.
 */
export async function rotateEveryRosterCode(
  names: string[],
  rotate: (name: string) => Promise<Roster | null> = (name) => rotateRosterCode(name, 'সব কোড নতুন করে দেওয়া · every code reissued'),
): Promise<{ roster: Roster | null; done: number; error?: string }> {
  let roster: Roster | null = null;
  let done = 0;
  for (const name of names) {
    try {
      const rotated = await rotate(name);
      if (!rotated) return { roster, done, error: 'no-server' };
      roster = rotated;
      done += 1;
    } catch (error) {
      return { roster, done, error: error instanceof Error ? error.message : 'refused' };
    }
  }
  return { roster, done };
}

/**
 * The link a student's own printed card carries: the teacher's class link with that child's code in the query, so one
 * scan joins the class and names them. Built through `withCode`, so the code is a query value the student link rebuild
 * re-applies — never a fragment, and never a link the card chose.
 */
export function rosterCardLink(baseLink: string, code: string): string | null {
  // exactly six characters, never a prefix: a truncated code would name the wrong child
  const clean = code.trim().toUpperCase();
  if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(clean)) return null;
  try {
    return withCode(baseLink, clean);
  } catch {
    return null;
  }
}

/** The token a student write carries, when this device has claimed a code. */
export function studentToken(room: string): string {
  return loadIdentity(room)?.token ?? '';
}

/** The roll as a printable sheet: roll number, name, join code. */
export function rosterCsv(roster: Roster): string {
  const rows = ['roll,name,code', ...roster.entries.map((entry) => `${entry.roll},"${entry.name.replace(/"/g, '""')}",${entry.code}`)];
  return `${rows.join('\n')}\n`;
}
