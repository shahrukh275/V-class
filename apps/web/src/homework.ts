import { readRelayConfig } from './relay';
import { teacherToken } from './session-store';
import { normaliseStudentName } from './attendance';

/** The gateway's homework book (services/gateway/assignments.go). */
export interface Submission {
  name: string;
  text: string;
  at: number;
  checked: boolean;
}

export interface Assignment {
  id: string;
  room?: string;
  title: string;
  instructions: string;
  createdAt?: number;
  dueAt: number;
  closed: boolean;
  submissions?: Submission[];
}

export interface OpenAssignment {
  id: string;
  title: string;
  instructions: string;
  dueAt: number;
  answers: number;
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
  return `${root}/api/gateway/assignments/${encodeURIComponent(room())}${suffix}`;
}

function teacherHeaders(): Record<string, string> {
  const token = teacherToken();
  return { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-token': token } : {}) };
}

// The gateway answers an error as plain text, so a JSON body is not guaranteed; the text is the message.
async function parse<T>(response: Response): Promise<T> {
  const raw = await response.text().catch(() => '');
  let body = {} as T & { error?: string };
  if (raw) {
    try {
      body = JSON.parse(raw) as T & { error?: string };
    } catch {
      body = {} as T & { error?: string };
    }
  }
  if (!response.ok) {
    const detail = body.error ?? raw.trim();
    throw new Error(detail || `homework failed (${response.status})`);
  }
  return body;
}

/** Student: what is set and still answerable. Never carries another student's answer. */
export async function fetchOpenAssignments(signal?: AbortSignal): Promise<OpenAssignment[] | null> {
  const target = url('/open');
  if (!target) return null;
  try {
    const response = await fetch(target, { cache: 'no-store', signal });
    if (!response.ok) return null;
    const body = await parse<{ assignments?: OpenAssignment[] }>(response);
    return body.assignments ?? [];
  } catch {
    return null;
  }
}

/** Student: hand in an answer. A second answer from the same name replaces the first. */
export async function submitAnswer(id: string, rawName: string, text: string): Promise<{ replaces: boolean }> {
  const name = normaliseStudentName(rawName);
  if (!name) throw new Error('আপনার নাম লিখুন · enter your name');
  if (!text.trim()) throw new Error('উত্তর লিখুন · write an answer');
  const target = url(`/${encodeURIComponent(id)}/submit`);
  if (!target) throw new Error('no classroom relay');
  const body = await parse<{ replaced: boolean }>(
    await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, text: text.trim() }),
    }),
  );
  return { replaces: body.replaced };
}

/** Teacher: set a piece of homework. */
export async function createAssignment(title: string, instructions: string, dueAt = 0): Promise<Assignment> {
  const target = url();
  if (!target) throw new Error('no classroom relay');
  const clean = title.trim();
  if (!clean) throw new Error('শিরোনাম লিখুন · give the assignment a title');
  return parse<Assignment>(
    await fetch(target, {
      method: 'POST',
      headers: teacherHeaders(),
      body: JSON.stringify({ title: clean, instructions: instructions.trim(), dueAt }),
    }),
  );
}

/** Teacher: every assignment with the answers handed in. */
export async function fetchAssignments(signal?: AbortSignal): Promise<Assignment[] | null> {
  const target = url();
  if (!target) return null;
  const response = await fetch(target, { cache: 'no-store', headers: teacherHeaders(), signal });
  if (response.status === 401 || response.status === 404) return null;
  const body = await parse<{ assignments?: Assignment[] }>(response);
  return body.assignments ?? [];
}

/** Teacher: mark a paper as looked at, or stop further answers. */
export async function checkSubmission(id: string, name: string, checked: boolean): Promise<void> {
  const target = url(`/${encodeURIComponent(id)}/check`);
  if (!target) throw new Error('no classroom relay');
  await parse(await fetch(target, {
    method: 'POST',
    headers: teacherHeaders(),
    body: JSON.stringify({ name: normaliseStudentName(name), checked }),
  }));
}

export async function closeAssignment(id: string): Promise<void> {
  const target = url(`/${encodeURIComponent(id)}`);
  if (!target) throw new Error('no classroom relay');
  await parse(await fetch(target, { method: 'DELETE', headers: teacherHeaders() }));
}

/** Teacher: the answers as CSV. A plain link cannot carry the token, so it is fetched and saved. */
export async function downloadAssignmentCsv(id: string, title: string): Promise<void> {
  const target = url(`/${encodeURIComponent(id)}/csv`);
  if (!target) throw new Error('no classroom relay');
  const response = await fetch(target, { cache: 'no-store', headers: teacherHeaders() });
  if (!response.ok) throw new Error(`homework sheet failed (${response.status})`);
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = `assignment-${title.trim().replace(/\s+/g, '-').slice(0, 40) || 'class'}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}
