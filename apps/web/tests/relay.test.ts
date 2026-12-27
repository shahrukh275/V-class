import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { audioEndpoint, metaEndpoint, parseRelayBase, sanitiseRoom, stateEndpoint, streamEndpoint } from '../src/relay';

describe('relay addresses', () => {
  it('accepts a bare host and port, as a teacher would read it out', () => {
    expect(parseRelayBase('192.168.0.12:7777')).toBe('http://192.168.0.12:7777');
  });

  it('keeps the scheme and drops the path', () => {
    expect(parseRelayBase('https://relay.example.org/classroom')).toBe('https://relay.example.org');
  });

  it('refuses what is not an http address', () => {
    for (const bad of ['', '   ', 'file:///etc/passwd', 'ftp://host', 'javascript:alert(1)']) {
      expect(parseRelayBase(bad)).toBeNull();
    }
  });

  it('keeps room ids to a safe alphabet', () => {
    expect(sanitiseRoom('room 12/../../etc')).toBe('room12etc');
    expect(sanitiseRoom('')).toBe('classroom');
    expect(sanitiseRoom('a'.repeat(100))).toHaveLength(64);
  });

  it('builds the four endpoints from one config', () => {
    const config = { base: 'http://127.0.0.1:7777', room: 'class-1' };
    expect(stateEndpoint(config)).toBe('http://127.0.0.1:7777/api/classroom/class-1/state');
    expect(streamEndpoint(config)).toBe('http://127.0.0.1:7777/api/classroom/class-1/stream');
    expect(metaEndpoint(config)).toBe('http://127.0.0.1:7777/api/classroom/class-1/meta');
    expect(audioEndpoint(config)).toBe('http://127.0.0.1:7777/api/classroom/class-1/audio');
  });
});

const SERVER = join(__dirname, '..', '..', 'desktop', 'server.mjs');
const TOKEN = 'test-token-123';
let child: ChildProcess;
let base = '';
let sandbox = '';

beforeAll(async () => {
  sandbox = await mkdtemp(join(tmpdir(), 'vclass-relay-'));
  await mkdir(join(sandbox, 'dist'), { recursive: true });
  await writeFile(join(sandbox, 'dist', 'index.html'), '<!doctype html><title>relay shell</title>');
  child = spawn(process.execPath, [SERVER, '--root', join(sandbox, 'dist'), '--port', '0', '--no-open', '--token', TOKEN], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  base = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('the relay did not start')), 8000);
    child.stdout?.on('data', (chunk: Buffer) => {
      const match = /running at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(chunk.toString());
      if (match) {
        clearTimeout(timer);
        resolve(match[1].replace(/\/$/, ''));
      }
    });
  });
}, 20000);

afterAll(async () => {
  child?.kill('SIGTERM');
  await rm(sandbox, { recursive: true, force: true });
});

const publish = (room: string, body: unknown, token = TOKEN) =>
  fetch(`${base}/api/classroom/${room}/state`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-vclass-token': token },
    body: JSON.stringify(body),
  });

describe('the classroom relay', () => {
  it('refuses a publish without the teacher token', async () => {
    expect((await publish('room1', { objects: [] }, 'guess')).status).toBe(401);
    expect((await publish('room1', { objects: [] }, '')).status).toBe(401);
  });

  it('accepts a publish and counts the sequence', async () => {
    const first = await publish('room1', { objects: [{ id: 'WB-1', text: '2x+5=7' }] });
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, seq: 1 });

    const second = await publish('room1', { objects: [] });
    expect(await second.json()).toMatchObject({ seq: 2 });
  });

  it('reports the classroom state summary', async () => {
    await publish('room1', { objects: [{ id: 'WB-9' }] });
    const meta = (await (await fetch(`${base}/api/classroom/room1/meta`)).json()) as { seq: number; viewers: number };
    expect(meta.seq).toBeGreaterThan(2);
    expect(meta.viewers).toBe(0);
  });

  it('refuses a student who has no share link', async () => {
    await publish('room2', { objects: [{ id: 'WB-1', text: 'first' }] });
    const res = await fetch(`${base}/api/classroom/room2/stream`);
    expect(res.status).toBe(401);
    expect(await res.text()).toContain('share link');
  });

  it('streams the current state to a ticket holder, and stops when the teacher revokes', async () => {
    await publish('room2', { objects: [{ id: 'WB-1', text: 'first' }] });

    const created = (await (
      await fetch(`${base}/api/share`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-vclass-token': TOKEN },
        body: JSON.stringify({ mode: 'public' }),
      })
    ).json()) as { share: { id: string; room: string } };

    const opened = await fetch(`${base}/api/share/${created.share.id}/open`, { method: 'POST' });
    expect(opened.status).toBe(200);
    const cookie = opened.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ');
    expect(cookie).toContain(`vclass_share_${created.share.room}`);

    await publish(created.share.room, { objects: [{ id: 'WB-1', text: 'first' }] });

    const controller = new AbortController();
    const res = await fetch(`${base}/api/classroom/${created.share.room}/stream`, {
      headers: { cookie },
      signal: controller.signal,
    });
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let seen = '';
    const readUntil = async (needle: string) => {
      const deadline = Date.now() + 4000;
      while (!seen.includes(needle) && Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        seen += decoder.decode(value, { stream: true });
      }
      return seen;
    };

    await readUntil('"text":"first"');
    expect(seen).toContain('event: state');

    await publish(created.share.room, { objects: [{ id: 'WB-2', text: 'second' }] });
    await readUntil('"text":"second"');
    expect(seen).toContain('"text":"second"');

    // revoking is not advice: the open stream is told, and then ends
    const revoked = await fetch(`${base}/api/share/${created.share.id}`, {
      method: 'DELETE',
      headers: { 'x-vclass-token': TOKEN },
    });
    expect((await revoked.json()) as { closed: number }).toMatchObject({ closed: 1 });
    await readUntil('event: closed');
    expect(seen).toContain('the teacher stopped sharing this class');

    controller.abort();
    await reader.cancel().catch(() => {});
  }, 20000);

  it('rejects a body that is not a classroom state', async () => {
    const res = await fetch(`${base}/api/classroom/room3/state`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-vclass-token': TOKEN },
      body: 'not json',
    });
    expect(res.status).toBe(400);
  });

  it('keeps the app shell working next to the relay', async () => {
    const shell = await fetch(`${base}/`);
    expect(shell.status).toBe(200);
    expect(await shell.text()).toContain('relay shell');
  });

  it('answers unknown relay endpoints instead of the shell', async () => {
    const res = await fetch(`${base}/api/classroom/room1/delete`);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('unknown relay endpoint');
  });
});
