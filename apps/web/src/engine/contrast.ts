/**
 * WCAG 2.1 contrast, so a legibility claim about the board is measured instead of asserted (ADR-133). Pure maths: the
 * ratio is between 1 (no contrast) and 21 (black on white), and AA needs 4.5 for body text, 3 for large text.
 */

/** WCAG relative luminance of an `#rrggbb` colour. A value that is not a hex colour counts as black. */
export function relativeLuminance(hex: string): number {
  const value = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return 0;
  const channels = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio between two `#rrggbb` colours, in either order. */
export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const high = Math.max(first, second);
  const low = Math.min(first, second);
  return (high + 0.05) / (low + 0.05);
}

/** AA for body text, and for large text (a chalk line on a board is usually both). */
export const CONTRAST_AA = 4.5;
export const CONTRAST_AA_LARGE = 3;
export const CONTRAST_AAA = 7;
