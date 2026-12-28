import { describe, expect, it, vi } from 'vitest';
import { CommandBook, type StorageLike } from '../src/command-store';
import { serverPort, syncBook, type CommandSyncPort, type PutItem, type RemoteCommand } from '../src/command-sync';
import { blankCommand, type CustomCommand } from '../src/engine/commands';

function memory(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const book = () => new CommandBook(memory());

/** A record the real validator accepts, with the alias and version under test. */
function command(id: string, version: number, alias: string, extra: Partial<CustomCommand> = {}): CustomCommand {
  return {
    ...blankCommand(alias.replace(/\s+/g, '-')),
    command_id: id,
    version,
    name_bn: alias,
    name_en: alias,
    aliases: { bn: [alias], en: [alias], mixed: [] },
    ...extra,
  };
}

/** A port that behaves like the Rust store: newer wins, equal-version-different-words is refused. */
function port(initial: CustomCommand[] = []) {
  const stored = new Map(initial.map((c) => [c.command_id, { version: c.version, body: JSON.stringify(c) }]));
  const calls = { list: 0, put: [] as PutItem[][] };
  const api: CommandSyncPort & { stored: typeof stored } = {
    stored,
    async list(): Promise<RemoteCommand[]> {
      calls.list += 1;
      return [...stored.entries()].map(([id, v]) => ({ command_id: id, version: v.version, body: v.body }));
    },
    async put(items) {
      calls.put.push(items);
      return items.map((item) => {
        const current = stored.get(item.command_id);
        if (current && current.version > item.version) {
          return { command_id: item.command_id, status: 'stale' as const, version: current.version };
        }
        if (current && current.version === item.version) {
          return current.body === item.body
            ? { command_id: item.command_id, status: 'unchanged' as const, version: item.version }
            : { command_id: item.command_id, status: 'stale' as const, version: current.version };
        }
        stored.set(item.command_id, { version: item.version, body: item.body });
        return { command_id: item.command_id, status: 'stored' as const, version: item.version };
      });
    },
  };
  Object.assign(api, { calls });
  return api as typeof api & { calls: typeof calls };
}

describe('the teacher’s book and the classroom file', () => {
  it('a fresh file learns the teacher’s commands, and a second run has nothing to do', async () => {
    const local = book();
    local.upsert(command('BOARD.ERASE_LAST_WORD', 1, 'শেষ শব্দটা মুছে দাও'));
    const file = port();

    const first = await syncBook(local, file);
    expect(first.pushed).toContain('BOARD.ERASE_LAST_WORD');
    expect(file.stored.get('BOARD.ERASE_LAST_WORD')?.version).toBe(1);

    const second = await syncBook(local, file);
    expect(second.pushed).toEqual([]);
    expect(second.kept).toContain('BOARD.ERASE_LAST_WORD');
  });

  it('a newer command in the file comes into this browser, wording included', async () => {
    const local = book();
    local.upsert(command('A.B', 1, 'পুরোনো কথা'));
    const newer = command('A.B', 4, 'নতুন কথা');
    const file = port([newer]);

    const report = await syncBook(local, file);
    expect(report.pulled).toContain('A.B');
    const adopted = local.get('A.B');
    expect(adopted?.version).toBe(4);
    expect(adopted?.aliases.bn).toEqual(['নতুন কথা']);
  });

  it('a newer command in this browser is written to the file', async () => {
    const local = book();
    local.upsert(command('A.B', 1, 'first'));
    local.upsert({ ...command('A.B', 1, 'second'), version: 1 });
    const file = port([command('A.B', 2, 'from another device')]);
    // the local edit bumped the version to 2 as well, so the two disagree at the same number
    const localCopy = local.get('A.B')!;
    local.adopt(command('A.B', 3, 'the newest words here'), 3);

    const report = await syncBook(local, file);
    expect(report.pushed).toContain('A.B');
    expect(file.stored.get('A.B')?.version).toBe(3);
    expect(localCopy.version).toBe(2);
  });

  it('two different commands at the same version are reported, never silently overwritten', async () => {
    const local = book();
    local.adopt(command('A.B', 2, 'my words'), 2);
    const file = port([command('A.B', 2, 'their words')]);

    const report = await syncBook(local, file);
    expect(report.conflicts.join(' ')).toContain('both copies say version 2');
    expect(local.get('A.B')?.aliases.bn).toEqual(['my words']);
    expect(file.stored.get('A.B')?.body).toContain('their words');
  });

  it('a stored record that no longer validates is reported and left out of the book', async () => {
    const local = book();
    const broken = { ...command('BAD.ONE', 1, 'x'), required_role: 'student' } as unknown as CustomCommand;
    const file = port([broken]);
    const report = await syncBook(local, file);
    expect(report.ok).toBe(true);
    expect(report.pulled).toEqual([]);
    expect(report.conflicts.join(' ')).toContain('BAD.ONE');
    expect(local.get('BAD.ONE')).toBeUndefined();
  });

  it('no classroom file means the lesson carries on with the browser copy', async () => {
    const local = book();
    local.upsert(command('A.B', 1, 'mine'));
    const offline: CommandSyncPort = {
      async list() {
        throw new Error('no classroom file here');
      },
      async put() {
        throw new Error('unreachable');
      },
    };
    const report = await syncBook(local, offline);
    expect(report.ok).toBe(false);
    expect(report.error).toBe('no classroom file here');
    expect(local.get('A.B')?.aliases.bn).toEqual(['mine']);
  });

  it('a stale push is reported, and the book keeps the words the teacher can see', async () => {
    const local = book();
    local.adopt(command('A.B', 1, 'older local'), 1);
    const file = port([command('A.B', 9, 'newest in file')]);
    // pretend the list never showed A.B, so this browser tries to push its old copy
    const blind: CommandSyncPort = {
      list: async () => [],
      put: async () => [{ command_id: 'A.B', status: 'stale', version: 9 }],
    };
    const report = await syncBook(local, blind);
    expect(report.conflicts.join(' ')).toContain('the file holds version 9');
    expect(local.get('A.B')?.aliases.bn).toEqual(['older local']);

    const after = await syncBook(local, file);
    expect(after.pulled).toContain('A.B');
    expect(local.get('A.B')?.aliases.bn).toEqual(['newest in file']);
  });
});

describe('serverPort on a static host', () => {
  it('treats an HTML fallback as no classroom file, not a JSON parse bug', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () =>
      new Response('<!doctype html><title>app</title>', { status: 200, headers: { 'content-type': 'text/html' } }),
    ) as unknown as typeof fetch;
    try {
      await expect(serverPort({ relay: '', token: undefined }).list()).rejects.toThrow('no classroom file here');
    } finally {
      globalThis.fetch = original;
    }
  });
});
