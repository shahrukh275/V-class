/**
 * A photo that leaves the classroom is a photo without its secrets.
 *
 * A phone photo of an exam paper carries GPS coordinates, the device model and the exact time in its
 * EXIF block. Uploading it to the class feed would hand a student's home location to everyone holding
 * the room link, so every image is decoded, drawn again at a sensible size and re-encoded: the pixels
 * survive, the metadata does not. The same pass usually turns an 8 MB phone photo into ~300 KB, which
 * is why an ordinary phone photo fits the 5 MB feed limit at all.
 */
export const PHOTO_MAX_SIDE = 1600;
/** Above this the browser may not be able to decode the file at all; refuse instead of trying. */
export const PHOTO_HARD_CAP = 25 * 1024 * 1024;

export interface CleanPhoto {
  file: File;
  /** false when the browser could not decode the image, or the file was not an image */
  cleaned: boolean;
}

/** Fits within `max` on the long side and never enlarges a small picture. */
export function scaledSide(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const longest = Math.max(w, h);
  if (longest <= max) return { width: w, height: h };
  const ratio = max / longest;
  return { width: Math.max(1, Math.round(w * ratio)), height: Math.max(1, Math.round(h * ratio)) };
}

export function isPhoto(file: File): boolean {
  return /^image\//.test(file.type);
}

/** JPEG for photos and screenshots (white background), WebP when that is what came in. */
function outputType(file: File): string {
  return file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
}

function outputName(file: File, type: string): string {
  const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return `${base}.${type === 'image/webp' ? 'webp' : 'jpg'}`;
}

interface Hooks {
  decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; release?: () => void }>;
  encode(
    source: CanvasImageSource,
    size: { width: number; height: number },
    type: string,
  ): Promise<Blob | null>;
}

const domHooks: Hooks = {
  async decode(file) {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    }
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('this browser cannot read that image'));
        element.src = url;
      });
      return {
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        release: () => URL.revokeObjectURL(url),
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  },
  async encode(source, size, type) {
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    if (type === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size.width, size.height);
    }
    context.drawImage(source, 0, 0, size.width, size.height);
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  },
};

/** Re-encodes an image so its metadata is gone. A file that cannot be read is returned untouched. */
export async function cleanPhoto(file: File, hooks: Hooks = domHooks): Promise<CleanPhoto> {
  if (!isPhoto(file)) return { file, cleaned: false };
  if (file.size > PHOTO_HARD_CAP) return { file, cleaned: false };
  let decoded: Awaited<ReturnType<Hooks['decode']>> | null = null;
  try {
    decoded = await hooks.decode(file);
    const type = outputType(file);
    const blob = await hooks.encode(decoded.source, scaledSide(decoded.width, decoded.height), type);
    if (!blob || blob.size === 0) return { file, cleaned: false };
    return { file: new File([blob], outputName(file, type), { type }), cleaned: true };
  } catch {
    return { file, cleaned: false };
  } finally {
    decoded?.release?.();
  }
}
