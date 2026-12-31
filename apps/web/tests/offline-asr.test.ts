import { describe, expect, it } from 'vitest';
import { transcribeOffline, wavFromSamples } from '../src/engine/offline-asr';

describe('offline ASR WAV and client', () => {
  it('writes a valid PCM16 mono WAV header', () => {
    const wav = wavFromSamples(new Float32Array([0, 1, -1]), 16000);
    const view = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.subarray(8, 12))).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(40, true)).toBe(6);
  });

  it('posts the WAV and returns the transcript', async () => {
    const calls: { url: string; body: string }[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body) });
      return new Response(JSON.stringify({ ok: true, text: ' আমি লিখছি ', language: 'bn', latencyMs: 11 }), { status: 200 });
    }) as typeof fetch;
    const result = await transcribeOffline('/api/ai', new Blob([new Uint8Array([1, 2])]), 'bn', fake);
    expect(result).toEqual({
      ok: true,
      text: 'আমি লিখছি',
      language: 'bn',
      latencyMs: 11,
      confidence: null,
      lowConfidence: false,
    });
    expect(calls[0].url).toBe('/api/ai/asr');
    expect(calls[0].body).toContain('audioBase64');
  });

  it('carries the recogniser confidence marker', async () => {
    const fake = (async () =>
      new Response(JSON.stringify({ ok: true, text: 'দিকস জোভ', language: 'bn', latencyMs: 9, confidence: 0.31, lowConfidence: true }), {
        status: 200,
      })) as typeof fetch;
    const result = await transcribeOffline('/api/ai', new Blob(['x']), 'bn', fake);
    expect(result).toMatchObject({ ok: true, confidence: 0.31, lowConfidence: true });
  });

  it('surfaces the sidecar error instead of inventing a transcript', async () => {
    const fake = (async () => new Response(JSON.stringify({ ok: false, error: 'model missing' }), { status: 200 })) as typeof fetch;
    expect(await transcribeOffline('/api/ai', new Blob(['x']), 'bn', fake)).toEqual({ ok: false, error: 'model missing' });
  });

  it('refuses an empty recording before any request', async () => {
    let called = false;
    const fake = (async () => {
      called = true;
      return new Response('{}');
    }) as typeof fetch;
    expect((await transcribeOffline('/api/ai', new Blob([]), 'bn', fake)).ok).toBe(false);
    expect(called).toBe(false);
  });
});
