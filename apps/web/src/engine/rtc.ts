import { pollRtc, postRtc, type RelayConfig, type RtcSignal } from '../relay';

/**
 * WebRTC glue for the teacher's camera.
 *
 * The classroom is one network, so the peers use host candidates only: no STUN, no TURN, no paid
 * service. The teacher answers a student's offer and polls the relay for offers/ICE; the student
 * posts one offer and receives the answer over the board stream. A student retries a fresh offer
 * until a peer connection is up, so starting the camera after a student joined still works.
 */

export const LAN_RTC_CONFIG: RTCConfiguration = { iceServers: [] };

export interface PeerLike {
  addTrack(track: MediaStreamTrack, stream: MediaStream): void;
  addTransceiver?(kind: 'video', init: { direction: 'recvonly' }): void;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  createAnswer(): Promise<RTCSessionDescriptionInit>;
  createOffer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>;
  addIceCandidate(candidate: RTCIceCandidateInit): Promise<void>;
  close(): void;
  onicecandidate: ((event: RTCPeerConnectionIceEvent) => void) | null;
  ontrack: ((event: RTCTrackEvent) => void) | null;
  connectionState: RTCPeerConnectionState;
  localDescription: RTCSessionDescriptionInit | null;
}

export type PeerFactory = () => PeerLike;
export type SignalPost = (signal: RtcSignal) => Promise<boolean> | boolean;
export type SignalPoll = (since: number) => Promise<{ seq: number; messages: RtcSignal[] }>;

export function newPeerId(): string {
  const raw = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `p${raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)}`;
}

const defaultPeer: PeerFactory = () => new RTCPeerConnection(LAN_RTC_CONFIG);

export interface TeacherLinkOptions {
  config: RelayConfig;
  stream: MediaStream;
  createPeer?: PeerFactory;
  post?: SignalPost;
  poll?: SignalPoll;
  intervalMs?: number;
  onPeers?: (count: number) => void;
}

/** Teacher side: one peer connection per student that sent an offer. */
export class TeacherCameraLink {
  private readonly peers = new Map<string, PeerLike>();
  private since = 0;
  private timer: number | null = null;
  private busy = false;
  private stopped = false;
  private readonly createPeer: PeerFactory;
  private readonly post: SignalPost;
  private readonly poll: SignalPoll;
  private readonly intervalMs: number;

  constructor(private readonly options: TeacherLinkOptions) {
    this.createPeer = options.createPeer ?? defaultPeer;
    this.post = options.post ?? ((signal) => postRtc(options.config, signal));
    this.poll = options.poll ?? ((since) => pollRtc(options.config, since));
    this.intervalMs = options.intervalMs ?? 700;
  }

  get peerCount(): number {
    return this.peers.size;
  }

  start() {
    if (this.stopped || this.timer !== null) return;
    void this.tick();
    this.timer = globalThis.setInterval(() => void this.tick(), this.intervalMs) as unknown as number;
  }

