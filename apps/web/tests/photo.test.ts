import { describe, expect, it } from 'vitest';
import { cleanPhoto, PHOTO_HARD_CAP, scaledSide } from '../src/engine/photo';
import { fileAllowed } from '../src/roomfeed';

function file(name: string, type: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe('a photo is redrawn before it is sent', () => {
  it('fits the long side without enlarging a small picture', () => {
    expect(scaledSide(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSide(1200, 2400)).toEqual({ width: 800, height: 1600 });
    expect(scaledSide(800, 600)).toEqual({ width: 800, height: 600 });
    expect(scaledSide(0, 0)).toEqual({ width: 1, height: 1 });
  });

  it('re-encodes an image and drops the original name and bytes', async () => {
    const original = file('IMG_2041.jpg', 'image/jpeg', 4096);
    const sent: { type?: string; size?: { width: number; height: number } } = {};
    const result = await cleanPhoto(original, {
      async decode() {
        return { source: {} as CanvasImageSource, width: 4032, height: 3024 };
      },
      async encode(_source, size, type) {
        sent.type = type;
        sent.size = size;
        return new Blob([new Uint8Array(300)], { type });
      },
    });
    expect(result.cleaned).toBe(true);
    expect(result.file.name).toBe('IMG_2041.jpg');
    expect(result.file.type).toBe('image/jpeg');
    expect(result.file.size).toBe(300);
    expect(result.file).not.toBe(original);
    expect(sent.size).toEqual({ width: 1600, height: 1200 });
  });

  it('keeps WebP as WebP', async () => {
    const result = await cleanPhoto(file('shot.webp', 'image/webp', 2048), {
      async decode() {
        return { source: {} as CanvasImageSource, width: 800, height: 600 };
      },
      async encode(_source, _size, type) {
        return new Blob([new Uint8Array(120)], { type });
      },
    });
    expect(result.file.type).toBe('image/webp');
    expect(result.file.name).toBe('shot.webp');
  });

  it('sends the original file when the browser cannot read the image, rather than losing it', async () => {
    const original = file('paper.heic', 'image/heic', 2048);
    const result = await cleanPhoto(original, {
      async decode() {
        throw new Error('cannot decode');
      },
      async encode() {
        return null;
      },
    });
    expect(result.cleaned).toBe(false);
    expect(result.file).toBe(original);
  });

  it('leaves a PDF exactly as it is', async () => {
    const original = file('sheet.pdf', 'application/pdf', 2048);
    const result = await cleanPhoto(original);
    expect(result.cleaned).toBe(false);
    expect(result.file).toBe(original);
  });

  it('refuses to decode a file too large for the browser to hold', async () => {
    const huge = file('huge.jpg', 'image/jpeg', PHOTO_HARD_CAP + 1);
    const result = await cleanPhoto(huge, {
      async decode() {
        throw new Error('should not be called');
      },
      async encode() {
        return null;
      },
    });
    expect(result.file).toBe(huge);
    expect(result.cleaned).toBe(false);
  });
});

describe('the feed accepts a normal phone photo but not an unbounded one', () => {
  it('lets a 7 MB phone photo through, because it will be redrawn', () => {
    expect(fileAllowed(file('IMG_2041.jpg', 'image/jpeg', 7 * 1024 * 1024))).toBeNull();
  });

  it('refuses a picture the browser could not decode at all', () => {
    expect(fileAllowed(file('huge.jpg', 'image/jpeg', PHOTO_HARD_CAP + 1))).toContain('২৫ MB');
  });

  it('keeps the 5 MB limit for a PDF, which is sent as it is', () => {
    expect(fileAllowed(file('sheet.pdf', 'application/pdf', 6 * 1024 * 1024))).toContain('৫ MB');
    expect(fileAllowed(file('sheet.pdf', 'application/pdf', 1024))).toBeNull();
  });

  it('still refuses a kind the classroom does not carry', () => {
    expect(fileAllowed(file('virus.exe', 'application/x-msdownload', 10))).toContain('PDF');
    expect(fileAllowed(file('picture.gif', 'image/gif', 10))).toContain('PDF');
  });
});
