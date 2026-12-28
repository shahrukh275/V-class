/**
 * Two-way sync between the teacher's book and the classroom file (`/api/commands`, served by the server
 * over the Rust core).
 *
 * The file is the durable copy; the browser is the working copy that must keep working without the
 * server. The rule is the same one the store enforces: **newer version wins**, an equal version with
 * different words is a conflict and is reported rather than resolved by guessing. Nothing here can invent
 * a command that fails validation — [`CommandBook.adopt`] re-validates every record that arrives.
 */

import type { CommandBook as Book } from './command-store';
import { readRelayConfig } from './relay';

export interface RemoteCommand {
  command_id: string;
  version: number;
  body: string;
}

export interface PutItem {
  command_id: string;
  version: number;
  body: string;
}

export interface PutOutcome {
  command_id: string;
  status: 'stored' | 'unchanged' | 'stale';
  version: number;
}

export interface CommandSyncPort {
  list(): Promise<RemoteCommand[]>;
  put(items: PutItem[]): Promise<PutOutcome[]>;
}

export interface SyncReport {
  ok: boolean;
  /** Command ids that came back from the file because the file was newer. */
  pulled: string[];
  /** Command ids this browser sent because it was newer. */
  pushed: string[];
  /** Command ids both sides already agreed on. */
  kept: string[];
  /** Command ids that could not be reconciled, with the reason. */
  conflicts: string[];
  error?: string;
}

const parse = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export async function syncBook(book: Book, port: CommandSyncPort): Promise<SyncReport> {
  const report: SyncReport = { ok: true, pulled: [], pushed: [], kept: [], conflicts: [] };
  let remote: RemoteCommand[];
  try {
    remote = await port.list();
  } catch (e) {
    return { ...report, ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  const local = new Map(book.list().map((c) => [c.command_id, c]));
  const toPush: PutItem[] = [];

  for (const record of remote) {
    const mine = local.get(record.command_id);
    const theirs = parse(record.body);
    if (theirs === null) {
      report.conflicts.push(`${record.command_id}: the stored record is not JSON`);
      continue;
    }
    if (!mine) {
      if (book.adopt(theirs, record.version)) report.pulled.push(record.command_id);
      else report.conflicts.push(`${record.command_id}: the stored record does not validate`);
      continue;
    }
    if (record.version > mine.version) {
      if (book.adopt(theirs, record.version)) report.pulled.push(record.command_id);
      else report.conflicts.push(`${record.command_id}: the stored record does not validate`);
    } else if (mine.version > record.version) {
      toPush.push({ command_id: mine.command_id, version: mine.version, body: JSON.stringify(mine) });
    } else if (JSON.stringify({ ...mine, version: 0 }) === JSON.stringify({ ...(theirs as object), version: 0 })) {
      report.kept.push(record.command_id);
    } else {
      // Same version, different words: the file would refuse this anyway. Say so instead of hoping.
      report.conflicts.push(`${record.command_id}: both copies say version ${mine.version} but differ`);
    }
  }

  const known = new Set(remote.map((r) => r.command_id));
  for (const command of local.values()) {
    if (!known.has(command.command_id)) {
      toPush.push({ command_id: command.command_id, version: command.version, body: JSON.stringify(command) });
    }
  }

  if (toPush.length > 0) {
    try {
      const outcomes = await port.put(toPush);
      for (const outcome of outcomes) {
        if (outcome.status === 'stale') report.conflicts.push(`${outcome.command_id}: the file holds version ${outcome.version}`);
        else report.pushed.push(outcome.command_id);
      }
    } catch (e) {
      return { ...report, ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  return report;
}

/**
 * The server's book endpoint. Whether a classroom file actually exists is decided on the first call:
 * a refusal (403 from a non-teacher page, 404 from a plain static host) arrives as a `SyncReport` with
 * `ok: false`, and the teacher's book simply stays in this browser.
 */
export function serverPort(config: { relay?: string; token?: string } | null = readRelayConfig()): CommandSyncPort {
  const base = (config?.relay ?? '').replace(/\/$/, '');
  const token = config?.token;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers['x-vclass-token'] = token;

  const call = async (path: string, init: RequestInit = {}) => {
    // no-store: the book is live state, and a cached copy would look like a teacher's edit that vanished
    const res = await fetch(`${base}${path}`, {
      ...init,
      cache: 'no-store',
      headers: { ...headers, ...(init.headers as object) },
    });
    if (res.status === 403 || res.status === 404 || res.status === 503) {
      throw new Error(res.status === 403 ? 'this page is not the teacher’s' : 'no classroom file here');
    }
    if (!res.ok) throw new Error(`the classroom file answered ${res.status}`);
    // A static host's SPA fallback answers 200 with index.html; do not report a JSON parse error as a sync bug.
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.includes('application/json')) throw new Error('no classroom file here');
    return res.json();
  };

  return {
    async list() {
      const body = (await call('/api/commands')) as { commands?: RemoteCommand[] };
      return body.commands ?? [];
    },
    async put(items) {
      const body = (await call('/api/commands', { method: 'POST', body: JSON.stringify({ commands: items }) })) as {
        outcomes?: PutOutcome[];
      };
      return body.outcomes ?? [];
    },
  };
}

/** True when `syncBook` had nothing to reconcile. */
export const settled = (report: SyncReport): boolean => report.ok && report.conflicts.length === 0;
