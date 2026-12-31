/**
 * Offline speech recognition through the optional local AI service.
 *
 * The browser records a short WAV (16 kHz mono), the Rust server forwards it over loopback, and the
 * Python sidecar runs an explicitly installed whisper.cpp model. No model is bundled, so a missing
 * model is a clear message, not a silent empty transcript. The returned text is ordinary teacher
 * speech and still goes through the same intent/validation path as the browser recogniser.
 */
import { AUDIO_RATE, downsample, floatToPcm16 } from './audio';

export const MAX_OFFLINE_AUDIO_BYTES = 3 * 1024 * 1024;

export type OfflineAsrResult =
  | { ok: true; text: string; language: string; latencyMs: number; confidence: number | null; lowConfidence: boolean }
  | { ok: false; error: string };

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
}

/** RIFF/WAVE PCM16 mono; the exact shape the sidecar writes for whisper.cpp. */
export function wavFromSamples(samples: Float32Array, sampleRate = AUDIO_RATE): Uint8Array {
  const pcm = floatToPcm16(samples);
  const buffer = new ArrayBuffer(44 + pcm.byteLength);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, pcm.byteLength, true);
  new Uint8Array(buffer, 44).set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  return new Uint8Array(buffer);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function transcribeOffline(
  base: string,
  audio: Blob,
  language: 'bn' | 'en' = 'bn',
  fetchImpl: typeof fetch = fetch,
): Promise<OfflineAsrResult> {
  if (audio.size === 0) return { ok: false, error: 'the recording is empty' };
  if (audio.size > MAX_OFFLINE_AUDIO_BYTES) return { ok: false, error: 'the recording is too large for offline ASR' };
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetchImpl(`${base}/asr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: bytesToBase64(bytes), mime: 'audio/wav', language }),
      cache: 'no-store',
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => null)) as
      | {
          ok?: boolean;
          text?: string;
          language?: string;
          latencyMs?: number;
          confidence?: number | null;
          lowConfidence?: boolean;
          error?: string;
        }
      | null;
    if (!response.ok || !data || data.ok !== true) {
      return { ok: false, error: data?.error || `offline ASR failed (${response.status})` };
    }
    const text = typeof data.text === 'string' ? data.text.trim() : '';
    if (!text) return { ok: false, error: 'offline ASR returned no text' };
    return {
      ok: true,
      text,
      language: typeof data.language === 'string' ? data.language : language,
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
      confidence: typeof data.confidence === 'number' ? data.confidence : null,
      lowConfidence: data.lowConfidence === true,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error && error.name === 'AbortError' ? 'offline ASR timed out' : 'offline ASR is not reachable' };
  } finally {
    clearTimeout(timer);
  }
}

/** Records microphone audio into one WAV blob; the caller decides when to stop. */
export class WavRecorder {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sink: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private rate = AUDIO_RATE;

  get active(): boolean {
    return this.context !== null;
  }

  async start(): Promise<void> {
    if (this.context) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const processor = context.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = (event) => {
      this.chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)));
    };
    const sink = context.createGain();
    sink.gain.value = 0;
    source.connect(processor);
    processor.connect(sink);
    sink.connect(context.destination);
    await context.resume();
    this.stream = stream;
    this.context = context;
    this.processor = processor;
    this.sink = sink;
    this.rate = context.sampleRate;
  }

  async stop(): Promise<Blob> {
    const context = this.context;
    if (!context) throw new Error('the recorder is not running');
    this.processor?.disconnect();
    this.sink?.disconnect();
    this.processor = null;
    this.sink = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.context = null;
    try {
      await context.close();
    } catch {
      // closing an already-closed context is harmless
    }
    const total = this.chunks.reduce((n, chunk) => n + chunk.length, 0);
    const merged = new Float32Array(total);
    let offset = 0;
    for (const chunk of this.chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    this.chunks = [];
    const samples = downsample(merged, this.rate, AUDIO_RATE);
    const wav = wavFromSamples(samples, AUDIO_RATE);
    return new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' });
  }
}
