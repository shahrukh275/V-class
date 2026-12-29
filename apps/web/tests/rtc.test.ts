import { describe, expect, it } from 'vitest';
import { StudentCameraLink, TeacherCameraLink, newPeerId, type PeerLike } from '../src/engine/rtc';
import { postRtc, type RelayConfig, type RtcSignal } from '../src/relay';

const config: RelayConfig = { base: 'http://127.0.0.1:7777', room: 'class8', token: 'teacher' };

class FakePeer {
  tracks: MediaStreamTrack[] = [];
  remote: RTCSessionDescriptionInit[] = [];
  ice: RTCIceCandidateInit[] = [];
  closed = false;
  transceiver = false;
  connectionState: RTCPeerConnectionState = 'new';
  localDescription: RTCSessionDescriptionInit | null = null;
  onicecandidate: ((event: RTCPeerConnectionIceEvent) => void) | null = null;
  ontrack: ((event: RTCTrackEvent) => void) | null = null;

  addTrack(track: MediaStreamTrack) {
    this.tracks.push(track);
  }
  addTransceiver() {
    this.transceiver = true;
  }
  async setRemoteDescription(description: RTCSessionDescriptionInit) {
    this.remote.push(description);
  }
  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'answer', sdp: 'answer-sdp' };
  }
  async createOffer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'offer', sdp: 'offer-sdp' };
  }
  async setLocalDescription(description: RTCSessionDescriptionInit) {
    this.localDescription = description;
  }
  async addIceCandidate(candidate: RTCIceCandidateInit) {
    this.ice.push(candidate);
  }
  close() {
    this.closed = true;
  }
}

const fakeStream = (): MediaStream => ({ getTracks: () => [{ kind: 'video' } as MediaStreamTrack] }) as unknown as MediaStream;

describe('the teacher camera link (ADR-046)', () => {
  it('answers a student offer with the camera track and publishes the answer', async () => {
    const peer = new FakePeer();
    const signals: RtcSignal[] = [];
    const link = new TeacherCameraLink({
      config,
      stream: fakeStream(),
      createPeer: () => peer as unknown as PeerLike,
      post: (signal) => {
        signals.push(signal);
        return true;
      },
      poll: async () => ({
        seq: 1,
        messages: [{ peer: 'p1', kind: 'offer', sdp: { type: 'offer', sdp: 'offer-sdp' } }],
      }),
      intervalMs: 1_000_000,
    });
    await link.tick();
    expect(peer.remote).toHaveLength(1);
    expect(peer.remote[0].sdp).toBe('offer-sdp');
    expect(peer.tracks).toHaveLength(1);
    expect(signals.find((s) => s.kind === 'answer')?.sdp?.sdp).toBe('answer-sdp');
    expect(link.peerCount).toBe(1);
    link.stop();
  });

  it('receives the student stream and sends a mute control', async () => {
    const peer = new FakePeer();
    const signals: RtcSignal[] = [];
    const received: MediaStream[] = [];
    const link = new TeacherCameraLink({
      config,
      stream: fakeStream(),
      createPeer: () => peer as unknown as PeerLike,
      post: (signal) => {
        signals.push(signal);
        return true;
      },
      poll: async () => ({ seq: 0, messages: [] }),
      intervalMs: 1_000_000,
      onStudentStream: (_peer, stream) => received.push(stream),
    });
    await link.handle({ peer: 'p1', kind: 'offer', sdp: { type: 'offer', sdp: 'offer-sdp' } });
    const studentStream = fakeStream();
    peer.ontrack?.({ streams: [studentStream] } as unknown as RTCTrackEvent);
    expect(received).toEqual([studentStream]);
    link.control('p1', { audio: false, video: true });
    expect(signals.find((s) => s.kind === 'control')?.control).toEqual({ audio: false, video: true });
    link.stop();
  });

  it('forwards ICE both ways and closes the peer on bye', async () => {
    const peer = new FakePeer();
    const signals: RtcSignal[] = [];
    const link = new TeacherCameraLink({
      config,
      stream: fakeStream(),
      createPeer: () => peer as unknown as PeerLike,
      post: (signal) => {
        signals.push(signal);
        return true;
      },
      poll: async () => ({ seq: 0, messages: [] }),
      intervalMs: 1_000_000,
    });
    await link.handle({ peer: 'p1', kind: 'offer', sdp: { type: 'offer', sdp: 'offer-sdp' } });
    peer.onicecandidate?.({
      candidate: { toJSON: () => ({ candidate: 'cand-1', sdpMid: '0', sdpMLineIndex: 0 }) },
    } as unknown as RTCPeerConnectionIceEvent);
    expect(signals.some((s) => s.kind === 'ice' && s.candidate?.candidate === 'cand-1')).toBe(true);
    await link.handle({ peer: 'p1', kind: 'ice', candidate: { candidate: 'cand-2' } });
    expect(peer.ice).toEqual([{ candidate: 'cand-2' }]);
    await link.handle({ peer: 'p1', kind: 'bye' });
    expect(peer.closed).toBe(true);
    expect(link.peerCount).toBe(0);
    link.stop();
  });

  it('replaces a stale peer when a student retries the offer', async () => {
    const peers: FakePeer[] = [];
    const link = new TeacherCameraLink({
      config,
      stream: fakeStream(),
      createPeer: () => {
        const peer = new FakePeer();
        peers.push(peer);
        return peer as unknown as PeerLike;
      },
      post: () => true,
      poll: async () => ({ seq: 0, messages: [] }),
      intervalMs: 1_000_000,
    });
    await link.handle({ peer: 'p1', kind: 'offer', sdp: { type: 'offer', sdp: 'one' } });
    await link.handle({ peer: 'p1', kind: 'offer', sdp: { type: 'offer', sdp: 'two' } });
    expect(peers).toHaveLength(2);
    expect(peers[0].closed).toBe(true);
    expect(link.peerCount).toBe(1);
    link.stop();
  });
});

