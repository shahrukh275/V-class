import { describe, expect, it } from 'vitest';
import {
  MAX_PHOTO_CHARS,
  MAX_SOURCE_BYTES,
  isPhotoDataUrl,
  photoFromFile,
  PHOTO_PROBLEMS,
} from '../src/engine/avatar-photo';

const SMALL = 'data:image/jpeg;base64,AAAA';

function file(type: string, size: number): File {
  const f = new File(['x'], 'teacher.jpg', { type });
  Object.defineProperty(f, 'size', { value: size });
  if (size === 0) return f;
  return f;
}

describe('the teacher photograph (ADR-064)', () => {
  it('accepts a data URL for an image and refuses anything else', () => {
    expect(isPhotoDataUrl(SMALL)).toBe(true);
    expect(isPhotoDataUrl('data:text/html;base64,AAAA')).toBe(false);
    expect(isPhotoDataUrl('https://example.com/face.jpg')).toBe(false);
    expect(isPhotoDataUrl(`data:image/jpeg;base64,${'A'.repeat(MAX_PHOTO_CHARS)}`)).toBe(false);
  });

  it('refuses a file that is not a PNG, JPEG or WebP', async () => {
    const result = await photoFromFile(file('image/gif', 1000), async () => SMALL);
    expect(result).toEqual({ ok: false, reason: 'type' });
  });

  it('refuses a photo far larger than a portrait', async () => {
    const result = await photoFromFile(file('image/jpeg', MAX_SOURCE_BYTES + 1), async () => SMALL);
    expect(result).toEqual({ ok: false, reason: 'size' });
  });

  it('reports a decode failure instead of throwing', async () => {
    const result = await photoFromFile(file('image/jpeg', 1000), async () => {
      throw new Error('broken');
    });
    expect(result).toEqual({ ok: false, reason: 'decode' });
  });

  it('refuses a downscaled data URL that is still too long for a snapshot', async () => {
    const result = await photoFromFile(file('image/jpeg', 1000), async () => `data:image/jpeg;base64,${'A'.repeat(MAX_PHOTO_CHARS)}`);
    expect(result).toEqual({ ok: false, reason: 'size' });
  });

  it('returns the downscaled image when everything is in order', async () => {
    const result = await photoFromFile(file('image/png', 1000), async () => SMALL);
    expect(result).toEqual({ ok: true, dataUrl: SMALL });
  });

  it('explains every problem in both languages', () => {
    for (const key of ['type', 'size', 'decode'] as const) {
      expect(PHOTO_PROBLEMS[key].bn.length).toBeGreaterThan(0);
      expect(PHOTO_PROBLEMS[key].en.length).toBeGreaterThan(0);
    }
  });
});
