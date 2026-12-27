import { describe, expect, it } from 'vitest';
import { AUDIO_RATE, decodeAdpcm, decodeAdpcmFrame, decodeFrame, downsample, encodeFrame, floatToPcm16, pcm16ToFloat, rms } from '../src/engine/audio';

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
