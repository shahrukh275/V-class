import { describe, expect, it } from 'vitest';
import { AUDIO_RATE, decodeAdpcm, decodeAdpcmFrame, decodeFrame, downsample, encodeFrame, floatToPcm16, nativeRate, pcm16ToFloat, rms } from '../src/engine/audio';
import { forgetAudioRates, publishAudio, supportedAudioRates } from '../src/relay';

describe('classroom audio frames', () => {
  it('downsamples 48 kHz to the relay rate', () => {
    const input = new Float32Array(480).fill(0.5);
    const out = downsample(input, 48000);
    expect(out.length).toBe(160);
    expect(Math.abs(out[10] - 0.5)).toBeLessThan(1e-6);
  });

  it('leaves a frame at or below the target rate alone', () => {
    const input = new Float32Array([0.1, -0.2, 0.3]);
    expect(downsample(input, AUDIO_RATE)).toEqual(input);
  });

  it('clips loud samples instead of wrapping', () => {
    const pcm = floatToPcm16(new Float32Array([2, -2, 0.5]));
    expect(pcm[0]).toBe(32767);
    expect(pcm[1]).toBe(-32768);
  });

  it('round-trips samples through PCM16', () => {
    const input = new Float32Array([0, 0.25, -0.5, 0.999]);
    const back = pcm16ToFloat(floatToPcm16(input));
    input.forEach((v, i) => expect(Math.abs(v - back[i])).toBeLessThan(1e-4));
  });

  it('round-trips a frame through base64', () => {
    const input = new Float32Array(160);
    for (let i = 0; i < input.length; i += 1) input[i] = Math.sin(i / 10) * 0.8;
    const back = decodeFrame(encodeFrame(input));
    expect(back).not.toBeNull();
    expect(back!.length).toBe(input.length);
    input.forEach((v, i) => expect(Math.abs(v - back![i])).toBeLessThan(1e-4));
  });

  it('refuses malformed or odd-length frames', () => {
    expect(decodeFrame('not base64!')).toBeNull();
    expect(decodeFrame('AA==')).toBeNull(); // one byte is not a PCM16 sample
    expect(decodeFrame('')).toBeNull();
  });

  it('decodes the C++ ADPCM frame header and refuses malformed frames', () => {
    const frame = new Uint8Array([0xe8, 0x03, 0, 0, 2, 0, 0]);
    const samples = decodeAdpcm(frame);
    expect(samples).not.toBeNull();
    expect(samples!.length).toBe(2);
    expect(samples![0]).toBeCloseTo(1000 / 0x8000, 6);
    expect(samples![1]).toBeCloseTo(1000 / 0x8000, 6);
    expect(decodeAdpcmFrame('6AMAAAIAAA==')).toEqual(samples);
    expect(decodeAdpcm(new Uint8Array())).toBeNull();
    expect(decodeAdpcm(new Uint8Array([0, 0, 0, 0, 2, 0]))).toBeNull(); // sample count 2, no nibble
    expect(decodeAdpcm(new Uint8Array([0, 0, 99, 0, 1, 0, 0]))).toBeNull(); // bad step index
  });

  it('measures RMS: silence is zero and a constant keeps its level', () => {
    expect(rms(new Float32Array(0))).toBe(0);
    expect(rms(new Float32Array(64))).toBe(0);
    expect(rms(new Float32Array(64).fill(0.5))).toBeCloseTo(0.5, 6);
  });
});

describe('a browser may send its own rate when the server can convert it', () => {
  it('accepts an integer multiple of 16 kHz and refuses a fractional one', () => {
    expect(nativeRate(48000)).toBe(48000);
    expect(nativeRate(32000)).toBe(32000);
    expect(nativeRate(64000)).toBe(64000);
    // 44.1 kHz has no integer factor, but the relay's C++ kernel resamples it (ADR-156), so it goes natively too
    expect(nativeRate(44100)).toBe(44100);
    expect(nativeRate(16000)).toBeNull();
    expect(nativeRate(22050)).toBeNull();
    expect(nativeRate(Number.NaN)).toBeNull();
    expect(nativeRate(192000)).toBeNull();
  });

  it('never sends a rate header when the server did not advertise it', async () => {
    forgetAudioRates();
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), headers: (init.headers ?? {}) as Record<string, string> });
      return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
    }) as typeof fetch;
    publishAudio({ room: 's_a_1', url: 'http://127.0.0.1:7777', token: 't' } as never, 'AAAA');
    expect(calls).toHaveLength(1);
    expect(calls[0].headers['x-vclass-rate']).toBeUndefined();
    globalThis.fetch = original;
  });

  it('sends the advertised rate as a header', async () => {
    const calls: { headers: Record<string, string> }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      calls.push({ headers: (init.headers ?? {}) as Record<string, string> });
      return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
    }) as typeof fetch;
    publishAudio({ room: 's_a_1', url: 'http://127.0.0.1:7777', token: 't' } as never, 'AAAA', 48000);
    expect(calls[0].headers['x-vclass-rate']).toBe('48000');
    globalThis.fetch = original;
  });

  it('reads the rates from /api/health and caches the answer', async () => {
    forgetAudioRates();
    const original = globalThis.fetch;
    let hits = 0;
    globalThis.fetch = (async () => {
      hits += 1;
      return {
        ok: true,
        json: async () => ({ ok: true, audioRates: [16000, 48000, 'x'] }),
      } as unknown as Response;
    }) as typeof fetch;
    expect(await supportedAudioRates()).toEqual([16000, 48000]);
    expect(await supportedAudioRates()).toEqual([16000, 48000]);
    expect(hits).toBe(1);
    globalThis.fetch = original;
    forgetAudioRates();
  });

  it('falls back to nothing when the server does not answer', async () => {
    forgetAudioRates();
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('offline');
    }) as typeof fetch;
    expect(await supportedAudioRates()).toEqual([]);
    globalThis.fetch = original;
    forgetAudioRates();
  });
});