  /** Public so a test can drive one poll without waiting for the timer. */
  async tick(): Promise<void> {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      const { seq, messages } = await this.poll(this.since);
      if (seq > this.since) this.since = seq;
      for (const message of messages) await this.handle(message);
    } finally {
      this.busy = false;
    }
  }

  async handle(message: RtcSignal): Promise<void> {
    if (this.stopped || !message || typeof message.peer !== 'string') return;
    if (message.kind === 'offer' && message.sdp) {
      this.closePeer(message.peer);
      const peer = this.createPeer();
      this.peers.set(message.peer, peer);
      peer.onicecandidate = (event) => {
        const candidate = event.candidate?.toJSON();
        if (candidate?.candidate) {
          void this.post({
            peer: message.peer,
            kind: 'ice',
            candidate: { candidate: candidate.candidate, sdpMid: candidate.sdpMid ?? null, sdpMLineIndex: candidate.sdpMLineIndex ?? null },
          });
        }
      };
      try {
        // set the offer first, then attach the camera: the answer reuses the student's recvonly m-line
        await peer.setRemoteDescription({ type: 'offer', sdp: message.sdp.sdp });
        for (const track of this.options.stream.getTracks()) peer.addTrack(track, this.options.stream);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        await this.post({ peer: message.peer, kind: 'answer', sdp: { type: 'answer', sdp: answer.sdp ?? '' } });
      } catch {
        this.closePeer(message.peer);
      }
      this.options.onPeers?.(this.peers.size);
      return;
    }
    if (message.kind === 'ice' && message.candidate) {
      const peer = this.peers.get(message.peer);
      if (peer) await peer.addIceCandidate(message.candidate).catch(() => {});
      return;
    }
    if (message.kind === 'bye') this.closePeer(message.peer);
  }

  private closePeer(id: string) {
    const peer = this.peers.get(id);
    if (!peer) return;
    try {
      peer.close();
    } catch {
      /* already closed */
    }
    this.peers.delete(id);
    this.options.onPeers?.(this.peers.size);
  }

  stop() {
    this.stopped = true;
    if (this.timer !== null) globalThis.clearInterval(this.timer);
    this.timer = null;
    for (const id of [...this.peers.keys()]) this.closePeer(id);
  }
}

export interface StudentLinkOptions {
  config: RelayConfig;
  createPeer?: PeerFactory;
  post?: SignalPost;
  onStream?: (stream: MediaStream) => void;
  onState?: (state: RTCPeerConnectionState) => void;
  retryMs?: number;
}

/** Student side: offers once and re-offers until the teacher answers. */
export class StudentCameraLink {
  readonly peer = newPeerId();
  private pc: PeerLike | null = null;
  private timer: number | null = null;
  private stopped = false;
  private readonly createPeer: PeerFactory;
  private readonly post: SignalPost;
  private readonly retryMs: number;

  constructor(private readonly options: StudentLinkOptions) {
    this.createPeer = options.createPeer ?? defaultPeer;
    this.post = options.post ?? ((signal) => postRtc(options.config, signal, true));
    this.retryMs = options.retryMs ?? 5_000;
  }

  start() {
    if (this.stopped) return;
    void this.offer();
    this.timer = globalThis.setInterval(() => {
      if (!this.stopped && this.pc?.connectionState !== 'connected') void this.offer();
    }, this.retryMs) as unknown as number;
  }

  /** Public so a test can drive one negotiation without timers. */
  async offer(): Promise<void> {
    if (this.stopped) return;
    this.pc?.close();
    const pc = this.createPeer();
    this.pc = pc;
    pc.ontrack = (event) => {
      const stream = event.streams[0];
      if (stream) this.options.onStream?.(stream);
    };
    pc.onicecandidate = (event) => {
      const candidate = event.candidate?.toJSON();
      if (candidate?.candidate) {
        void this.post({
          peer: this.peer,
          kind: 'ice',
          candidate: { candidate: candidate.candidate, sdpMid: candidate.sdpMid ?? null, sdpMLineIndex: candidate.sdpMLineIndex ?? null },
        });
      }
    };
    try {
      pc.addTransceiver?.('video', { direction: 'recvonly' });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.options.onState?.(pc.connectionState);
      await this.post({ peer: this.peer, kind: 'offer', sdp: { type: 'offer', sdp: pc.localDescription?.sdp ?? offer.sdp ?? '' } });
    } catch {
      this.options.onState?.('failed');
    }
  }

  async handle(message: RtcSignal): Promise<void> {
    if (this.stopped || !this.pc || message.peer !== this.peer) return;
    if (message.kind === 'answer' && message.sdp) {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: message.sdp.sdp }).catch(() => {});
      this.options.onState?.(this.pc.connectionState);
      return;
    }
    if (message.kind === 'ice' && message.candidate) {
      await this.pc.addIceCandidate(message.candidate).catch(() => {});
    }
  }

  stop() {
    this.stopped = true;
    if (this.timer !== null) globalThis.clearInterval(this.timer);
    this.timer = null;
    void this.post({ peer: this.peer, kind: 'bye' });
    this.pc?.close();
    this.pc = null;
  }
}
