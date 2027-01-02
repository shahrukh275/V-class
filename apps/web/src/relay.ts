import type { ClassroomSnapshot } from './engine/types';
import { teacherToken } from './session-store';

/**
 * LAN classroom relay.
 *
 * The teacher publishes the authoritative snapshot to a relay running on the classroom network
 * (apps/desktop); students subscribe and render it. Same-origin `BroadcastChannel` stays the
 * fallback for one machine, so a relay failure never stops the local lesson.
 */
const STORE_KEY = 'vclass.relay';

export interface RelayConfig {
  /** base URL of the relay, e.g. http://192.168.0.12:7777 */
  base: string;
  /** classroom the teacher publishes to and students read from */
  room: string;
  /** publishing credential; only the teacher window ever holds it */
  token?: string;
}

export type RelayPhase = 'off' | 'publishing' | 'error';

export interface RelayStatus {
  phase: RelayPhase;
  seq: number;
  viewers: number;
  message: string;
}

let status: RelayStatus = { phase: 'off', seq: 0, viewers: 0, message: '' };
const listeners = new Set<() => void>();

export function relayStatus(): RelayStatus {
  return status;
}

export function onRelayStatus(handler: () => void): () => void {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

function setStatus(next: Partial<RelayStatus>) {
  status = { ...status, ...next };
  for (const listener of listeners) listener();
}

/** Accepts "192.168.0.5:7777", "http://host:7777/" and rejects anything that is not http(s). */
export function parseRelayBase(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

export function readRelayConfig(): RelayConfig | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('relay');
  const fromStore = readStored();
  const base = parseRelayBase(fromUrl ?? fromStore?.base ?? '');
  if (!base) return null;
  const room = sanitiseRoom(params.get('room') ?? fromStore?.room ?? 'classroom');
  // the teacher's token lives in the URL fragment (`#token=…`, ADR-073) so a proxy log never sees it;
  // reading only `?token=` left the Android teacher page unable to publish at all
  const token = teacherToken() ?? params.get('token') ?? fromStore?.token ?? undefined;
  return { base, room, token };
}

export function readStored(): RelayConfig | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RelayConfig;
    return parsed && typeof parsed.base === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

const configListeners = new Set<() => void>();

/** Called after the relay settings change, so the teacher window can (re)start publishing at once. */
export function onRelayConfigChange(handler: () => void): () => void {
  configListeners.add(handler);
  return () => configListeners.delete(handler);
}

export function saveRelayConfig(config: RelayConfig | null) {
  try {
    if (!config) localStorage.removeItem(STORE_KEY);
    else localStorage.setItem(STORE_KEY, JSON.stringify(config));
  } catch {
    /* storage can be unavailable in private windows; the relay simply stays unset */
  }
  for (const listener of configListeners) listener();
}

export function sanitiseRoom(raw: string): string {
  const clean = raw.trim().replace(/[^A-Za-z0-9_-]/g, '');
  return clean.slice(0, 64) || 'classroom';
}

export function stateEndpoint(config: RelayConfig): string {
  return `${config.base}/api/classroom/${sanitiseRoom(config.room)}/state`;
}

export type AudioCodec = 'pcm' | 'adpcm';

export function streamEndpoint(config: RelayConfig, codec: AudioCodec = 'pcm'): string {
  const suffix = codec === 'adpcm' ? '?codec=adpcm' : '';
  return `${config.base}/api/classroom/${sanitiseRoom(config.room)}/stream${suffix}`;
}

export function metaEndpoint(config: RelayConfig): string {
  return `${config.base}/api/classroom/${sanitiseRoom(config.room)}/meta`;
}

export function audioEndpoint(config: RelayConfig): string {
  return `${config.base}/api/classroom/${sanitiseRoom(config.room)}/audio`;
}

export function rtcEndpoint(config: RelayConfig): string {
  return `${config.base}/api/classroom/${sanitiseRoom(config.room)}/rtc`;
}

/** One WebRTC signalling message. The teacher answers offers and polls; students post offers. */
export interface RtcSignal {
  seq?: number;
  from?: 'teacher' | 'viewer';
  peer: string;
  kind: 'offer' | 'answer' | 'ice' | 'bye' | 'control';
  sdp?: { type: string; sdp: string };
  candidate?: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
  control?: { audio?: boolean | null; video?: boolean | null };
}

/** Sends one signalling message. A student passes no token; the relay checks the share ticket. */
export async function postRtc(config: RelayConfig, signal: RtcSignal, asViewer = false): Promise<boolean> {
  try {
    const res = await fetch(rtcEndpoint(config), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        // a student page can share the teacher's localStorage; never let it present the token
        ...(config.token && !asViewer ? { 'x-vclass-token': config.token } : {}),
      },
      body: JSON.stringify(signal),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** The teacher's inbox: offers and ICE from students, since the last sequence number. */
export async function pollRtc(
  config: RelayConfig,
  since: number,
): Promise<{ seq: number; messages: RtcSignal[] }> {
  if (!config.token) return { seq: since, messages: [] };
  try {
    const res = await fetch(`${rtcEndpoint(config)}?since=${Math.max(0, Math.floor(since))}`, {
      headers: { 'x-vclass-token': config.token },
    });
    if (!res.ok) return { seq: since, messages: [] };
    const body = (await res.json()) as { seq?: number; messages?: RtcSignal[] };
    return { seq: typeof body.seq === 'number' ? body.seq : since, messages: Array.isArray(body.messages) ? body.messages : [] };
  } catch {
    return { seq: since, messages: [] };
  }
}

type RtcHandler = (signal: RtcSignal) => void;
const rtcListeners = new Set<RtcHandler>();

/** Students receive the teacher's answers and ICE over the board stream. */
export function onRelayRtc(handler: RtcHandler): () => void {
  rtcListeners.add(handler);
  return () => rtcListeners.delete(handler);
}

type AudioHandler = (frame: string, seq: number, codec: AudioCodec, level?: number) => void;
const audioListeners = new Set<AudioHandler>();

/** Students subscribe here to hear the real teacher; the board stream carries the frames. */
export function onRelayAudio(handler: AudioHandler): () => void {
  audioListeners.add(handler);
  return () => audioListeners.delete(handler);
}

/**
 * Sends one microphone frame to the classroom. A frame that cannot leave (busy, offline) is dropped:
 * live speech is worth less than the next frame, and queueing it would delay the teacher's voice.
 */
let audioBusy = false;
export function publishAudio(config: RelayConfig, frame: string, rate?: number): void {
  if (!config.token || !frame || audioBusy) return;
  audioBusy = true;
  fetch(audioEndpoint(config), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-vclass-token': config.token,
      'x-vclass-publisher': publisherId(),
      // only set when the server advertised the rate, so an older server never reads 48 kHz samples as 16 kHz
      ...(rate && rate !== 16000 ? { 'x-vclass-rate': String(rate) } : {}),
    },
    body: JSON.stringify({ frame }),
    keepalive: true,
  })
    .catch(() => {
      /* the board keeps working even when a voice frame is lost */
    })
    .finally(() => {
      audioBusy = false;
    });
}

export interface Publisher {
  send(snapshot: ClassroomSnapshot): void;
  stop(): void;
}

/**
 * Publishes the newest snapshot at most every `interval` ms. Only the latest state matters, so a
 * slow network drops intermediate frames instead of queueing them.
 */
/** Identifies this window to the relay, so a second teacher window is refused instead of clobbering. */
function publisherId(): string {
  const key = 'vclass.publisher';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const fresh = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`).slice(0, 64);
    sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

export function createPublisher(config: RelayConfig, interval = 300): Publisher {
  if (!config.token) {
    setStatus({ phase: 'error', message: 'relay token missing' });
    return { send() {}, stop() {} };
  }
  const me = publisherId();
  let latest: string | null = null;
  let sent: string | null = null;
  let revision = 0;
  let busy = false;
  let closed = false;
  let replaced = false;

  const flush = async () => {
    if (closed || replaced || busy || latest === null || latest === sent) return;
    const body = latest;
    busy = true;
    try {
      const res = await fetch(stateEndpoint(config), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-vclass-token': config.token!,
          'x-vclass-publisher': me,
          'x-vclass-writer': me,
          'x-vclass-revision': String(++revision),
        },
        body,
      });
      if (res.status === 409) {
        const detail = (await res.json().catch(() => ({}))) as { error?: string; seq?: number; viewers?: number };
        if (detail.error === 'stale snapshot') {
          // A newer request from this same window already won the race; dropping the older body is correct.
          sent = body;
          setStatus({ phase: 'publishing', seq: detail.seq ?? status.seq, viewers: detail.viewers ?? status.viewers, message: '' });
          return;
        }
        // Another window owns this classroom. Stop publishing rather than overwrite the live board.
        replaced = true;
        window.clearInterval(timer);
        setStatus({
          phase: 'error',
          message: 'another teacher window is live in this classroom — close it, or share a different room',
        });
        return;
      }
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        setStatus({ phase: 'error', message: `relay refused the class (${res.status}) ${detail.slice(0, 80)}` });
        return;
      }
      const out = (await res.json()) as { seq?: number; viewers?: number };
      sent = body;
      setStatus({ phase: 'publishing', seq: out.seq ?? status.seq + 1, viewers: out.viewers ?? 0, message: '' });
    } catch {
      setStatus({ phase: 'error', message: 'relay unreachable — the local lesson continues' });
    } finally {
      busy = false;
    }
  };

  const timer = window.setInterval(() => void flush(), interval);
  return {
    send(snapshot) {
      try {
        latest = JSON.stringify(snapshot);
      } catch {
        return;
      }
      void flush();
    },
    stop() {
      closed = true;
      window.clearInterval(timer);
      setStatus({ phase: 'off', message: '' });
    },
  };
}

/** Subscribes a student window to the relay; returns a disconnect function. */
export function subscribeRelay(
  config: RelayConfig,
  onSnapshot: (snapshot: ClassroomSnapshot, seq: number) => void,
  onPhase: (phase: 'live' | 'reconnecting') => void = () => {},
  /** the server ended this stream on purpose: revoked link, expired ticket, teacher left */
  onClosed: (reason: string) => void = () => {},
  /** `adpcm` asks the Rust relay for the compact C++-encoded audio; old clients stay on PCM */
  audioCodec: AudioCodec = 'pcm',
): () => void {
  if (typeof EventSource === 'undefined') {
    onPhase('reconnecting');
    return () => {};
  }
  let source: EventSource | null = null;
  let closed = false;

  const connect = () => {
    if (closed) return;
    source = new EventSource(streamEndpoint(config, audioCodec));
    source.addEventListener('state', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as { seq: number; state: ClassroomSnapshot };
        onPhase('live');
        onSnapshot(payload.state, payload.seq);
      } catch {
        /* a half-received frame is not worth acting on; the next publish carries the whole state */
      }
    });
    source.addEventListener('closed', (event) => {
      let reason = 'this class was closed by the teacher';
      try {
        reason = (JSON.parse((event as MessageEvent<string>).data) as { error?: string })?.error ?? reason;
      } catch {
        /* the frame was a plain message; keep the default reason */
      }
      closed = true;
      source?.close();
      source = null;
      onClosed(reason);
    });
    source.addEventListener('rtc', (event) => {
      try {
        const signal = JSON.parse((event as MessageEvent<string>).data) as RtcSignal;
        if (signal && typeof signal.peer === 'string') for (const handler of rtcListeners) handler(signal);
      } catch {
        /* a torn signalling frame is skipped; the next offer retries */
      }
    });
    source.addEventListener('audio', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as {
          seq?: number;
          frame?: string;
          codec?: string;
          level?: number;
        };
        if (payload.frame) {
          const codec: AudioCodec = payload.codec === 'adpcm' ? 'adpcm' : 'pcm';
          const level = typeof payload.level === 'number' && Number.isFinite(payload.level) ? payload.level : undefined;
          for (const handler of audioListeners) handler(payload.frame, payload.seq ?? 0, codec, level);
        }
      } catch {
        /* a torn voice frame is skipped; the next one is independent */
      }
    });
    source.onerror = () => {
      onPhase('reconnecting');
      source?.close();
      source = null;
      if (!closed) window.setTimeout(connect, 1500);
    };
  };

  connect();
  return () => {
    closed = true;
    source?.close();
  };
}

/**
 * The audio rates the classroom server says it can take natively (`/api/health` → `audioRates`). A server that does not
 * answer, or answers without the field, gets 16 kHz only — the page then resamples, as it always did.
 */
let audioRatesProbe: Promise<number[]> | null = null;
export function supportedAudioRates(): Promise<number[]> {
  if (audioRatesProbe) return audioRatesProbe;
  audioRatesProbe = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const response = await fetch('/api/health', { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (!response.ok) return [];
      const body = (await response.json()) as { ok?: boolean; audioRates?: unknown };
      if (body?.ok !== true || !Array.isArray(body.audioRates)) return [];
      return body.audioRates.filter((rate): rate is number => typeof rate === 'number' && Number.isFinite(rate));
    } catch {
      return [];
    }
  })();
  return audioRatesProbe;
}

/** Clears the cached probe; a test or a room switch may need a fresh answer. */
export function forgetAudioRates(): void {
  audioRatesProbe = null;
}
