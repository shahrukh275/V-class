#!/usr/bin/env node
/**
 * V-Class desktop launcher.
 *
 * A classroom may have no internet at all, so the built web app has to run from a folder. This
 * server has no dependencies: it serves the built files on 127.0.0.1, refuses to leave the root
 * folder, and opens the classroom in the default browser in app mode.
 *
 * Usage: node server.mjs [--root <dir>] [--port <n>] [--no-open]
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { attachRelay } from './relay.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const root = resolve(arg('--root', join(here, '..', 'web', 'dist')));
const port = Number(arg('--port', process.env.VCLASS_PORT ?? '7777'));
const open = !args.includes('--no-open');
// 0.0.0.0 so students on the same Wi-Fi can join; pass --host 127.0.0.1 for a private session
const host = arg('--host', process.env.VCLASS_HOST ?? '0.0.0.0');
const token = arg('--token', process.env.VCLASS_TOKEN ?? randomUUID());
const relay = attachRelay({ token });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/** Resolves a URL path to a file inside the root, or null when it would escape. */
function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const candidate = resolve(root, `.${normalize(clean)}`);
  if (candidate !== root && !candidate.startsWith(root + sep)) return null;
  if (!existsSync(candidate)) return null;
  return statSync(candidate).isDirectory() ? join(candidate, 'index.html') : candidate;
}

function headersFor(file) {
  return {
    'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    // the classroom is local and offline: keep it locked down, allow the fonts and workers it needs
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
  };
}

const server = createServer(async (req, res) => {
  if (await relay.handle(req, res)) return;

  const url = req.url ?? '/';
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('method not allowed');
    return;
  }

  const file = resolveFile(url);
  const looksLikeAsset = extname(url.split('?')[0]) !== '';
  if (looksLikeAsset && (!file || !existsSync(file))) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`not found: ${url}\n`);
    return;
  }
  if (!file || !existsSync(file)) {
    // routes without an extension get the app shell, never anything outside the root
    const shell = join(root, 'index.html');
    if (!existsSync(shell)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`V-Class is not built yet. Run "npm run build" in apps/web.\nLooked for ${shell}`);
      return;
    }
    const html = await readFile(shell);
    res.writeHead(200, headersFor('index.html'));
    res.end(req.method === 'HEAD' ? undefined : html);
    return;
  }

  res.writeHead(200, headersFor(file));
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(file).pipe(res);
});

function launcher(url) {
  if (process.platform === 'darwin') return { cmd: 'open', args: [url] };
  if (process.platform === 'win32') return { cmd: 'cmd', args: ['/c', 'start', '', url] };
  // --app opens a bare window in Chromium browsers; falls back to the default handler
  return { cmd: 'xdg-open', args: [url] };
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${port} is busy. Start again with --port <other port>.`);
    process.exit(1);
  }
  throw err;
});

/** Every address a student could type, so the teacher can read one out. */
function lanAddresses(actual) {
  const out = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) out.push(`http://${net.address}:${actual}/`);
    }
  }
  return out;
}

server.listen(port, host, () => {
  const address = server.address();
  const actual = typeof address === 'object' && address ? address.port : port;
  const url = `http://127.0.0.1:${actual}/`;
  const others = lanAddresses(actual);
  console.log(`V-Class is running at ${url}`);
  console.log(`Serving ${root}`);
  if (others.length) console.log(`Students on this network: ${others.join('  ')}`);
  console.log(`Teacher publish token: ${token}`);
  console.log('Offline classroom. Press Ctrl+C to stop.');
  if (open) {
    const { cmd, args: cmdArgs } = launcher(url);
    try {
      spawn(cmd, cmdArgs, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
    } catch {
      console.log('Open that address in a browser to start the class.');
    }
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
