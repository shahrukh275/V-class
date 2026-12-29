/**
 * The teacher's own photograph, as the avatar.
 *
 * Every generated or downloaded face is licence-trapped (see the licensing matrix), so the only honest
 * way to show a "real teacher" is the teacher's own picture, taken by them or of them, kept on this
 * machine. Nothing is uploaded anywhere: the file is downscaled in the browser to a small JPEG data URL
 * and travels with the class snapshot, so a student device shows the same person (ADR-064).
 */

/** A phone photo is 3–8 MB; anything above this is not a portrait a teacher meant to send. */
export const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
/** The snapshot carries this string on every publish, so it has to stay small. */
export const MAX_PHOTO_CHARS = 200_000;
export const PHOTO_EDGE = 480;

export type PhotoProblem = 'type' | 'size' | 'decode';
export type PhotoResult = { ok: true; dataUrl: string } | { ok: false; reason: PhotoProblem };

const ALLOWED = /^image\/(png|jpeg|webp)$/;

/** A data URL we are willing to render: an image, and not a payload dressed as one. */
export function isPhotoDataUrl(value: string): boolean {
  return value.startsWith('data:image/') && value.length <= MAX_PHOTO_CHARS;
}

/**
 * Downscale to a portrait-sized JPEG. The face fills the frame at this size: the figure is drawn about
 * 110 board units wide on the student screen, so more pixels would be paid for in every snapshot.
 */
export async function downscalePhoto(blob: Blob, edge = PHOTO_EDGE): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  try {
    const ratio = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    bitmap.close?.();
  }
}

export async function photoFromFile(
  file: File,
  downscale: (blob: Blob) => Promise<string> = downscalePhoto,
): Promise<PhotoResult> {
  if (!ALLOWED.test(file.type)) return { ok: false, reason: 'type' };
  if (file.size > MAX_SOURCE_BYTES) return { ok: false, reason: 'size' };
  try {
    const dataUrl = await downscale(file);
    if (!isPhotoDataUrl(dataUrl)) return { ok: false, reason: 'size' };
    return { ok: true, dataUrl };
  } catch {
    return { ok: false, reason: 'decode' };
  }
}

/** Bilingual explanations for the teacher panel, so every failure says what to do next. */
export const PHOTO_PROBLEMS: Record<PhotoProblem, { bn: string; en: string }> = {
  type: { bn: 'PNG, JPEG বা WebP ছবি দিন', en: 'choose a PNG, JPEG or WebP image' },
  size: { bn: 'ছবিটি অনেক বড় — ছোট ছবি দিন', en: 'the image is too large — pick a smaller one' },
  decode: { bn: 'ছবিটি পড়া যায়নি', en: 'the image could not be read' },
};
