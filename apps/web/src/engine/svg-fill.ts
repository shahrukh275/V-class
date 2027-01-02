/**
 * A local SVG can fill a shape as well as a photograph can, once anything active has been taken out of it. The
 * fill is drawn inside an `<image>`, where a browser runs no script, but a picture is still data that came from
 * somewhere: this refuses an SVG that carries a script, an event handler, a foreign object or a reference to
 * another host, and re-encodes what survives so the object holds a clean data URL.
 *
 * Everything happens on the device. Nothing is uploaded, and the file the teacher picked is never kept.
 */

const MAX_SVG = 400_000;
const MAX_RASTER = 3_000_000;

/** Things that make an SVG more than a drawing. */
const ACTIVE = [
  /<script[\s>]/i,
  /<foreignObject[\s>]/i,
  /<iframe[\s>]/i,
  /<use[^>]+href\s*=\s*["']?(?:https?:|\/\/)/i,
  /javascript:/i,
  /\son[a-z]+\s*=/i,
  /(?:xlink:)?href\s*=\s*["']?(?:https?:|\/\/)/i,
];

const decodeBase64 = (base64: string): string | null => {
  if (typeof atob !== 'function') return null;
  try {
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
};

const svgText = (src: string): string | null => {
  const base64 = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/i.exec(src);
  if (base64) return decodeBase64(base64[1]);
  const plain = /^data:image\/svg\+xml(?:;charset=[a-z0-9-]+)?,([\s\S]+)$/i.exec(src);
  if (!plain) return null;
  try {
    return decodeURIComponent(plain[1]);
  } catch {
    return null;
  }
};

/**
 * The clean data URL for a local SVG, or null when it is not an SVG, too big, or carries anything active. The
 * caller treats null as "not a picture I will draw".
 */
export function svgFillSrc(src: string): string | null {
  if (src.length > MAX_SVG * 2) return null;
  const text = svgText(src);
  if (!text || text.length > MAX_SVG) return null;
  if (!/<svg[\s>]/i.test(text)) return null;
  if (ACTIVE.some((pattern) => pattern.test(text))) return null;
  return `data:image/svg+xml,${encodeURIComponent(text)}`;
}

/** True for a local raster picture this build will draw (PNG, JPEG, WebP, base64 data URL only). */
export function rasterFillSrc(src: string): boolean {
  return src.length <= MAX_RASTER && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
}
