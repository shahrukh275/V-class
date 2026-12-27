/**
 * `/api/ai/*` — the launcher's same-origin door to the local AI service.
 *
 * The Python service listens on loopback only, but a browser tab cannot always reach a second
 * loopback port (published-container and remote-preview setups isolate it). The launcher already
 * answers the page, so it forwards these two calls itself, and only for a peer on this machine:
 * a student's browser never gets to ask the AI service anything.
 */
const ROUTES = new Set(['/api/ai/health', '/api/ai/math', '/api/ai/intent']);
const MAX_BODY = 64 * 1024;

function isLoopback(req) {
  const address = req.socket.remoteAddress ?? '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

export function createAiProxy({ base, fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  if (!base) return { handle: () => false };

  async function forward(req, res, body) {
    const path = req.url.replace(/^\/api\/ai/, '');
    const init = { method: req.method, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs) };
    if (body !== undefined) init.body = body;
    try {
      const response = await fetchImpl(`${base}${path}`, init);
      const payload = await response.text();
      res.writeHead(response.status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(payload);
    } catch (error) {
      const payload = JSON.stringify({ ok: false, error: 'the AI service is not answering' });
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(payload);
    }
  }

  return {
    async handle(req, res) {
      const path = (req.url ?? '').split('?')[0];
      if (!ROUTES.has(path)) return false;
      if (!isLoopback(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'the AI service answers the teacher machine only' }));
        return true;
      }
      if (req.method === 'GET') {
        await forward(req, res, undefined);
        return true;
      }
      if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'method not allowed' }));
        return true;
      }
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > MAX_BODY) {
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'the request is too large' }));
          return true;
        }
      }
      await forward(req, res, raw);
      return true;
    },
  };
}
