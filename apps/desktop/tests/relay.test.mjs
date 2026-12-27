import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { attachRelay } from '../relay.mjs';

function request({ method = 'POST', path = '/api/classroom/class8/state', token, publisher, body = '{"objects":[]}' } = {}) {
  const stream = Readable.from(body ? [Buffer.from(body)] : []);
  stream.method = method;
  stream.url = path;
  stream.headers = {
    host: '127.0.0.1:12001',
    ...(token ? { 'x-vclass-token': token } : {}),
    ...(publisher ? { 'x-vclass-publisher': publisher } : {}),
  };
  stream.socket = { remoteAddress: '127.0.0.1' };
  return stream;
}

function response() {
  return {
    status: 0,
    body: '',
    writeHead(status) {
      this.status = status;
    },
    write() {},
    end(body) {
      this.body = body ?? '';
    },
    on() {},
  };
}

const publish = async (relay, { token = 'teacher', publisher, body } = {}) => {
  const res = response();
  await relay.handle(request({ token, publisher, body }), res);
  return res;
};

test('one teacher window owns a classroom', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const first = await publish(relay, { publisher: 'window-a' });
  assert.equal(first.status, 200);
  const again = await publish(relay, { publisher: 'window-a' });
  assert.equal(again.status, 200);
});

test('a second teacher window is refused instead of overwriting the live board', async () => {
  const relay = attachRelay({ token: 'teacher' });
  await publish(relay, { publisher: 'window-a' });
  const second = await publish(relay, { publisher: 'window-b' });
  assert.equal(second.status, 409);
  assert.match(second.body, /another teacher window/);
  assert.equal(relay.rooms.get('class8').seq, 1, 'the refused publish must not advance the class');
  assert.deepEqual(relay.rooms.get('class8').state, { objects: [] });
});

test('the owner can keep publishing after a refusal', async () => {
  const relay = attachRelay({ token: 'teacher' });
  await publish(relay, { publisher: 'window-a' });
  await publish(relay, { publisher: 'window-b' });
  const owner = await publish(relay, { publisher: 'window-a' });
  assert.equal(owner.status, 200);
  assert.equal(relay.rooms.get('class8').seq, 2);
});

test('a token is still required: a student looking at the room cannot publish', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const res = await publish(relay, { token: 'guessed', publisher: 'window-a' });
  assert.equal(res.status, 401);
});

test('without a publisher header the relay behaves as before (manual and scripted publishes)', async () => {
  const relay = attachRelay({ token: 'teacher' });
  assert.equal((await publish(relay, {})).status, 200);
  assert.equal((await publish(relay, {})).status, 200);
});

test('rooms are independent: the same window may publish to two classrooms', async () => {
  const relay = attachRelay({ token: 'teacher' });
  await publish(relay, { publisher: 'window-a' });
  const other = response();
  await relay.handle(request({ path: '/api/classroom/class9/state', token: 'teacher', publisher: 'window-a' }), other);
  assert.equal(other.status, 200);
});

test('the stream fails closed when nobody is authorised to watch', async () => {
  // the default is deny: a relay attached without a viewer check serves no board at all
  const relay = attachRelay({ token: 'teacher' });
  const res = response();
  await relay.handle(request({ method: 'GET', path: '/api/classroom/class8/stream' }), res);
  assert.equal(res.status, 403);
  assert.match(res.body, /viewing is closed/);
});

test('an authoriser is asked for every stream and its verdict is honoured', async () => {
  const seen = [];
  const relay = attachRelay({
    token: 'teacher',
    authorizeViewer: (req, room) => {
      seen.push(room);
      return room === 'open-room' ? { ok: true } : { ok: false, status: 401, error: 'no ticket' };
    },
  });
  const refused = response();
  await relay.handle(request({ method: 'GET', path: '/api/classroom/closed-room/stream' }), refused);
  assert.equal(refused.status, 401);
  assert.match(refused.body, /no ticket/);
  assert.deepEqual(seen, ['closed-room']);
});

