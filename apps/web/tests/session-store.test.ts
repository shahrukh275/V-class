import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { resetStoreChoice, setPersistenceBase, storeKind } from '../src/persist';
import { httpSessionStore, setStoreBase } from '../src/session-store';

const SERVER = join(__dirname, '..', '..', 'desktop', 'server.mjs');
const REPO = join(__dirname, '..', '..', '..');

/** The real Rust core, if this machine has built it. Tests never fake it. */
function findCore(): string | null {
  const candidates = [
    join(REPO, 'target', 'release', 'vclass-core'),
    join(REPO, 'target', 'debug', 'vclass-core'),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

const CORE = process.platform === 'win32' ? null : findCore();

function waitForAddress(proc: ChildProcess): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('the launcher did not start in time')), 10000);
    proc.stdout?.on('data', (chunk: Buffer) => {
      const match = /running at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(chunk.toString());
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.on('error', reject);
  });
}

async function startLauncher(extraArgs: string[] = []) {
  const parent = await mkdtemp(join(tmpdir(), 'vclass-store-'));
  const root = join(parent, 'dist');
  await mkdir(root, { recursive: true });
  await writeFile(join(root, 'index.html'), '<!doctype html><title>V-Class store test</title>');
  const child = spawn(
    process.execPath,
    [SERVER, '--root', root, '--port', '0', '--no-open', '--host', '127.0.0.1', '--data', join(parent, 'classroom.sqlite'), ...extraArgs],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const base = await waitForAddress(child);
  return { child, base, parent };
}

describe.skipIf(!CORE)('the launcher keeps classes in SQLite through the Rust core', () => {
  let launcher: Awaited<ReturnType<typeof startLauncher>>;

  beforeAll(async () => {
    launcher = await startLauncher(['--core', CORE as string]);
    setStoreBase(launcher.base.replace(/\/$/, ''));
    setPersistenceBase(launcher.base.replace(/\/$/, ''));
    resetStoreChoice();
  }, 30000);

  afterAll(async () => {
    launcher?.child.kill('SIGTERM');
    if (launcher) await rm(launcher.parent, { recursive: true, force: true });
  });

  it('reports the store in /api/health', async () => {
    const res = await fetch(`${launcher.base}api/health`);
    const body = (await res.json()) as { store?: string };
    expect(body.store).toBe('sqlite');
  });

  it('makes the browser choose SQLite', async () => {
    resetStoreChoice();
    expect(await storeKind()).toBe('sqlite');
  });

  it('saves a class, lists it, and reads it back with its lesson tape', async () => {
    const store = httpSessionStore();
    const snapshot = { objects: [{ id: 'WB-000001', label: 'একুশ' }] };
    await store.save({
      id: 'class-1',
      title: 'Class one',
      updatedAt: Date.now(),
      snapshot: snapshot as never,
      tape: [{ objects: [] }] as never,
    });

    const list = await store.list();
    expect(list.map((s) => s.id)).toContain('class-1');

    const loaded = await store.load('class-1');
    expect(loaded?.title).toBe('Class one');
    expect(loaded?.snapshot).toEqual(snapshot);
    expect(loaded?.tape).toHaveLength(1);
    expect(typeof loaded?.updatedAt).toBe('number');
  });

  it('keeps the hash chain intact and counts the saves', async () => {
    const store = httpSessionStore();
    await store.save({
      id: 'class-1',
      title: 'Class one',
      updatedAt: Date.now(),
      snapshot: { objects: [{ id: 'WB-000002' }] } as never,
    });
    const res = await fetch(`${launcher.base}api/sessions/class-1/verify`);
    const body = (await res.json()) as { report: { revision: number; chain_ok: boolean } };
    expect(body.report.revision).toBe(2);
    expect(body.report.chain_ok).toBe(true);
  });

  it('deletes a class', async () => {
    const store = httpSessionStore();
    await store.remove('class-1');
    expect(await store.load('class-1')).toBeNull();
  });

  it('refuses a write from another website', async () => {
    const res = await fetch(`${launcher.base}api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ id: 'class-2', title: 'x', snapshot: '{}' }),
    });
    expect(res.status).toBe(403);
    const list = await fetch(`${launcher.base}api/sessions`).then((r) => r.json() as Promise<{ sessions: unknown[] }>);
    expect(list.sessions).toHaveLength(0);
  });

  it('refuses a class that is not JSON', async () => {
    const res = await fetch(`${launcher.base}api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'class-3', title: 'x', snapshot: 'x^2 + 5x + 6 = 0' }),
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain('not JSON');
  });
});

describe('without a core binary the classroom still runs, in the browser', () => {
  let launcher: Awaited<ReturnType<typeof startLauncher>>;

  beforeAll(async () => {
    launcher = await startLauncher(['--no-store']);
    setStoreBase(launcher.base.replace(/\/$/, ''));
    setPersistenceBase(launcher.base.replace(/\/$/, ''));
    resetStoreChoice();
  }, 30000);

  afterAll(async () => {
    launcher?.child.kill('SIGTERM');
    if (launcher) await rm(launcher.parent, { recursive: true, force: true });
  });

  it('says the store is unavailable instead of pretending', async () => {
    const body = (await (await fetch(`${launcher.base}api/health`)).json()) as { store?: string };
    expect(body.store).toBe('unavailable');
    resetStoreChoice();
    expect(await storeKind()).toBe('browser');
  });

  it('answers 503 for saved-class routes', async () => {
    const res = await fetch(`${launcher.base}api/sessions`);
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toContain('no classroom store');
  });
});
