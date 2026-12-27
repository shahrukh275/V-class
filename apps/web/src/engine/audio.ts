/**
 * Real-teacher audio for the LAN classroom.
 *
 * The board never carries the microphone; this module only turns captured audio into a small,
 * self-describing frame the relay can fan out to students. 16 kHz mono PCM16 is enough for speech
 * and keeps a frame at a few kilobytes, so the same SSE stream that carries the board can carry the
 * teacher's voice without a media server. It is not a codec and it does not echo: a frame is played
 * once and dropped.
 */
export const AUDIO_RATE = 16000;

/** Linear-interpolation downsample to the relay rate; the browser usually records at 44.1/48 kHz. */
export function downsample(input: Float32Array, inputRate: number, targetRate = AUDIO_RATE): Float32Array {
  if (inputRate <= targetRate || input.length === 0) return input.slice();
  const ratio = inputRate / targetRate;
  const length = Math.floor(input.length / ratio);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const pos = i * ratio;
    const lo = Math.floor(pos);
    const hi = Math.min(lo + 1, input.length - 1);
    const frac = pos - lo;
    out[i] = input[lo] * (1 - frac) + input[hi] * frac;
  }
  return out;
}

/** Float samples (-1..1) to signed 16-bit PCM, clipped so a loud microphone cannot wrap. */
export function floatToPcm16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

export function pcm16ToFloat(pcm: Int16Array): Float32Array {
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i += 1) out[i] = pcm[i] / 0x8000;
  return out;
}

/** Root-mean-square level of a frame; drives the mouth and is cheap enough per frame. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value)) return null;
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** A 16 kHz float frame → base64 PCM16, ready for a relay `audio` event. */
export function encodeFrame(samples: Float32Array): string {
  const pcm = floatToPcm16(samples);
  return bytesToBase64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
}

/** The inverse; malformed or odd-length input is refused rather than played as noise. */
export function decodeFrame(frame: string): Float32Array | null {
  const bytes = base64ToBytes(frame.trim());
  if (!bytes || bytes.length < 2 || bytes.length % 2 !== 0) return null;
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length >> 1);
  return pcm16ToFloat(pcm);
}