test('closing a room ends its viewers', async () => {
  const relay = attachRelay({ token: 'teacher', requireViewerAuth: false });
  const frames = [];
  const res = response();
  res.write = (chunk) => frames.push(String(chunk ?? ''));
  res.end = (chunk) => frames.push(String(chunk ?? ''));
  const req = request({ method: 'GET', path: '/api/classroom/class8/stream' });
  // the relay clears its heartbeat when the request closes; the fake must be able to say so,
  // otherwise the interval keeps the test process alive
  const onClose = [];
  req.on = (event, handler) => {
    if (event === 'close') onClose.push(handler);
  };
  await relay.handle(req, res);
  assert.equal(relay.roomStats('class8').viewers, 1);

  assert.equal(relay.closeRoom('class8'), 1);
  onClose.forEach((handler) => handler());
  assert.equal(relay.roomStats('class8').viewers, 0);
  assert.match(frames.join(''), /event: closed/);
  assert.equal(relay.closeRoom('class8'), 0);
});

test('classroom audio needs the teacher token', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const res = response();
  await relay.handle(
    request({ path: '/api/classroom/class8/audio', token: 'guessed', body: '{"frame":"AAAAAA=="}' }),
    res,
  );
  assert.equal(res.status, 401);
});

test('a teacher voice frame is fanned out to the students watching', async () => {
  const relay = attachRelay({ token: 'teacher', requireViewerAuth: false });
  const frames = [];
  const viewer = response();
  viewer.write = (chunk) => frames.push(String(chunk ?? ''));
  viewer.end = (chunk) => frames.push(String(chunk ?? ''));
  const req = request({ method: 'GET', path: '/api/classroom/class8/stream' });
  const onClose = [];
  req.on = (event, handler) => {
    if (event === 'close') onClose.push(handler);
  };
  await relay.handle(req, viewer);
  assert.equal(relay.roomStats('class8').viewers, 1);

  const sent = response();
  await relay.handle(
    request({ path: '/api/classroom/class8/audio', token: 'teacher', body: '{"frame":"AAAAAA=="}' }),
    sent,
  );
  assert.equal(sent.status, 200);
  assert.match(frames.join(''), /event: audio/);
  assert.match(frames.join(''), /AAAAAA==/);
  assert.equal(relay.rooms.get('class8').audioSeq, 1);

  relay.closeRoom('class8');
  onClose.forEach((handler) => handler());
});

test('a malformed voice frame is refused, not broadcast', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const res = response();
  await relay.handle(
    request({ path: '/api/classroom/class8/audio', token: 'teacher', body: '{"frame":"not base64!"}' }),
    res,
  );
  assert.equal(res.status, 400);
  assert.match(res.body, /base64 PCM/);
});

test('an oversized voice frame is refused before fan-out', async () => {
  const relay = attachRelay({ token: 'teacher', maxAudioFrameChars: 32 });
  const res = response();
  await relay.handle(
    request({ path: '/api/classroom/class8/audio', token: 'teacher', body: JSON.stringify({ frame: 'A'.repeat(40) }) }),
    res,
  );
  assert.equal(res.status, 413);
  assert.match(res.body, /too large/);
});

test('a flooding publisher is rate-limited instead of amplified to every student', async () => {
  const relay = attachRelay({ token: 'teacher', maxAudioPerSecond: 0 });
  const res = response();
  await relay.handle(
    request({ path: '/api/classroom/class8/audio', token: 'teacher', body: '{"frame":"AAAAAA=="}' }),
    res,
  );
  assert.equal(res.status, 429);
  assert.match(res.body, /too many audio frames/);
});

// --- WebRTC signalling for the teacher's camera (ADR-046) ---

const rtcBody = (over = {}) => JSON.stringify({ peer: 'p1', kind: 'offer', sdp: { type: 'offer', sdp: 'v=0' }, ...over });

async function openViewer(relay, room = 'class8') {
  const frames = [];
  const viewer = response();
  viewer.write = (chunk) => frames.push(String(chunk ?? ''));
  viewer.end = (chunk) => frames.push(String(chunk ?? ''));
  const req = request({ method: 'GET', path: `/api/classroom/${room}/stream` });
  const onClose = [];
  req.on = (event, handler) => {
    if (event === 'close') onClose.push(handler);
  };
  await relay.handle(req, viewer);
  return { frames, close: () => { relay.closeRoom(room); onClose.forEach((handler) => handler()); } };
}

