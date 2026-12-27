/**
 * The classroom store, for the launcher.
 *
 * The durable half of V-Class is the Rust core (`crates/vclass-core`): SQLite, an append-only log of
 * snapshots and a hash chain over it. The launcher talks to it over stdin/stdout, one JSON line per
 * request, so a crash in the core can never take the file server down with it.
 *
 * If no core binary is found the classroom still runs — the browser falls back to IndexedDB — and
 * `/api/health` says the store is unavailable rather than pretending.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// a workspace build puts the binary in ./target; a crate-local build puts it under the crate
const DEFAULT_PATHS = [
  join('target', 'release', 'vclass-core'),
  join('target', 'debug', 'vclass-core'),
  join('crates', 'vclass-core', 'target', 'release', 'vclass-core'),
  join('crates', 'vclass-core', 'target', 'debug', 'vclass-core'),
];

/** Looks for the core binary: explicit flag, environment, the repo build, then PATH. */
export function findCore({ flag, repoRoot = process.cwd() } = {}) {
  const candidates = [flag, process.env.VCLASS_CORE, ...DEFAULT_PATHS.map((p) => join(repoRoot, p))].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function createCoreClient({ binary, database, timeoutMs = 5000 }) {
  const child = spawn(binary, [database], { stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let nextId = 1;
  let buffer = '';
  let closed = false;
  let exitError = null;

  const failAll = (error) => {
    for (const [, entry] of pending) entry.reject(error);
    pending.clear();
  };

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
      if (!line) continue;
      let reply;
      try {
        reply = JSON.parse(line);
      } catch {
        continue;
      }
      // A reply with id 0 means the core could not parse the envelope — which, in practice, means the
      // binary on disk is older than this client. Fail the waiting call now with the core's own words
      // instead of letting it sit until the timeout.
      const entry = pending.get(reply.id) ?? (reply.id === 0 && pending.size === 1 ? [...pending.values()][0] : undefined);
      const key = reply.id === 0 ? [...pending.keys()][0] : reply.id;
      if (!entry) continue;
      pending.delete(key);
      clearTimeout(entry.timer);
      if (reply.error) entry.reject(new Error(reply.error));
      else entry.resolve(reply);
    }
  });

  child.on('exit', (code) => {
    closed = true;
    exitError = new Error(`the classroom store stopped (exit ${code})`);
    failAll(exitError);
  });
  child.stdin.on('error', () => {});

  const call = (message) =>
    new Promise((resolve, reject) => {
      if (closed) {
        reject(exitError ?? new Error('the classroom store is not running'));
        return;
      }
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('the classroom store did not answer in time'));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(`${JSON.stringify({ id, ...message })}\n`);
    });

  return {
    call,
    health: () => call({ op: 'health' }),
    save: (session) => call({ op: 'save', session }),
    load: (session) => call({ op: 'load', session }),
    list: () => call({ op: 'list' }),
    remove: (session) => call({ op: 'delete', session }),
    verify: (session) => call({ op: 'verify', session }),
    listCommands: () => call({ op: 'commands_list' }),
    putCommands: (commands) => call({ op: 'commands_put', commands }),
    deleteCommand: (command) => call({ op: 'commands_delete', command }),
    commandHistory: (limit) => call({ op: 'commands_history', limit }),
    close() {
      closed = true;
      try {
        child.stdin.end();
      } catch {
        // already gone
      }
      child.kill('SIGTERM');
    },
  };
}
