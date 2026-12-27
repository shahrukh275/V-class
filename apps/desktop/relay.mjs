/**
 * LAN classroom relay.
 *
 * Students on the same network open the classroom page served by this process and receive the
 * teacher's board through Server-Sent Events. No cloud, no accounts, no extra dependencies.
 * The teacher publishes with a token; students only read — and only with a share ticket: the stream
 * fails closed unless the caller passes `authorizeViewer` (see share-api.mjs), so a room name alone
 * no longer opens a lesson.
 */

const json = (res, status, body, extra = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extra });
  res.end(JSON.stringify(body));
};

const HEARTBEAT_MS = 20_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  // the browser page sends both headers; a preflight that omits one silently blocks publishing
  'Access-Control-Allow-Headers': 'content-type, x-vclass-token, x-vclass-publisher',
  'Access-Control-Max-Age': '600',
};

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('classroom state is too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** A publisher that has not posted for this long is treated as gone. */
const PUBLISHER_TTL = 10_000;

export function attachRelay({
  token,
  maxBody = 2_000_000,
  maxAudioFrameChars = 24_000,
  maxAudioPerSecond = 40,
  maxRooms = 64,
  maxViewers = 40,
  healthExtra,
  /** (req, room) => {ok} | {ok:false, status, error}; the only way into a stream */
  authorizeViewer = null,
  /** false only for a caller that is not a classroom (tests of the transport alone) */
  requireViewerAuth = true,
} = {}) {
  if (!token) throw new Error('the relay needs a publish token');
  const rooms = new Map();

  const room = (id) => {
    let entry = rooms.get(id);
    if (!entry) {
      if (rooms.size >= maxRooms) {
        // drop the longest-idle classroom rather than growing without limit
        const oldest = [...rooms.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) {
          for (const res of oldest[1].viewers) res.end();
          rooms.delete(oldest[0]);
        }
      }
      entry = { seq: 0, state: null, at: Date.now(), viewers: new Set(), publishers: new Map() };
      rooms.set(id, entry);
    }
    return entry;
  };

  const broadcast = (entry, payload) => {
    const frame = `event: state\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of entry.viewers) {
      try {
        res.write(frame);
      } catch {
        entry.viewers.delete(res);
      }
    }
  };

  /** Returns true when the request belonged to the relay. */
  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (!url.pathname.startsWith('/api/')) return false;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
      return true;
    }

    if (url.pathname === '/api/health') {
      json(
        res,
        200,
        {
          ok: true,
          rooms: rooms.size,
          viewers: [...rooms.values()].reduce((n, r) => n + r.viewers.size, 0),
          ...(healthExtra ? healthExtra() : {}),
        },
        CORS,
      );
      return true;
    }

    const match = /^\/api\/classroom\/([A-Za-z0-9_-]{1,64})\/(state|stream|meta|audio)$/.exec(url.pathname);
    if (!match) {
      json(res, 404, { error: 'unknown relay endpoint' }, CORS);
      return true;
    }
    const [, id, action] = match;

    if (action === 'state') {
      if (req.method !== 'POST') {
        json(res, 405, { error: 'publishing a classroom state needs POST' }, { ...CORS, Allow: 'POST, OPTIONS' });
        return true;
      }
      if (req.headers['x-vclass-token'] !== token) {
        json(res, 401, { error: 'the teacher token is wrong or missing' }, CORS);
        return true;
      }
      let snapshot;
      try {
        const raw = await readBody(req, maxBody);
        snapshot = JSON.parse(raw);
      } catch (err) {
        const status = err?.status ?? 400;
        json(res, status, { error: status === 413 ? 'classroom state is too large' : 'the classroom state is not valid JSON' }, CORS);
        return true;
      }
      if (!snapshot || typeof snapshot !== 'object') {
        json(res, 400, { error: 'the classroom state must be an object' }, CORS);
        return true;
      }
      const entry = room(id);
      // One writer per classroom. The token says "a teacher"; this header says *which* teacher window,
      // so a second window is told to stop instead of silently overwriting the live board. It is a
      // courtesy between cooperating pages, not the authority boundary — the token is that.
      const publisher = typeof req.headers['x-vclass-publisher'] === 'string' ? req.headers['x-vclass-publisher'].slice(0, 64) : '';
      if (publisher) {
        const now = Date.now();
        for (const [who, at] of entry.publishers) {
          if (now - at > PUBLISHER_TTL) entry.publishers.delete(who);
        }
        const rival = [...entry.publishers.keys()].find((who) => who !== publisher);
        if (rival) {
          json(res, 409, { error: 'another teacher window is publishing to this classroom', holder: rival }, CORS);
          return true;
        }
        entry.publishers.set(publisher, now);
      }
      entry.seq += 1;
      entry.state = snapshot;
      entry.at = Date.now();
      broadcast(entry, { seq: entry.seq, state: snapshot });
      json(res, 200, { ok: true, seq: entry.seq, viewers: entry.viewers.size }, CORS);
      return true;
    }

    if (action === 'meta') {
      const entry = rooms.get(id);
      json(res, 200, { seq: entry?.seq ?? 0, viewers: entry?.viewers.size ?? 0, updatedAt: entry?.at ?? null }, CORS);
      return true;
    }

    // audio: the real teacher's microphone, fanned out to the students watching this class
    if (action === 'audio') {
      if (req.method !== 'POST') {
        json(res, 405, { error: 'sending classroom audio needs POST' }, { ...CORS, Allow: 'POST, OPTIONS' });
        return true;
      }
      if (req.headers['x-vclass-token'] !== token) {
        json(res, 401, { error: 'the teacher token is wrong or missing' }, CORS);
        return true;
      }
      const entry = room(id);
      // One POST fans out to every watching student, so an unbounded sender is an amplifier. Count
      // before parsing; a real microphone sends about 12 frames a second at 4096 samples.
      const now = Date.now();
      if (!entry.audioSince || now - entry.audioSince >= 1_000) {
        entry.audioSince = now;
        entry.audioCount = 0;
      }
      entry.audioCount = (entry.audioCount ?? 0) + 1;
      if (entry.audioCount > maxAudioPerSecond) {
        json(res, 429, { error: 'too many audio frames; slow down' }, CORS);
        return true;
      }
      let frame = '';
      try {
        const parsed = JSON.parse(await readBody(req, maxBody));
        frame = typeof parsed?.frame === 'string' ? parsed.frame.trim() : '';
      } catch (err) {
        const status = err?.status ?? 400;
        json(res, status, { error: status === 413 ? 'audio frame is too large' : 'the audio frame is not valid JSON' }, CORS);
        return true;
      }
      if (frame.length > maxAudioFrameChars) {
        json(res, 413, { error: 'audio frame is too large' }, CORS);
        return true;
      }
      // base64 PCM16 only: a bad frame must be refused, not decoded into noise on every student device
      if (!frame || !/^[A-Za-z0-9+/]+={0,2}$/.test(frame)) {
        json(res, 400, { error: 'the audio frame must be base64 PCM' }, CORS);
        return true;
      }
      entry.audioSeq = (entry.audioSeq ?? 0) + 1;
      const frameText = `event: audio\ndata: ${JSON.stringify({ seq: entry.audioSeq, frame })}\n\n`;
      for (const viewer of entry.viewers) {
        try {
          viewer.write(frameText);
        } catch {
          entry.viewers.delete(viewer);
        }
      }
      json(res, 200, { ok: true, seq: entry.audioSeq, viewers: entry.viewers.size }, CORS);
      return true;
    }

    // stream: students subscribe here
    if (requireViewerAuth) {
      const verdict = authorizeViewer ? authorizeViewer(req, id) : { ok: false, status: 403, error: 'viewing is closed' };
      if (!verdict.ok) {
        json(res, verdict.status ?? 403, { error: verdict.error ?? 'not allowed to watch this classroom' }, CORS);
        return true;
      }
    }
    const entry = room(id);
    if (entry.viewers.size >= maxViewers) {
      json(res, 429, { error: 'this classroom has reached its viewer limit' }, CORS);
      return true;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...CORS,
    });
    res.write(': v-class classroom stream\n\n');
    if (entry.state) {
      res.write(`event: state\ndata: ${JSON.stringify({ seq: entry.seq, state: entry.state })}\n\n`);
    }
    entry.viewers.add(res);

    const heartbeat = setInterval(() => {
      // a revoked or expired ticket must stop the stream, not just fail the next connection
      if (requireViewerAuth && authorizeViewer) {
        const verdict = authorizeViewer(req, id);
        if (!verdict.ok) {
          try {
            res.write(`event: closed\ndata: ${JSON.stringify({ error: verdict.error ?? 'access ended' })}\n\n`);
          } catch {
            /* the viewer is already gone */
          }
          clearInterval(heartbeat);
          entry.viewers.delete(res);
          res.end();
          return;
        }
      }
      try {
        res.write(': ping\n\n');
      } catch {
        /* the viewer is gone; cleanup below handles it */
      }
    }, HEARTBEAT_MS);

    const drop = () => {
      clearInterval(heartbeat);
      entry.viewers.delete(res);
    };
    req.on('close', drop);
    res.on('close', drop);
    return true;
  }

  /** Ends every viewer of a room. Returns how many streams were closed. */
  function closeRoom(id) {
    const entry = rooms.get(id);
    if (!entry) return 0;
    let closed = 0;
    for (const res of entry.viewers) {
      try {
        res.write(`event: closed\ndata: ${JSON.stringify({ error: 'the teacher stopped sharing this class' })}\n\n`);
        res.end();
        closed += 1;
      } catch {
        /* already closed */
      }
    }
    entry.viewers.clear();
    return closed;
  }

  function roomStats(id) {
    const entry = rooms.get(id);
    return { seq: entry?.seq ?? 0, viewers: entry?.viewers.size ?? 0, updatedAt: entry?.at ?? null };
  }

  return { handle, rooms, closeRoom, roomStats };
}
