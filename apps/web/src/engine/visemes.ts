/**
 * A small, deterministic viseme timeline for browser/OS speech.
 *
 * This is not a phoneme aligner: the browser gives no word timings and no phoneme stream, so the
 * timeline is an estimate from the text. It is still useful for the virtual teacher: the mouth opens
 * on vowels, closes between words and stops when speech ends. A real TTS model can replace the
 * estimator behind the same `Viseme` shape when one ships.
 */
export type VisemeMouth = 'closed' | 'small' | 'mid' | 'wide' | 'round';

export interface Viseme {
  /** milliseconds from the start of the utterance */
  at: number;
  /** milliseconds this mouth shape is held */
  duration: number;
  mouth: VisemeMouth;
  /** 0..1, the value the avatar renderer consumes */
  openness: number;
  /** the source character, useful when debugging a Bengali word */
  source: string;
}

const OPENNESS: Record<VisemeMouth, number> = {
  closed: 0,
  small: 0.35,
  mid: 0.55,
  wide: 0.85,
  round: 0.7,
};

const BENGALI_VOWELS = new Set('অআইঈউঊঋএঐওঔ');
const BENGALI_VOWEL_SIGNS = new Set('ািীুূৃেৈোৌ');
const BENGALI_NASALS = new Set('ংঁঃ');
const BENGALI_HASANT = '্';
const LATIN_VOWELS = new Set('aeiouAEIOU');

const DEFAULT_UNIT_MS = 95;
const MAX_UNITS = 1200;
const MAX_DURATION_MS = 60_000;
const TAIL_MS = 120;

function isBengaliLetter(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return (code >= 0x0985 && code <= 0x09b9) || (code >= 0x09dc && code <= 0x09df) || code === 0x09ce;
}

function isLetter(ch: string): boolean {
  return /^[A-Za-z]$/.test(ch) || isBengaliLetter(ch);
}

function isDigit(ch: string): boolean {
  return /^[0-9০-৯]$/.test(ch);
}

function classify(ch: string): { mouth: VisemeMouth; weight: number } | null {
  if (BENGALI_VOWEL_SIGNS.has(ch) || BENGALI_VOWELS.has(ch) || LATIN_VOWELS.has(ch)) {
    return { mouth: 'wide', weight: 1 };
  }
  if (BENGALI_NASALS.has(ch)) return { mouth: 'small', weight: 0.7 };
  if (ch === BENGALI_HASANT) return null;
  if (isLetter(ch)) return { mouth: 'mid', weight: 1 };
  if (isDigit(ch)) return { mouth: 'round', weight: 0.8 };
  return null;
}

/**
 * Estimate mouth shapes for a sentence. Bengali and English share the same broad vowel/consonant
 * mapping; the result is intentionally coarse, because a wrong lip sync is worse than a simple one.
 */
export function visemeTimeline(
  text: string,
  lang: 'bn' | 'en' = 'bn',
  options: { unitMs?: number; maxUnits?: number } = {},
): Viseme[] {
  const unitMs = Math.max(35, Math.min(220, options.unitMs ?? DEFAULT_UNIT_MS));
  const maxUnits = Math.max(1, Math.min(MAX_UNITS, options.maxUnits ?? MAX_UNITS));
  const out: Viseme[] = [];
  let at = 0;
  let units = 0;
  let lastMouth: VisemeMouth = 'closed';

  const push = (mouth: VisemeMouth, weight: number, source: string) => {
    if (units >= maxUnits || at >= MAX_DURATION_MS) return;
    const duration = Math.max(1, Math.round(unitMs * weight));
    out.push({ at, duration, mouth, openness: OPENNESS[mouth], source });
    at += duration;
    units += 1;
    lastMouth = mouth;
  };

  for (const ch of Array.from(text)) {
    if (at >= MAX_DURATION_MS || units >= maxUnits) break;
    const shape = classify(ch);
    if (shape) {
      push(shape.mouth, shape.weight, ch);
      continue;
    }
    // A word gap closes the mouth; do not emit a long run of gaps for punctuation/space.
    if (/\s/.test(ch) && lastMouth !== 'closed' && out.length > 0) {
      push('closed', 0.5, ch);
    }
  }

  if (out.length > 0) {
    out.push({ at, duration: TAIL_MS, mouth: 'closed', openness: 0, source: '' });
  }
  // `lang` is kept in the signature so a future per-language table can change without touching callers.
  void lang;
  return out;
}

export function timelineDuration(timeline: Viseme[]): number {
  return timeline.reduce((end, item) => Math.max(end, item.at + item.duration), 0);
}

/** Mouth openness at `elapsedMs`; 0 outside the timeline or in a gap. */
export function visemeAt(timeline: Viseme[], elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return 0;
  for (const item of timeline) {
    if (elapsedMs >= item.at && elapsedMs < item.at + item.duration) return item.openness;
  }
  return 0;
}

type Clock = () => number;

/** Drives the shared mouth store from a timeline while the browser/OS voice speaks. */
export class VisemePlayer {
  private timer: ReturnType<typeof setInterval> | null = null;
  private startedAt = 0;
  private timeline: Viseme[] = [];
  private sink: (openness: number) => void = () => {};

  start(timeline: Viseme[], sink: (openness: number) => void, now: Clock = () => performance.now()): void {
    this.stop();
    this.timeline = timeline;
    this.sink = sink;
    this.startedAt = now();
    if (timeline.length === 0) {
      sink(0);
      return;
    }
    const tick = () => {
      const elapsed = now() - this.startedAt;
      sink(visemeAt(this.timeline, elapsed));
      if (elapsed >= timelineDuration(this.timeline)) this.stop();
    };
    this.timer = setInterval(tick, 16);
    tick();
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.sink(0);
  }
}
