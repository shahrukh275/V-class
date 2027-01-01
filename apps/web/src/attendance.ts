import { readRelayConfig } from './relay';
import { saveBlob } from './save-file';
import { teacherToken } from './session-store';
import { studentToken } from './roster';

/** The gateway's class attendance sheet (services/gateway/attendance.go). */
export interface Attendee {
  name: string;
  firstAt: number;
  lastAt: number;
  present: boolean;
  /** the teacher has answered the roll for this name */
  checked: boolean;
}

export interface RegisterView {
  room: string;
  open: boolean;
  openedAt: number;
  present: number;
  students: Attendee[];
}

export const STUDENT_NAME_KEY = 'vclass.student-name';

/** Trim, collapse inner spaces and cap the length — the same rule the gateway applies. */
export function normaliseStudentName(raw: string): string {
  return raw.split(/\s+/).filter(Boolean).join(' ').slice(0, 64);
}

function base(): string | null {
  const relay = readRelayConfig();
  if (relay) return relay.base;
  if (typeof window !== 'undefined') return window.location.origin;
  return null;
}

function room(): string {
  return readRelayConfig()?.room ?? new URLSearchParams(window.location.search).get('room') ?? 'classroom';
}

function url(suffix = ''): string | null {
  const root = base();
  if (!root) return null;
  return `${root}/api/gateway/attendance/${encodeURIComponent(room())}${suffix}`;
}

function teacherHeaders(): Record<string, string> {
  const token = teacherToken();
  return { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-token': token } : {}) };
}

async function parse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `attendance failed (${response.status})`);
  return body;
}

/** Student: put my name on the roll. Returns how many names the sheet holds now. */
export async function checkIn(rawName: string): Promise<{ name: string; present: number; seen: boolean }> {
  const name = normaliseStudentName(rawName);
  if (!name) throw new Error('আপনার নাম লিখুন · enter your name');
  const target = url('/present');
  if (!target) throw new Error('no classroom relay');
  try {
    localStorage.setItem(STUDENT_NAME_KEY, name);
  } catch {
    // a browser with storage blocked still checks in; only the memory of the name is lost
  }
  // a class that runs on the gateway roll names the student from this token, so a typed name cannot invent a row
  const token = studentToken(room());
  return parse<{ name: string; present: number; seen: boolean }>(
    await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-student': token } : {}) },
      body: JSON.stringify({ name }),
    }),
  );
}

/** Teacher: the roll with names. A student cannot read this — see `fetchRegisterStatus`. */
export async function fetchRegister(signal?: AbortSignal): Promise<RegisterView | null> {
  const target = url();
  if (!target) return null;
  const response = await fetch(target, { cache: 'no-store', headers: teacherHeaders(), signal });
  if (response.status === 401 || response.status === 404) return null;
  return parse<RegisterView>(response);
}

/** Anyone: whether the roll is open and how many are on it, without names. */
export async function fetchRegisterStatus(signal?: AbortSignal): Promise<{ open: boolean; present: number } | null> {
  const target = url('/status');
  if (!target) return null;
  try {
    const response = await fetch(target, { cache: 'no-store', signal });
    if (!response.ok) return null;
    return parse<{ open: boolean; present: number }>(response);
  } catch {
    return null;
  }
}

export async function openRegister(): Promise<RegisterView> {
  const target = url();
  if (!target) throw new Error('no classroom relay');
  return parse<RegisterView>(await fetch(target, { method: 'POST', headers: teacherHeaders() }));
}

export async function closeRegister(): Promise<RegisterView> {
  const target = url();
  if (!target) throw new Error('no classroom relay');
  return parse<RegisterView>(await fetch(target, { method: 'DELETE', headers: teacherHeaders() }));
}

/** Teacher: correct one name, or add a student who never checked in. */
export async function markAttendance(name: string, present: boolean): Promise<RegisterView> {
  const target = url('/mark');
  if (!target) throw new Error('no classroom relay');
  const clean = normaliseStudentName(name);
  if (!clean) throw new Error('a name is needed');
  return parse<RegisterView>(
    await fetch(target, { method: 'POST', headers: teacherHeaders(), body: JSON.stringify({ name: clean, present }) }),
  );
}

/** Teacher: the sheet as CSV, fetched with the token (a plain link cannot carry a header). */
export async function downloadRegisterCsv(): Promise<void> {
  const target = url('/csv');
  if (!target) throw new Error('no classroom relay');
  const response = await fetch(target, { cache: 'no-store', headers: teacherHeaders() });
  if (!response.ok) throw new Error(`attendance sheet failed (${response.status})`);
  await saveBlob(await response.blob(), `attendance-${normaliseStudentName(room()).replace(/\s+/g, '-') || 'classroom'}.csv`);
}