describe('the student camera link (ADR-046)', () => {
  it('offers recvonly, applies the answer, and hands the stream to the view', async () => {
    const peer = new FakePeer();
    const signals: RtcSignal[] = [];
    const streams: MediaStream[] = [];
    const states: RTCPeerConnectionState[] = [];
    const link = new StudentCameraLink({
      config,
      createPeer: () => peer as unknown as PeerLike,
      post: (signal) => {
        signals.push(signal);
        return true;
      },
      onStream: (stream) => streams.push(stream),
      onState: (state) => states.push(state),
      retryMs: 1_000_000,
    });
    await link.offer();
    expect(peer.transceiver).toBe(true);
    expect(peer.localDescription?.type).toBe('offer');
    expect(signals[0]).toMatchObject({ peer: link.peer, kind: 'offer' });

    await link.handle({ peer: 'someone-else', kind: 'answer', sdp: { type: 'answer', sdp: 'no' } });
    expect(peer.remote).toHaveLength(0);
    await link.handle({ peer: link.peer, kind: 'answer', sdp: { type: 'answer', sdp: 'answer-sdp' } });
    expect(peer.remote[0]).toMatchObject({ type: 'answer', sdp: 'answer-sdp' });

    const stream = fakeStream();
    peer.ontrack?.({ streams: [stream] } as unknown as RTCTrackEvent);
    expect(streams).toEqual([stream]);
    expect(states.length).toBeGreaterThan(0);

    link.stop();
    expect(signals.some((s) => s.kind === 'bye')).toBe(true);
    expect(peer.closed).toBe(true);
  });

  it('sends the student microphone and camera and obeys the teacher mute', async () => {
    const peer = new FakePeer();
    const audio = { kind: 'audio', enabled: true } as MediaStreamTrack;
    const video = { kind: 'video', enabled: true } as MediaStreamTrack;
    const local = {
      getTracks: () => [audio, video],
      getAudioTracks: () => [audio],
      getVideoTracks: () => [video],
    } as unknown as MediaStream;
    const controls: { audio?: boolean | null; video?: boolean | null }[] = [];
    const link = new StudentCameraLink({
      config,
      localStream: local,
      createPeer: () => peer as unknown as PeerLike,
      post: () => true,
      retryMs: 1_000_000,
      onControl: (control) => controls.push(control),
    });
    await link.offer();
    expect(peer.tracks).toEqual([audio, video]);
    await link.handle({ peer: link.peer, kind: 'control', control: { audio: false, video: false } });
    expect(audio.enabled).toBe(false);
    expect(video.enabled).toBe(false);
    expect(controls).toEqual([{ audio: false, video: false }]);
    link.setMuted('audio', false);
    expect(audio.enabled).toBe(true);
    link.stop();
  });

  it('never presents the teacher token from a student page', async () => {
    const calls: RequestInit[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return { ok: true } as Response;
    }) as typeof fetch;
    try {
      await postRtc(config, { peer: 'p1', kind: 'offer', sdp: { type: 'offer', sdp: 'v=0' } }, true);
      await postRtc(config, { peer: 'p1', kind: 'answer', sdp: { type: 'answer', sdp: 'v=0' } });
      expect((calls[0].headers as Record<string, string>)['x-vclass-token']).toBeUndefined();
      expect((calls[1].headers as Record<string, string>)['x-vclass-token']).toBe('teacher');
    } finally {
      globalThis.fetch = original;
    }
  });

  it('uses an unguessable peer id that fits the relay limit', () => {
    const id = newPeerId();
    expect(id).toMatch(/^p[A-Za-z0-9_-]{1,63}$/);
    expect(newPeerId()).not.toBe(id);
  });
});

