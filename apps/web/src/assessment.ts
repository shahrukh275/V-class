import { readRelayConfig } from './relay';
import { teacherToken } from './session-store';

/** The online gateway's small quiz/exam service (services/gateway/assessment.go). */
export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
}

export interface ActiveQuiz {
  id: string;
  title: string;
  mode: 'quiz' | 'exam';
  questions: QuizQuestion[];
  publishedAt: number;
  /** 0 means no timer */
  durationSec: number;
  /** publishedAt + durationSec, or 0 when the paper has no timer */
  expiresAt: number;
}

export interface AnswerResult {
  student: string;
  question: string;
  choice: number;
  camera?: boolean;
  at: number;
  correct: boolean;
}

export interface QuizResults {
  quizId: string;
  answers: AnswerResult[];
  correct: number;
  total: number;
  questions: number;
}

export interface NewQuestion {
  prompt: string;
  options: string[];
  answer: number;
}

function base(): string | null {
  const relay = readRelayConfig();
  if (relay) return relay.base;
  if (typeof window !== 'undefined') return window.location.origin;
  return null;
}

function endpoint(room: string, suffix = ''): string | null {
  const root = base();
  if (!root) return null;
  return `${root}/api/gateway/assessment/${encodeURIComponent(room)}${suffix}`;
}

function room(): string {
  return readRelayConfig()?.room ?? new URLSearchParams(window.location.search).get('room') ?? 'classroom';
}

function teacherHeaders(): Record<string, string> {
  const token = teacherToken();
  return { 'Content-Type': 'application/json', ...(token ? { 'x-vclass-token': token } : {}) };
}

async function parse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `assessment failed (${response.status})`);
  return body;
}

export async function publishQuiz(input: {
  title: string;
  mode: 'quiz' | 'exam';
  questions: NewQuestion[];
  durationSec?: number;
}): Promise<ActiveQuiz> {
  const url = endpoint(room());
  if (!url) throw new Error('no classroom relay');
  const body = await parse<{ quiz: ActiveQuiz }>(
    await fetch(url, {
      method: 'POST',
      headers: teacherHeaders(),
      body: JSON.stringify(input),
    }),
  );
  return body.quiz;
}

export async function fetchActiveQuiz(): Promise<ActiveQuiz | null> {
  const url = endpoint(room());
  if (!url) return null;
  const response = await fetch(url, { cache: 'no-store' });
  if (response.status === 404) return null;
  const body = await parse<{ quiz: ActiveQuiz }>(response);
  return body.quiz ?? null;
}

export async function submitAnswer(student: string, question: string, choice: number, camera = false): Promise<void> {
  const url = endpoint(room(), '/answer');
  if (!url) throw new Error('no classroom relay');
  await parse(
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student, question, choice, camera }),
    }),
  );
}

export async function fetchResults(): Promise<QuizResults | null> {
  const url = endpoint(room(), '/results');
  if (!url) return null;
  const response = await fetch(url, { cache: 'no-store', headers: teacherHeaders() });
  if (response.status === 404) return null;
  return parse<QuizResults>(response);
}

export async function closeQuiz(): Promise<void> {
  const url = endpoint(room());
  if (!url) throw new Error('no classroom relay');
  await parse(await fetch(url, { method: 'DELETE', headers: teacherHeaders() }));
}

export interface ScoreRow {
  student: string;
  correct: number;
  answered: number;
  /** the number of questions on the paper, so a row always says "3/5", not "3" */
  total: number;
}

/**
 * One row per student. The quiz API keeps one answer per (student, question) key, but a student can
 * answer only part of the paper, so `answered` is counted rather than assumed.
 */
export function scoreSheet(results: Pick<QuizResults, 'answers' | 'questions'>): ScoreRow[] {
  const rows = new Map<string, ScoreRow>();
  for (const answer of results.answers) {
    const row = rows.get(answer.student) ?? { student: answer.student, correct: 0, answered: 0, total: results.questions };
    row.answered += 1;
    if (answer.correct) row.correct += 1;
    rows.set(answer.student, row);
  }
  return [...rows.values()].sort(
    (a, b) => b.correct - a.correct || a.student.localeCompare(b.student),
  );
}

/** The mark register as CSV: a teacher keeps this, not a screenshot of the panel. */
export function scoreSheetCsv(rows: ScoreRow[], title = ''): string {
  const escape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const lines = [['paper', 'student', 'correct', 'answered', 'questions'].join(',')];
  for (const row of rows) {
    lines.push([escape(title), escape(row.student), row.correct, row.answered, row.total].join(','));
  }
  return lines.join('\n') + '\n';
}

/** Whole seconds left on a timed paper, or null when it has no timer. */
export function remainingSeconds(quiz: Pick<ActiveQuiz, 'durationSec' | 'expiresAt'>, now = Date.now()): number | null {
  if (!quiz.durationSec || !quiz.expiresAt) return null;
  return Math.max(0, Math.ceil((quiz.expiresAt - now) / 1000));
}

interface GatewayHealth {
  ok?: boolean;
  local?: boolean;
  features?: string[];
}

async function gatewayHealth(fetchImpl: typeof fetch): Promise<GatewayHealth | null> {
  const root = base();
  if (!root) return null;
  try {
    const res = await fetchImpl(`${root}/api/gateway/health`, { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as GatewayHealth | null;
  } catch {
    return null;
  }
}

/** True only when the Go gateway is in front. The Rust LAN server marks itself `local`. */
export async function gatewayAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const health = await gatewayHealth(fetchImpl);
  if (!health) return false;
  if (health.local) return health.features?.includes('all') ?? false;
  return true;
}

/** True when the local Rust server (or the Go gateway) can answer the quiz API. */
export async function assessmentAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const health = await gatewayHealth(fetchImpl);
  if (!health) return false;
  if (health.local) return health.features?.includes('assessment') ?? false;
  return true;
}

/**
 * True when one of the gateway's features can be answered: the Go gateway serves them all, and the
 * local Rust server serves the ones it advertises in `/api/gateway/health`. A panel therefore works
 * on a LAN class with no gateway, and still says so honestly when the server cannot help.
 */
async function featureAvailable(name: string, fetchImpl: typeof fetch): Promise<boolean> {
  const health = await gatewayHealth(fetchImpl);
  if (!health) return false;
  if (health.local) return health.features?.includes(name) ?? false;
  return true;
}

/** The homework book: `/api/gateway/assignments`. */
export async function homeworkAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  return featureAvailable('assignments', fetchImpl);
}

/** The class notice board and private inbox: `/api/gateway/room`. */
export async function feedAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  return featureAvailable('feed', fetchImpl);
}

/** The class register: `/api/gateway/attendance`. */
export async function attendanceAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  return featureAvailable('attendance', fetchImpl);
}

/** The mark sheet: `/api/gateway/marks`. */
export async function marksAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  return featureAvailable('marks', fetchImpl);
}
