#!/usr/bin/env node
/**
 * V-Class desktop launcher.
 *
 * A classroom may have no internet at all, so the built web app has to run from a folder. This
 * server has no dependencies: it serves the built files on 127.0.0.1, refuses to leave the root
 * folder, and opens the classroom in the default browser in app mode.
 *
 * Usage: node server.mjs [--root <dir>] [--port <n>] [--no-open] [--app]
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { homedir, networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { attachRelay } from './relay.mjs';
import { createCoreClient, findCore } from './core.mjs';
import { startAiService } from './ai-service.mjs';
import { createAiProxy } from './ai-proxy.mjs';
import { createShareApi } from './share-api.mjs';
import { createStoreApi } from './store-api.mjs';
import { isLoopback } from './http-guards.mjs';
import { systemReport } from './system-info.mjs';
import { openCommand } from './app-window.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const root = resolve(arg('--root', join(here, '..', 'web', 'dist')));
const shellPath = join(root, 'index.html');
const port = Number(arg('--port', process.env.VCLASS_PORT ?? '7777'));
const open = !args.includes('--no-open');
// --app asks for a browser window with no tabs and no address bar, i.e. something that behaves like
// the application it is. A browser that cannot do it falls back to the normal handler.
const openInApp = args.includes('--app');
// 0.0.0.0 so students on the same Wi-Fi can join; pass --host 127.0.0.1 for a private session
const host = arg('--host', process.env.VCLASS_HOST ?? '0.0.0.0');
const token = arg('--token', process.env.VCLASS_TOKEN ?? randomUUID());

// Durable classes live in SQLite through the Rust core. Pass --data to move the file; without a core
// binary the classroom still runs, on IndexedDB inside the browser.
const dataPath = resolve(arg('--data', process.env.VCLASS_DATA ?? join(homedir(), '.vclass', 'classroom.sqlite')));
const coreBinary = args.includes('--no-store')
  ? null
  : findCore({ flag: arg('--core', process.env.VCLASS_CORE), repoRoot: join(here, '..', '..') });
const core = coreBinary ? createCoreClient({ binary: coreBinary, database: dataPath }) : null;

// Optional: the local AI service (Python + SymPy). Offline by construction, loopback only, and the
// classroom works exactly the same when it is absent.
const aiPort = Number(arg('--ai-port', process.env.VCLASS_AI_PORT ?? '8790'));
const ai = args.includes('--no-ai')
  ? { ok: false, reason: 'disabled with --no-ai' }
  : await startAiService({ port: aiPort, repoRoot: join(here, '..', '..') });
const relay = attachRelay({
  token,
  // a room name alone never opens a lesson: the visitor needs a share ticket (share-api.mjs)
  authorizeViewer: (req, room) => shares.authorizeViewer(req, room),
  healthExtra: () => ({
    ...(core ? { store: 'sqlite', dataPath } : { store: 'unavailable' }),
    ai: ai?.ok ? 'sympy' : 'offline engine',
    share: 'ticket',
  }),
});

const shares = createShareApi({
  token,
  storageFile: `${dataPath}.shares.json`,
  // revoking a link ends the streams that are already open, not only the next one
  closeRoom: (room) => relay.closeRoom(room),
  viewerCount: (room) => relay.roomStats(room).viewers,
});
await shares.ready;

const storeApi = createStoreApi({ core, token });

/**
 * What this machine is, for the teacher's own eyes (Vclass.md §15). Loopback only: hardware details
 * of the teacher's computer are not something a student's phone should be able to read.
 */
const systemApi = {
  async handle(req, res) {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/api/system') return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, HEAD' });
      res.end(JSON.stringify({ ok: false, error: 'method not allowed' }));
      return true;
    }
    if (!isLoopback(req)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'the hardware report answers the teacher machine only' }));
      return true;
    }
    const report = await systemReport();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, report }));
    return true;
  },
};
// same-origin door to the AI service: a student's browser cannot open it (loopback peers only)
const aiProxy = createAiProxy({ base: ai?.ok ? ai.base : null });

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
    // the shell, the worker and the manifest must always revalidate: an immutable worker
    // would pin students to a stale offline copy of the app forever
    'Cache-Control': /(index\.html|sw\.js|manifest\.webmanifest)$/.test(file)
      ? 'no-cache'
      : 'public, max-age=31536000, immutable',
  };
}

/** The app shell, marked with the store this launcher has so the app never has to guess. */
async function shellHtml() {
  // read per request: a rebuilt app must never be shadowed by an earlier copy of the shell
  const raw = await readFile(shellPath, 'utf8');
  const meta =
    `<meta name="vclass-store" content="${core ? 'sqlite' : 'unavailable'}" />` +
    (ai?.ok ? '<meta name="vclass-ai" content="/api/ai" />' : '');
  const marked = raw.includes('</title>') ? raw.replace('</title>', `</title>${meta}`) : raw.replace('</head>', `${meta}</head>`);
  return Buffer.from(marked);
}

const server = createServer(async (req, res) => {
  if (process.env.VCLASS_DEBUG) console.log(`req ${req.method} ${req.url}`);
  try {
    if (await aiProxy.handle(req, res)) return;
    if (await storeApi.handle(req, res)) return;
    if (await systemApi.handle(req, res)) return;
    if (await shares.handle(req, res)) return;
    if (await relay.handle(req, res)) return;
  } catch (e) {
    // a broken request must never take the classroom down mid-lesson
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('the request failed\n');
    } else {
      res.end();
    }
    console.error(`request failed: ${e?.message ?? e}`);
    return;
  }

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
    res.writeHead(200, headersFor('index.html'));
    res.end(req.method === 'HEAD' ? undefined : await shellHtml());
    return;
  }

  if (file === shellPath) {
    res.writeHead(200, headersFor('index.html'));
    res.end(req.method === 'HEAD' ? undefined : await shellHtml());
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
  return openCommand(process.platform, url, openInApp ? undefined : null);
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
  if (core) console.log(`Classes are stored in ${dataPath}`);
  else console.log('No classroom store found: classes stay in the browser (build crates/vclass-core).');
  console.log(`Share sessions are stored in ${dataPath}.shares.json`);
  if (ai?.ok) console.log(`AI service: SymPy at ${ai.base} (mathematics, unclear speech)`);
  else console.log(`AI service: not started — ${ai?.reason ?? 'unknown'} (the offline engine still answers).`);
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
    ai?.ok && ai.stop();
    core?.close();
    server.close(() => process.exit(0));
  });
}
