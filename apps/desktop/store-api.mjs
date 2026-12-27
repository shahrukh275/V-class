/**
 * `/api/sessions` — the saved classes, backed by the Rust core.
 *
 * The launcher's `/api/health` (from the relay) reports whether this store is present, so the browser
 * can choose between SQLite and IndexedDB before it saves anything.
 *
 * Writes are the teacher's: they need the printed token, or must come from the teacher's own machine
 * on this server's own origin. Reads are open, exactly like the live relay — a student who can watch
 * the board can reopen the class that board came from. No CORS headers are sent, so another website
 * cannot read or write through the teacher's browser.
 */
const MAX_BODY = 8 * 1024 * 1024;

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function isLoopback(req) {
  const address = req.socket.remoteAddress ?? '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

/** Same-origin means the request's Origin names the host it was sent to — our own page, not another site. */
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.host ?? '');
  } catch {
    return false;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('that class is too large to save'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function createStoreApi({ core, token }) {
  /** May this request change a saved class? */
  const mayWrite = (req) => {
    const offered = req.headers['x-vclass-token'];
    if (typeof offered === 'string' && offered === token) return true;
    return isLoopback(req) && sameOrigin(req);
  };

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://launcher');
    // Only the saved-class and command-book routes belong to this module; the relay owns the rest of /api.
    const owned = url.pathname.startsWith('/api/sessions') || url.pathname.startsWith('/api/commands');
    if (!owned) return false;
    if (process.env.VCLASS_DEBUG) console.log(`store: ${req.method} ${url.pathname}`);

    if (!core) {
      json(res, 503, { error: 'this launcher has no classroom store; classes stay in the browser' });
      return true;
    }

    const parts = url.pathname.split('/').filter(Boolean); // api, sessions, [id], [verify]

    if (parts[1] === 'sessions' && parts.length === 2 && req.method === 'GET') {
      try {
        const reply = await core.list();
        json(res, 200, { sessions: reply.sessions });
      } catch (e) {
        json(res, 500, { error: e.message });
      }
      return true;
    }

    if (parts[1] === 'sessions' && parts.length === 2 && req.method === 'POST') {
      if (!mayWrite(req)) {
        json(res, 403, { error: 'only the teacher may save a class' });
        return true;
      }
      let body;
      try {
        body = JSON.parse(await readBody(req));
      } catch (e) {
        json(res, e.status ?? 400, { error: e.status ? e.message : 'expected a JSON class' });
        return true;
      }
      try {
        const reply = await core.save({
          id: body.id,
          title: body.title,
          snapshot: body.snapshot,
          tape: body.tape ?? null,
          expected_revision: body.expectedRevision ?? null,
        });
        json(res, 201, { session: reply.session });
      } catch (e) {
        json(res, 400, { error: e.message });
      }
      return true;
    }

    if (parts[1] === 'sessions' && parts.length >= 3 && req.method === 'GET') {
      const id = decodeURIComponent(parts[2]);
      try {
        if (parts[3] === 'verify') {
          const reply = await core.verify(id);
          json(res, 200, { report: reply.report });
        } else if (parts.length === 3) {
          const reply = await core.load(id);
          json(res, 200, { session: reply.session, snapshot: reply.snapshot, tape: reply.tape ?? null });
        } else {
          json(res, 404, { error: 'no such route' });
        }
      } catch (e) {
        json(res, /no saved class/.test(e.message) ? 404 : 500, { error: e.message });
      }
      return true;
    }

    if (parts[1] === 'sessions' && parts.length === 3 && req.method === 'DELETE') {
      if (!mayWrite(req)) {
        json(res, 403, { error: 'only the teacher may delete a class' });
        return true;
      }
      try {
        const reply = await core.remove(decodeURIComponent(parts[2]));
        json(res, 200, { removed: reply.removed });
      } catch (e) {
        json(res, 400, { error: e.message });
      }
      return true;
    }

    // The teacher's command book. Reads are teacher-only too: the book is lesson material, and the
    // student page never asks for it, so the narrower rule costs nothing.
    if (parts[1] === 'commands') {
      if (!mayWrite(req)) {
        json(res, 403, { error: 'only the teacher may read or change the command book' });
        return true;
      }
      try {
        if (parts.length === 2 && req.method === 'GET') {
          const reply = await core.listCommands();
          json(res, 200, { commands: reply.commands });
          return true;
        }
        if (parts.length === 3 && parts[2] === 'history' && req.method === 'GET') {
          const reply = await core.commandHistory(50);
          json(res, 200, { changes: reply.changes });
          return true;
        }
        if (parts.length === 2 && req.method === 'POST') {
          const body = JSON.parse(await readBody(req));
          if (!Array.isArray(body?.commands)) {
            json(res, 400, { error: 'expected {"commands": [...]}' });
            return true;
          }
          const reply = await core.putCommands(
            body.commands.map((c) => ({
              command_id: c.command_id,
              version: c.version,
              body: typeof c.body === 'string' ? c.body : JSON.stringify(c.body ?? {}),
              expected_version: c.expected_version,
            })),
          );
          json(res, 200, { outcomes: reply.outcomes });
          return true;
        }
        if (parts.length === 3 && req.method === 'DELETE') {
          const reply = await core.deleteCommand(decodeURIComponent(parts[2]));
          json(res, 200, { removed: reply.removed });
          return true;
        }
      } catch (e) {
        json(res, e instanceof SyntaxError ? 400 : e.status ?? 500, {
          error: e instanceof SyntaxError ? 'expected JSON' : e.message,
        });
        return true;
      }
      json(res, 405, { error: 'method not allowed', allow: 'GET, POST, DELETE' });
      return true;
    }

    json(res, 405, { error: 'method not allowed', allow: 'GET, POST, DELETE' });
    return true;
  }

  return { handle };
}
