import type {
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  Room as LiveKitRoom,
} from 'livekit-client';
import type { RelayConfig } from '../relay';

/**
 * Optional LiveKit SFU transport. The browser mesh stays the default and the fallback; this module
 * only runs when the gateway has LiveKit configured and hands out a token.
 */

export interface SfuToken {
  url: string;
  token: string;
  room: string;
  identity: string;
  canPublish: boolean;
}

export async function fetchSfuToken(
  config: RelayConfig,
  identity: string,
  teacher: boolean,
  publish = false,
  timeoutMs = 2500,
): Promise<SfuToken> {
  const query = new URLSearchParams({ room: config.room, identity });
  if (publish) query.set('publish', '1');
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${config.base}/api/gateway/sfu/token?${query}`, {
      headers: teacher && config.token ? { 'x-vclass-token': config.token } : undefined,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`SFU token ${response.status}`);
    const body = (await response.json()) as Partial<SfuToken>;
    if (!body.url || !body.token || body.room !== config.room || body.identity !== identity) {
      throw new Error('SFU token response is incomplete');
    }
    return {
      url: body.url,
      token: body.token,
      room: body.room,
      identity: body.identity,
      canPublish: Boolean(body.canPublish),
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface SfuLinkOptions {
  token: SfuToken;
  localStream?: MediaStream;
  teacher: boolean;
  onStream?: (peer: string, stream: MediaStream) => void;
  onStreamRemoved?: (peer: string) => void;
  onPeers?: (count: number) => void;
  onPeerList?: (peers: string[]) => void;
  onControl?: (control: { audio?: boolean | null; video?: boolean | null }) => void;
  onState?: (state: string) => void;
}

export interface CameraLink {
  start(): void;
  stop(): void;
  control?(peer: string, control: { audio?: boolean; video?: boolean }): void;
  setMuted?(kind: 'audio' | 'video', muted: boolean): void;
  /** Swap the outgoing picture (camera ↔ screen). Answers false when the transport cannot. */
  replaceVideo?(track: MediaStreamTrack | null): Promise<boolean>;
}

/** A LiveKit room with one MediaStream per remote participant. */
export class SfuLink implements CameraLink {
  private room: LiveKitRoom | null = null;
  private readonly streams = new Map<string, MediaStream>();
  private stopped = false;

  constructor(private readonly options: SfuLinkOptions) {}

  async connect(): Promise<boolean> {
    const lk = await import('livekit-client');
    const room = new lk.Room({ adaptiveStream: true, dynacast: true });
    this.room = room;
    room.on(lk.RoomEvent.TrackSubscribed, (track, _publication, participant) => {
      this.addTrack(participant.identity, track);
      this.options.onPeers?.(room.remoteParticipants.size);
      this.options.onPeerList?.([...room.remoteParticipants.keys()]);
    });
    room.on(lk.RoomEvent.TrackUnsubscribed, (track, _publication, participant) => {
      this.removeTrack(participant.identity, track.mediaStreamTrack.id);
    });
    room.on(lk.RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
      this.streams.delete(participant.identity);
      this.options.onStreamRemoved?.(participant.identity);
      this.options.onPeers?.(room.remoteParticipants.size);
      this.options.onPeerList?.([...room.remoteParticipants.keys()]);
    });
    room.on(lk.RoomEvent.DataReceived, (payload: Uint8Array) => {
      try {
        const control = JSON.parse(new TextDecoder().decode(payload)) as {
          type?: string;
          audio?: boolean | null;
          video?: boolean | null;
        };
        if (control.type === 'mute') this.options.onControl?.({ audio: control.audio, video: control.video });
      } catch {
        /* a malformed control packet is ignored, never applied */
      }
    });
    room.on(lk.RoomEvent.Disconnected, () => {
      this.options.onState?.('disconnected');
      this.stop();
    });
    try {
      await room.connect(this.options.token.url, this.options.token.token);
      if (this.stopped) {
        await room.disconnect();
        return false;
      }
      if (this.options.localStream) {
        for (const track of this.options.localStream.getTracks()) {
          await room.localParticipant.publishTrack(track, {
            source: track.kind === 'video' ? lk.Track.Source.Camera : lk.Track.Source.Microphone,
          });
        }
      }
      this.options.onState?.('connected');
      this.options.onPeers?.(room.remoteParticipants.size);
      this.options.onPeerList?.([...room.remoteParticipants.keys()]);
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  start() {
    void this.connect();
  }

  /**
   * Best effort: a LiveKit local track may offer its own `replaceTrack`. When it does not, the screen
   * cannot be swapped in without renegotiating, and the caller keeps the camera instead of going black.
   */
  async replaceVideo(track: MediaStreamTrack | null): Promise<boolean> {
    for (const publication of this.room?.localParticipant.trackPublications.values() ?? []) {
      if (publication.source !== 'camera' || !publication.track) continue;
      const local = publication.track as unknown as { replaceTrack?(next: MediaStreamTrack | null): Promise<void> };
      if (!local.replaceTrack) return false;
      await local.replaceTrack(track).catch(() => {});
      return true;
    }
    return false;
  }

  setMuted(kind: 'audio' | 'video', muted: boolean) {
    const source = kind === 'audio' ? 'microphone' : 'camera';
    for (const publication of this.room?.localParticipant.trackPublications.values() ?? []) {
      if (publication.source === source && publication.track) {
        publication.track.mediaStreamTrack.enabled = !muted;
      }
    }
  }

  control(peer: string, control: { audio?: boolean; video?: boolean }) {
    const room = this.room;
    if (!room) return;
    const payload = new TextEncoder().encode(JSON.stringify({ type: 'mute', ...control }));
    void room.localParticipant
      .publishData(payload, { reliable: true, destinationIdentities: [peer] })
      .catch(() => {});
  }

  stop() {
    this.stopped = true;
    this.streams.clear();
    const room = this.room;
    this.room = null;
    if (room) void room.disconnect().catch(() => {});
    this.options.onPeers?.(0);
    this.options.onPeerList?.([]);
  }

  private addTrack(peer: string, track: RemoteTrack) {
    let stream = this.streams.get(peer);
    if (!stream) {
      stream = new MediaStream();
      this.streams.set(peer, stream);
    }
    if (!stream.getTracks().some((item) => item.id === track.mediaStreamTrack.id)) {
      stream.addTrack(track.mediaStreamTrack);
    }
    this.options.onStream?.(peer, stream);
  }

  private removeTrack(peer: string, trackId: string) {
    const stream = this.streams.get(peer);
    if (!stream) return;
    const track = stream.getTracks().find((item) => item.id === trackId);
    if (track) {
      stream.removeTrack(track);
    }
    if (stream.getTracks().length === 0) {
      this.streams.delete(peer);
      this.options.onStreamRemoved?.(peer);
    } else {
      this.options.onStream?.(peer, stream);
    }
  }
}

/** Returns null instead of throwing when the gateway has no LiveKit; callers keep the mesh. */
export async function openSfu(
  config: RelayConfig,
  identity: string,
  teacher: boolean,
  localStream: MediaStream | undefined,
  callbacks: Omit<SfuLinkOptions, 'token' | 'localStream' | 'teacher'>,
): Promise<SfuLink | null> {
  try {
    const token = await fetchSfuToken(config, identity, teacher, teacher || Boolean(localStream?.getTracks().length));
    const link = new SfuLink({ token, localStream, teacher, ...callbacks });
    if (!(await link.connect())) return null;
    return link;
  } catch {
    return null;
  }
}

/** Re-exported for a caller that only needs the type. */
export type { RemoteTrack, RemoteTrackPublication };
