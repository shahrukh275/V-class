/**
 * The optional local AI service (`services/ai`, Python + SymPy).
 *
 * It is never required: the classroom solves its everyday mathematics in TypeScript. When the
 * teacher's machine runs the service, two things become possible that the local engine cannot do —
 * harder mathematics (calculus, cubics, pairs), and a second opinion for speech the fast parser
 * did not understand. Both come back as data the classroom validates; nothing here executes
 * anything, and a service that is missing or slow simply leaves the local path in charge.
 */
import type { MathOutcome } from './math/solver';
import type { MathOp } from './math';

export type RemoteMath = (op: string, source: string) => Promise<MathOutcome | null>;
export type RemoteIntent = (text: string) => Promise<unknown | null>;
export type RemoteScience = (op: string, source: string) => Promise<MathOutcome | null>;

export type AiClient = {
  base: string;
  solve: RemoteMath;
  classify: RemoteIntent;
  /** the Python service's second opinion on balancing / molar mass (optional) */
  science?: RemoteScience;
};

const TIMEOUT_MS = 2500;

function withTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  const controller = new AbortController();
  if (signal) signal.addEventListener('abort', () => controller.abort());
  const timer = setTimeout(() => controller.abort(), ms);
  // the timer must not keep a test process (or a closed tab) alive
  (timer as unknown as { unref?: () => void }).unref?.();
  return controller.signal;
}

/** Reads `?ai=http://127.0.0.1:8790`, `?ai=/api/ai`, or the server's `<meta name="vclass-ai">`. */
export function aiBaseFrom(search: string, doc?: { querySelector(selector: string): { getAttribute(name: string): string | null } | null }): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const fromQuery = params.get('ai');
  const fromMeta = doc?.querySelector('meta[name="vclass-ai"]')?.getAttribute('content') ?? null;
  const raw = (fromQuery ?? fromMeta ?? '').trim().replace(/\/+$/, '');
  if (!raw) return null;
  // the server's own path needs no network reach and no CORS; a direct loopback port is allowed too
  if (raw === '/api/ai') return raw;
  if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i.test(raw)) return null;
  return raw;
}

export async function probeAiService(base: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await fetchImpl(`${base}/health`, { cache: 'no-store', signal: withTimeout(undefined, 1200) });
    if (!response.ok) return false;
    const data = (await response.json()) as { ok?: boolean; service?: string };
    return data.ok === true && data.service === 'vclass-ai';
  } catch {
    return false;
  }
}

function readOutcome(value: unknown): MathOutcome | null {
  if (!value || typeof value !== 'object') return null;
  const outcome = value as Partial<MathOutcome>;
  if (typeof outcome.op !== 'string' || typeof outcome.title !== 'string') return null;
  if (typeof outcome.resultLatex !== 'string' || !Array.isArray(outcome.steps)) return null;
  const steps = outcome.steps.filter(
    (step): step is { latex: string; note: string } =>
      Boolean(step) && typeof step.latex === 'string' && typeof step.note === 'string',
  );
  if (steps.length === 0) return null;
  return { op: outcome.op, title: outcome.title, steps, resultLatex: outcome.resultLatex };
}

export function makeAiClient(base: string, fetchImpl: typeof fetch = fetch): AiClient {
  return {
    base,
    async solve(op, source) {
      try {
        const response = await fetchImpl(`${base}/math`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ op, input: source }),
          cache: 'no-store',
          signal: withTimeout(undefined, TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const data = (await response.json()) as { ok?: boolean; outcome?: unknown };
        if (data.ok !== true) return null;
        return readOutcome(data.outcome);
      } catch {
        return null;
      }
    },
    async classify(text) {
      try {
        const response = await fetchImpl(`${base}/intent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
          cache: 'no-store',
          signal: withTimeout(undefined, TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const data = (await response.json()) as { ok?: boolean; action?: unknown };
        return data.ok === true ? (data.action ?? null) : null;
      } catch {
        return null;
      }
    },
    async science(op, source) {
      try {
        const response = await fetchImpl(`${base}/science`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ op, input: source }),
          cache: 'no-store',
          signal: withTimeout(undefined, TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const data = (await response.json()) as { ok?: boolean; outcome?: unknown };
        if (data.ok !== true) return null;
        return readOutcome(data.outcome);
      } catch {
        return null;
      }
    },
  };
}

const MATH_INPUT = /^[\d০-৯a-zA-Z^²³+\-*/().,;= ]{1,200}$/u;
const REMOTE_OPS = new Set([
  'solve',
  'simplify',
  'expand',
  'factor',
  'evaluate',
  'differentiate',
  'integrate',
  'system',
  'det',
  'inverse',
  'rank',
  'dot',
  'cross',
  'magnitude',
  'unit',
  'angle',
  'limit',
  'series',
  'trig',
]);

/**
 * A service proposal is data from outside the classroom, so only the shape this app knows is
 * accepted: a mathematics action whose operation and input pass the same checks the panel uses.
 */
export function validateRemoteAction(
  value: unknown,
): { kind: 'MATH'; op: string; input: string } | null {
  if (!value || typeof value !== 'object') return null;
  const proposal = value as { kind?: unknown; op?: unknown; input?: unknown };
  if (proposal.kind !== 'MATH') return null;
  if (typeof proposal.op !== 'string' || !REMOTE_OPS.has(proposal.op)) return null;
  if (typeof proposal.input !== 'string' || !MATH_INPUT.test(proposal.input)) return null;
  return { kind: 'MATH', op: proposal.op, input: proposal.input.trim() };
}

/** True when the local engine cannot carry this operation at all. */
export function needsService(op: MathOp | string): boolean {
  return !['solve', 'simplify', 'expand', 'factor', 'evaluate', 'mean', 'median', 'mode', 'multiply'].includes(op);
}
