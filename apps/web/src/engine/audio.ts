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

/**
 * The rate a browser may send *without* resampling here. The relay's C++ kernel handles an integer multiple of 16 kHz
 * by decimation and 44.1 kHz by a windowed-sinc resampler, so a 48 kHz or 44.1 kHz device sends its own samples and the
 * teacher's microphone block does no sample loop at all. Anything else is downsampled in the page, as before.
 */
export function nativeRate(sampleRate: number): number | null {
  if (!Number.isFinite(sampleRate) || sampleRate <= AUDIO_RATE) return null;
  if (sampleRate === 44_100) return sampleRate;
  if (sampleRate % AUDIO_RATE !== 0) return null;
  const factor = sampleRate / AUDIO_RATE;
  return factor >= 2 && factor <= 8 ? sampleRate : null;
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

// IMA ADPCM tables, mirrored from the C++ kernel in `crates/vclass-server/cpp/audio_codec.cpp`.
const ADPCM_INDEX = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
const ADPCM_STEP = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
  50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230,
  253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327,
  3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442,
  11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767,
];

/**
 * Decode one C++ IMA ADPCM frame: 6-byte header (predictor, index, sample count) followed by
 * packed nibbles. Every field is checked; a malformed frame returns null instead of noise.
 */
export function decodeAdpcm(bytes: Uint8Array): Float32Array | null {
  if (bytes.length < 6) return null;
  const predictor0 = (bytes[0] | (bytes[1] << 8)) << 16 >> 16;
  const index0 = bytes[2];
  const samples = bytes[4] | (bytes[5] << 8);
  if (index0 > 88 || samples === 0) return null;
  const needed = 6 + Math.ceil((samples - 1) / 2);
  if (bytes.length < needed) return null;

  const out = new Float32Array(samples);
  let predictor = predictor0;
  let index = index0;
  out[0] = predictor / 0x8000;
  let produced = 1;
  for (let at = 6; at < needed && produced < samples; at += 1) {
    const packed = bytes[at];
    for (let half = 0; half < 2 && produced < samples; half += 1) {
      const code = (packed >> (half * 4)) & 0x0f;
      const step = ADPCM_STEP[index];
      let delta = step >> 3;
      if (code & 4) delta += step;
      if (code & 2) delta += step >> 1;
      if (code & 1) delta += step >> 2;
      predictor += code & 8 ? -delta : delta;
      predictor = Math.max(-32768, Math.min(32767, predictor));
      index = Math.max(0, Math.min(88, index + ADPCM_INDEX[code]));
      out[produced] = predictor / 0x8000;
      produced += 1;
    }
  }
  return produced === samples ? out : null;
}

/** Base64 ADPCM frame from the Rust relay → float samples for the browser audio clock. */
export function decodeAdpcmFrame(frame: string): Float32Array | null {
  const bytes = base64ToBytes(frame.trim());
  return bytes ? decodeAdpcm(bytes) : null;
}
