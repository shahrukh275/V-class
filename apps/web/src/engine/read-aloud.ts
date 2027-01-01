import { createSpeechEngine, type SpeechEngine } from './speech';
import type { BoardObject, Lang } from './types';

/** The speeds a teacher can pick: slow for a new topic, quick for a revision. */
export const READ_RATES = [0.65, 0.8, 1, 1.2] as const;

export function clampRate(rate: number): number {
  const value = Number(rate);
  if (!Number.isFinite(value)) return 0.8;
  return Math.min(1.4, Math.max(0.5, value));
}

/**
 * What a voice should say for a board object. LaTeX is skipped rather than spelled out — a voice reading
 * `\frac{1}{f}` is worse than silence — so the digits and words of the line survive and the markup does not.
 */
export function readableText(raw: string): string {
  return raw
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}$^_]/g, ' ')
    .replace(/[|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The objects of a selection that say something out loud. */
export function speakable(objects: BoardObject[]): BoardObject[] {
  return objects.filter((object) => !object.deleted && object.text.trim().length > 0);
}

/**
 * Read the given board objects with the host voice, one after another. Returns how many blocks were spoken;
 * a host without speech synthesis answers 0 and the caller keeps teaching.
 */
export function readObjects(
  objects: BoardObject[],
  lang: Lang,
  rate: number,
  engine: SpeechEngine = createSpeechEngine(),
): number {
  const lines = speakable(objects)
    .map((object) => readableText(object.text))
    .filter(Boolean);
  if (lines.length === 0 || !engine.available()) return 0;
  const text = lines.join('. ');
  // 'mixed' is text in both scripts; the host voice is chosen per language, so mixed speaks as Bengali
  return engine.speak(text, lang === 'en' ? 'en' : 'bn', undefined, clampRate(rate)) ? lines.length : 0;
}
