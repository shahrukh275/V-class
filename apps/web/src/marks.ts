import { readRelayConfig } from './relay';
import { saveBlob } from './save-file';
import { teacherToken } from './session-store';

/** The mark sheet (`/api/gateway/marks/{room}`), answered by the Go gateway and the Rust LAN server. */
export interface Rubric {
  quizWeight: number;
  homeworkWeight: number;
  passPercent: number;
}

export interface QuizMarks {
  answered: number;
  correct: number;
  of: number;
  percent: number | null;
}

export interface HomeworkMarks {
  handedIn: number;
  ticked: number;
  of: number;
  percent: number | null;
}

export type RollState = 'present' | 'absent' | 'unknown';

export interface MarkRow {
  student: string;
  roll: RollState;
  quiz: QuizMarks;
  homework: HomeworkMarks;
  total: number | null;
  pass: boolean;
}

export interface MarkSheet {
  room: string;
  rubric: Rubric;
  quiz: { title: string; questions: number };
  homework: { of: number };
  class: { students: number; present: number };
  rows: MarkRow[];
}

export const DEFAULT_RUBRIC: Rubric = { quizWeight: 50, homeworkWeight: 50, passPercent: 40 };

/** Whole numbers inside 0..100, and at least one category has to carry weight. */
export function sanitiseRubric(raw: Partial<Rubric>): Rubric {
  const clean = (value: unknown, fallback: number): number => {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return fallback;
    return Math.min(100, Math.max(0, number));
  };
  const rubric = {
    quizWeight: clean(raw.quizWeight, DEFAULT_RUBRIC.quizWeight),
    homeworkWeight: clean(raw.homeworkWeight, DEFAULT_RUBRIC.homeworkWeight),
    passPercent: clean(raw.passPercent, DEFAULT_RUBRIC.passPercent),
  };
  if (rubric.quizWeight + rubric.homeworkWeight === 0) {
    return { ...rubric, quizWeight: DEFAULT_RUBRIC.quizWeight };
  }
  return rubric;
}

/**
 * The teacher's preview while the weights are still being typed. It mirrors the server's rule: a
 * category the room set carries its weight even when this student did nothing, a category the room
 * never set carries none, and a name with neither has no mark.
 */
export function weightedTotal(row: Pick<MarkRow, 'quiz' | 'homework'>, rubric: Rubric): number | null {
  let weighted = 0;
  let weight = 0;
  if (row.quiz.percent !== null) {
    weighted += row.quiz.percent * rubric.quizWeight;
    weight += rubric.quizWeight;
  }
  if (row.homework.percent !== null) {
    weighted += row.homework.percent * rubric.homeworkWeight;
    weight += rubric.homeworkWeight;
  }
  if (weight === 0) return null;
  return Math.round(weighted / weight);
}

export function passMark(total: number | null, rubric: Rubric): boolean {
  return total !== null && total >= rubric.passPercent;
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
  return `${root}/api/gateway/marks/${encodeURIComponent(room())}${suffix}`;
}

function teacherHeaders(): Record<string, string> {
  const token = teacherToken();
  return { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-token': token } : {}) };
}

async function parse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `mark sheet failed (${response.status})`);
  return body;
}

/** Teacher: the derived sheet. A student never reads this — names and marks stay behind the token. */
export async function fetchMarkSheet(signal?: AbortSignal): Promise<MarkSheet | null> {
  const target = url();
  if (!target) return null;
  const response = await fetch(target, { cache: 'no-store', headers: teacherHeaders(), signal });
  if (response.status === 401 || response.status === 404) return null;
  return parse<MarkSheet>(response);
}

/** Teacher: save the rubric and read the sheet it produces back in one call. */
export async function saveRubric(raw: Partial<Rubric>): Promise<MarkSheet> {
  const target = url();
  if (!target) throw new Error('no classroom relay');
  const rubric = sanitiseRubric(raw);
  return parse<MarkSheet>(
    await fetch(target, { method: 'POST', headers: teacherHeaders(), body: JSON.stringify(rubric) }),
  );
}

/** Teacher: the sheet as CSV, fetched with the token (a plain link cannot carry a header). */
export async function downloadMarkSheetCsv(): Promise<void> {
  const target = url('/csv');
  if (!target) throw new Error('no classroom relay');
  const response = await fetch(target, { cache: 'no-store', headers: teacherHeaders() });
  if (!response.ok) throw new Error(`mark sheet failed (${response.status})`);
  const name = room().replace(/[^A-Za-z0-9_-]+/g, '-') || 'classroom';
  await saveBlob(await response.blob(), `marks-${name}.csv`);
}
