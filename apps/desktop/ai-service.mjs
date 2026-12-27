/**
 * Starts the optional local AI service (Python + SymPy) beside the classroom.
 *
 * The classroom never depends on it: without it the TypeScript engine answers, exactly as before.
 * When Python and SymPy are installed the launcher starts the service on loopback, waits until it
 * answers `/health`, and advertises it in the app shell so the teacher's page can attach.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const STARTUP_TIMEOUT_MS = 12_000;

/** Finds the Python entry point in the repository, if this build ships one. */
export function findAiService({ repoRoot }) {
  const dir = join(repoRoot, 'services', 'ai');
  const entry = join(dir, 'vclass_ai', 'server.py');
  return existsSync(entry) ? dir : null;
}

async function healthy(base, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(`${base}/health`, { signal: AbortSignal.timeout(1000) });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.ok === true && data?.service === 'vclass-ai';
  } catch {
    return false;
  }
}

export async function startAiService({
  python = process.env.VCLASS_PYTHON ?? 'python3',
  port,
  repoRoot,
  spawnImpl = spawn,
  fetchImpl = fetch,
  timeoutMs = STARTUP_TIMEOUT_MS,
} = {}) {
  const dir = findAiService({ repoRoot });
  if (!dir) return { ok: false, reason: 'services/ai is not part of this build' };

  const child = spawnImpl(python, ['-m', 'vclass_ai.server', '--port', String(port)], {
    cwd: dir,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONPATH: dir, PYTHONUNBUFFERED: '1' },
  });

  let stderr = '';
  child.stderr?.on('data', (chunk) => {
    stderr += String(chunk);
  });
  const exited = new Promise((resolveExit) => child.once('exit', resolveExit));

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await healthy(base, fetchImpl)) {
      return {
        ok: true,
        base,
        stop() {
          child.kill('SIGTERM');
        },
      };
    }
    const gone = await Promise.race([exited.then(() => true), new Promise((r) => setTimeout(() => r(false), 300))]);
    if (gone) {
      return { ok: false, reason: lastLine(stderr) || 'the AI service stopped while starting' };
    }
  }
  child.kill('SIGTERM');
  return { ok: false, reason: 'the AI service did not answer in time' };
}

function lastLine(text) {
  const lines = String(text)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.at(-1) ?? '';
}
