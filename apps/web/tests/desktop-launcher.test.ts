import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SERVER = join(__dirname, '..', '..', 'desktop', 'server.mjs');

let child: ChildProcess;
let base = '';
let sandbox = '';
let parent = '';

/** Waits for the launcher to print the address it is serving. */
function waitForAddress(proc: ChildProcess): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('the launcher did not start in time')), 8000);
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

beforeAll(async () => {
  parent = await mkdtemp(join(tmpdir(), 'vclass-launch-'));
  sandbox = join(parent, 'dist');
  await mkdir(sandbox, { recursive: true });
  // written next to the served folder: the launcher must never reach it
  await writeFile(join(parent, 'secret.txt'), 'not for students');
  await writeFile(join(sandbox, 'index.html'), '<!doctype html><title>V-Class test shell</title>');
  await writeFile(join(sandbox, 'sw.js'), 'self.addEventListener("install", () => {});');

  child = spawn(process.execPath, [SERVER, '--root', sandbox, '--port', '0', '--no-open'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  base = await waitForAddress(child);
}, 20000);

afterAll(async () => {
  child?.kill('SIGTERM');
  await rm(parent, { recursive: true, force: true });
});

describe('the desktop launcher serves the classroom from a folder', () => {
  it('serves the app shell at the root', async () => {
    const res = await fetch(base);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('V-Class test shell');
  });

  it('gives routes without an extension the app shell, so a deep link still opens', async () => {
    const res = await fetch(`${base}lesson/42`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('V-Class test shell');
  });

  it('serves a worker script with a javascript type, never the shell', async () => {
    const res = await fetch(`${base}sw.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    expect(await res.text()).toContain('addEventListener');
  });

  it('answers a missing asset with 404 instead of pretending it exists', async () => {
    const res = await fetch(`${base}missing.js`);
    expect(res.status).toBe(404);
  });

  it('refuses to read a file outside the classroom folder', async () => {
    const res = await fetch(`${base}%2e%2e%2fsecret.txt`);
    expect(res.status).not.toBe(200);
    expect(await res.text()).not.toContain('not for students');
  });

  it('rejects anything but reading', async () => {
    const res = await fetch(base, { method: 'POST' });
    expect(res.status).toBe(405);
  });

  it('sends local-only security headers', async () => {
    const res = await fetch(base);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });
});