test('rtc signalling fails closed for a viewer without a ticket', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const res = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', body: rtcBody() }), res);
  assert.equal(res.status, 403);
  assert.match(res.body, /viewing is closed/);
});

test('a ticketed student offer reaches the teacher and is not broadcast to other viewers', async () => {
  const relay = attachRelay({ token: 'teacher', authorizeViewer: () => ({ ok: true }) });
  const viewer = await openViewer(relay);
  const res = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', body: rtcBody() }), res);
  assert.equal(res.status, 200);
  assert.equal(relay.rooms.get('class8').rtc.length, 1);
  assert.equal(relay.rooms.get('class8').rtc[0].from, 'viewer');
  assert.doesNotMatch(viewer.frames.join(''), /event: rtc/, 'a student offer is for the teacher, not the class');

  const poll = response();
  await relay.handle(request({ method: 'GET', path: '/api/classroom/class8/rtc?since=0', token: 'teacher' }), poll);
  assert.equal(poll.status, 200);
  const parsed = JSON.parse(poll.body);
  assert.equal(parsed.messages.length, 1);
  assert.equal(parsed.messages[0].peer, 'p1');
  viewer.close();
});

test('the teacher answer is fanned out to the viewers and needs the token', async () => {
  const relay = attachRelay({ token: 'teacher', requireViewerAuth: false });
  const viewer = await openViewer(relay);
  const answer = JSON.stringify({ peer: 'p1', kind: 'answer', sdp: { type: 'answer', sdp: 'v=0' } });
  const sent = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body: answer }), sent);
  assert.equal(sent.status, 200);
  assert.match(viewer.frames.join(''), /event: rtc/);
  assert.match(viewer.frames.join(''), /"kind":"answer"/);

  const refused = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'guessed', body: answer }), refused);
  assert.equal(refused.status, 401);
  viewer.close();
});

test('roles cannot be swapped: a viewer cannot answer and the teacher cannot offer', async () => {
  const relay = attachRelay({ token: 'teacher', authorizeViewer: () => ({ ok: true }) });
  const viewerAnswer = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', body: rtcBody({ kind: 'answer' }) }), viewerAnswer);
  assert.equal(viewerAnswer.status, 400);
  const teacherOffer = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body: rtcBody() }), teacherOffer);
  assert.equal(teacherOffer.status, 400);
});

test('a malformed or oversized rtc message is refused, not broadcast', async () => {
  const relay = attachRelay({ token: 'teacher' });
  const badPeer = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body: rtcBody({ peer: 'bad id!' }) }), badPeer);
  assert.equal(badPeer.status, 400);
  const badSdp = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body: rtcBody({ peer: 'p1', kind: 'answer', sdp: { type: 'answer', sdp: 'x'.repeat(33_000) } }) }), badSdp);
  assert.equal(badSdp.status, 400);
  const badIce = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body: JSON.stringify({ peer: 'p1', kind: 'ice', candidate: { candidate: 'x'.repeat(2_100) } }) }), badIce);
  assert.equal(badIce.status, 400);
});

test('rtc signalling is rate limited per room and cleared when sharing ends', async () => {
  const relay = attachRelay({ token: 'teacher', maxRtcPerSecond: 2 });
  const body = JSON.stringify({ peer: 'p1', kind: 'answer', sdp: { type: 'answer', sdp: 'v=0' } });
  const first = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body }), first);
  assert.equal(first.status, 200);
  const second = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body }), second);
  assert.equal(second.status, 200);
  const third = response();
  await relay.handle(request({ path: '/api/classroom/class8/rtc', token: 'teacher', body }), third);
  assert.equal(third.status, 429);
  assert.ok(relay.rooms.get('class8').rtc.length > 0);
  relay.closeRoom('class8');
  assert.equal(relay.rooms.get('class8').rtc.length, 0);
});
