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

/** Whole seconds left on a timed paper, or null when it has no timer. */
export function remainingSeconds(quiz: Pick<ActiveQuiz, 'durationSec' | 'expiresAt'>, now = Date.now()): number | null {
  if (!quiz.durationSec || !quiz.expiresAt) return null;
  return Math.max(0, Math.ceil((quiz.expiresAt - now) / 1000));
}

/** True only when the Go gateway is in front; the Rust LAN server has no gateway routes. */
export async function gatewayAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const root = base();
  if (!root) return false;
  try {
    const res = await fetchImpl(`${root}/api/gateway/health`, { headers: { accept: 'application/json' } });
    return res.ok;
  } catch {
    return false;
  }
}