import { iceServers } from '../src/engine/rtc';

describe('ICE configuration (TURN foundation)', () => {
  it('keeps a LAN classroom host-only', () => {
    expect(iceServers('192.168.0.10', { stunUrl: 'stun:x' })).toEqual([]);
    expect(iceServers('localhost', { turnUrl: 'turn:x' })).toEqual([]);
  });

  it('adds STUN and a configured TURN relay for a public classroom', () => {
    expect(
      iceServers('class.example.com', {
        stunUrl: 'stun:stun.example.com:3478',
        turnUrl: 'turn:turn.example.com:3478?transport=udp,turns:turn.example.com:5349?transport=tcp',
        turnUsername: 'teacher',
        turnCredential: 'short-lived',
      }),
    ).toEqual([
      { urls: 'stun:stun.example.com:3478' },
      {
        urls: [
          'turn:turn.example.com:3478?transport=udp',
          'turns:turn.example.com:5349?transport=tcp',
        ],
        username: 'teacher',
        credential: 'short-lived',
      },
    ]);
  });

  it('does not invent a TURN server when none is configured', () => {
    expect(iceServers('class.example.com', { stunUrl: 'stun:x' })).toEqual([{ urls: 'stun:x' }]);
  });
});

describe('short-lived TURN credentials', () => {
  it('asks the gateway and then offers the relay to every peer', async () => {
    const { loadTurnCredentials, rtcConfiguration } = await import('../src/engine/rtc');
    const calls: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(
        JSON.stringify({ urls: ['turn:media.example.com:3478'], username: '1800003600:class', credential: 'abc' }),
        { status: 200 },
      );
    }) as typeof fetch;
    try {
      await loadTurnCredentials('media.example.com');
      const servers = rtcConfiguration('media.example.com').iceServers as RTCIceServer[];
      expect(calls[0]).toBe('/api/gateway/turn');
      expect(servers.some((server) => String(server.urls).includes('turn:media.example.com'))).toBe(true);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('stays host-only on a LAN host', async () => {
    const { loadTurnCredentials } = await import('../src/engine/rtc');
    const original = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response('{}');
    }) as typeof fetch;
    try {
      await loadTurnCredentials('192.168.1.20');
      expect(called).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });
});
