import { pollRtc, postRtc, type RelayConfig, type RtcSignal } from '../relay';

/**
 * WebRTC glue for the teacher's camera.
 *
 * A LAN classroom uses host candidates only; a public gateway adds STUN and, when configured through
 * `VITE_TURN_*`, a TURN relay. The teacher answers a student's offer and polls the relay for offers/ICE; the
 * student posts one offer and receives the answer over the board stream. A student retries a fresh
 * offer until a peer connection is up, so starting the camera after a student joined still works.
 */

export const LAN_RTC_CONFIG: RTCConfiguration = { iceServers: [] };

/**
 * Internet peers need a STUN server to discover their public address; a LAN-only classroom must
 * not depend on one. The gateway is served from a public origin, so a non-private hostname uses
 * the free public STUN service; a self-hosted deployment can override it with VITE_STUN_URL and
 * add a TURN relay with VITE_TURN_URL/USERNAME/CREDENTIAL.
 */
const DEFAULT_STUN_URL = 'stun:stun.l.google.com:19302';

export interface IceSettings {
  stunUrl?: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
}

function isPrivateHost(host: string): boolean {
  return (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host.endsWith('.local')
  );
}

/** LAN stays host-only; a public classroom gets STUN and, when configured, a TURN relay. */
export function iceServers(host: string, settings: IceSettings): RTCIceServer[] {
  if (isPrivateHost(host)) return [];
  const servers: RTCIceServer[] = [];
  if (settings.stunUrl) servers.push({ urls: settings.stunUrl });
  if (settings.turnUrl) {
    const urls = settings.turnUrl.split(',').map((url) => url.trim()).filter(Boolean);
    if (urls.length) {
      servers.push({
        urls,
        ...(settings.turnUsername ? { username: settings.turnUsername } : {}),
        ...(settings.turnCredential ? { credential: settings.turnCredential } : {}),
      });
    }
  }
  return servers;
}

function envIceSettings(): IceSettings {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return {
    stunUrl: env.VITE_STUN_URL || DEFAULT_STUN_URL,
    turnUrl: env.VITE_TURN_URL,
    turnUsername: env.VITE_TURN_USERNAME,
    turnCredential: env.VITE_TURN_CREDENTIAL,
  };
}

// The gateway mints short-lived coturn credentials (RFC 5766 REST); a static credential in a build
// variable is visible to every student and never expires, so it is only the fallback.
let turnCache: IceSettings | null = null;

export async function loadTurnCredentials(host = globalThis.location?.hostname ?? ''): Promise<void> {
  if (isPrivateHost(host)) return;
  try {
    const response = await fetch('/api/gateway/turn', { credentials: 'same-origin' });
    if (!response.ok) return;
    const reply = (await response.json()) as {
      urls?: string[];
      username?: string;
      credential?: string;
    };
    if (!reply.urls?.length || !reply.username || !reply.credential) return;
    turnCache = {
      turnUrl: reply.urls.join(','),
      turnUsername: reply.username,
      turnCredential: reply.credential,
    };
  } catch {
    // no gateway (a LAN classroom): host candidates are all that is needed
  }
}

export function rtcConfiguration(host = globalThis.location?.hostname ?? ''): RTCConfiguration {
  return { iceServers: iceServers(host, { ...envIceSettings(), ...(turnCache ?? {}) }) };
}

export interface PeerLike {
  addTrack(track: MediaStreamTrack, stream: MediaStream): void;
  addTransceiver?(kind: 'audio' | 'video', init: { direction: 'recvonly' | 'sendrecv' }): void;
  getSenders?(): Array<{ track: MediaStreamTrack | null; replaceTrack(track: MediaStreamTrack | null): Promise<void> }>;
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

const defaultPeer: PeerFactory = () => new RTCPeerConnection(rtcConfiguration());

export interface TeacherLinkOptions {
  config: RelayConfig;
  stream: MediaStream;
  createPeer?: PeerFactory;
  post?: SignalPost;
  poll?: SignalPoll;
  intervalMs?: number;
  onPeers?: (count: number) => void;
  /** the student's camera/microphone, once the answer has negotiated it */
  onStudentStream?: (peer: string, stream: MediaStream) => void;
  /** the live peer ids, for the teacher's mute controls */
  onPeerList?: (peers: string[]) => void;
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
      peer.ontrack = (event) => {
        const stream = event.streams[0];
        if (stream) this.options.onStudentStream?.(message.peer, stream);
      };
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
      this.options.onPeerList?.([...this.peers.keys()]);
      return;
    }
    if (message.kind === 'ice' && message.candidate) {
      const peer = this.peers.get(message.peer);
      if (peer) await peer.addIceCandidate(message.candidate).catch(() => {});
      return;
    }
    if (message.kind === 'bye') this.closePeer(message.peer);
  }

  /** Mute the student's microphone or camera from the teacher's side. */
  control(peer: string, control: { audio?: boolean; video?: boolean }): void {
    if (!this.peers.has(peer)) return;
    void this.post({ peer, kind: 'control', control });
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
    this.options.onPeerList?.([...this.peers.keys()]);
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
  /** what this student sends to the teacher; omit for a listen-only viewer */
  localStream?: MediaStream;
  /** teacher-issued mute controls */
  onControl?: (control: { audio?: boolean | null; video?: boolean | null }) => void;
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
      const local = this.options.localStream;
      const hasVideo = Boolean(local?.getVideoTracks().length);
      if (local) for (const track of local.getTracks()) pc.addTrack(track, local);
      // a sendrecv track creates its own transceiver; only a listen-only student needs an explicit
      // video m-line, so the teacher's answer can reuse it.
      if (!hasVideo) pc.addTransceiver?.('video', { direction: 'recvonly' });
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
      return;
    }
    if (message.kind === 'control' && message.control) {
      this.applyControl(message.control);
      this.options.onControl?.(message.control);
    }
  }

  /**
   * Swap what the teacher sees without a new negotiation: the camera becomes the student's screen, and
   * `null` turns the picture off. A student who never sent video has no sender to swap, so this answers
   * false and the caller keeps the camera.
   */
  async replaceVideo(track: MediaStreamTrack | null): Promise<boolean> {
    if (this.stopped || !this.pc) return false;
    const sender = this.pc.getSenders?.().find((candidate) => candidate.track?.kind === 'video');
    if (!sender) return false;
    await sender.replaceTrack(track).catch(() => {});
    return true;
  }

  /** Local self-mute; the teacher's control uses the same track switches. */
  setMuted(kind: 'audio' | 'video', muted: boolean): void {
    const tracks = kind === 'audio' ? this.options.localStream?.getAudioTracks() : this.options.localStream?.getVideoTracks();
    for (const track of tracks ?? []) track.enabled = !muted;
  }

  private applyControl(control: { audio?: boolean | null; video?: boolean | null }): void {
    if (typeof control.audio === 'boolean') {
      for (const track of this.options.localStream?.getAudioTracks() ?? []) track.enabled = control.audio;
    }
    if (typeof control.video === 'boolean') {
      for (const track of this.options.localStream?.getVideoTracks() ?? []) track.enabled = control.video;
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
