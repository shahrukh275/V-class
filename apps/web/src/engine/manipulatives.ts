import type { Lang } from './types';
import type { NewObjectInput } from './board';

/**
 * Classroom manipulatives: the small physical things a teacher picks up to make a point. Each one is built as
 * ordinary board objects (a text block, rectangles, two lines), so move, erase, undo, save, replay and export
 * already work — there is no `dice` object type (ADR-113).
 */
export type Manipulative = 'dice' | 'spinner' | 'fraction' | 'clock';

/** a built hand carries its turn beside the object input; `addMany` has no rotation field */
type BuiltInput = NewObjectInput & { rotationHint?: number };

export interface ManipulativeOptions {
  /** how many dice, or which time the clock shows, or the spinner's faces */
  count?: number;
  hour?: number;
  minute?: number;
  faces?: string[];
  /** how many equal parts the fraction bar has */
  parts?: number;
  random?: () => number;
}

const whole = (value: unknown, fallback: number, min: number, max: number): number => {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
};

/** One face of a die: 1–6, from the injected randomness so a test can pin it. */
export function rollDie(random: () => number = Math.random): number {
  return Math.min(6, Math.max(1, Math.floor(random() * 6) + 1));
}

export function rollDice(count = 1, random: () => number = Math.random): number[] {
  const dice = whole(count, 1, 1, 6);
  return Array.from({ length: dice }, () => rollDie(random));
}

export function spinWheel(faces: string[], random: () => number = Math.random): string {
  const options = faces.filter((face) => face.trim().length > 0);
  if (options.length === 0) return '';
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))];
}

/** Angles in degrees, clockwise from twelve: 3:00 is a quarter turn, 3:30 is half past. */
export function clockHands(hour: number, minute: number): { hour: number; minute: number } {
  const h = ((Math.round(hour) % 12) + 12) % 12;
  const m = Math.min(59, Math.max(0, Math.round(minute)));
  return { hour: h * 30 + m * 0.5, minute: m * 6 };
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function clockLabel(hour: number, minute: number, lang: Lang = 'bn'): string {
  const h = ((Math.round(hour) % 12) + 12) % 12 || 12;
  const m = Math.min(59, Math.max(0, Math.round(minute)));
  const time = `${h}:${String(m).padStart(2, '0')}`;
  if (lang === 'en') return `Clock ${time}`;
  // a Bengali class reads Bengali numerals on a clock face
  return `ঘড়ি ${time.replace(/[0-9]/g, (digit) => BN_DIGITS[Number(digit)])}`;
}

export function fractionLabel(parts: number): string {
  const total = whole(parts, 4, 2, 12);
  return `১ ভাগ ÷ ${total} · 1 ÷ ${total}`;
}

/**
 * The objects one manipulative puts on the board. Pure: the caller decides where they go, so this is testable
 * without a board and a re-roll is a different call.
 */
export function buildManipulative(kind: Manipulative, x: number, y: number, options: ManipulativeOptions = {}): BuiltInput[] {
  const random = options.random ?? Math.random;
  if (kind === 'dice') {
    const dice = rollDice(options.count ?? 2, random);
    const total = dice.reduce((sum, face) => sum + face, 0);
    return [{ type: 'text', text: `🎲 ${dice.join(' + ')} = ${total}`, x, y, w: 420, h: 70 }];
  }
  if (kind === 'spinner') {
    const picked = spinWheel(options.faces ?? ['1', '2', '3', '4', '5', '6'], random);
    return [{ type: 'text', text: `🎯 ${picked}`, x, y, w: 360, h: 70 }];
  }
  if (kind === 'fraction') {
    const parts = whole(options.parts, 4, 2, 12);
    const width = Math.floor(560 / parts);
    const bars: NewObjectInput[] = Array.from({ length: parts }, (_, index) => ({
      type: 'shape' as const,
      shape: 'rect' as const,
      label: `ভগ্নাংশ ${index + 1}`,
      x: x + index * width,
      y,
      w: width,
      h: 90,
    }));
    return [...bars, { type: 'text', text: fractionLabel(parts), x, y: y + 100, w: 400, h: 60 }];
  }
  const hour = whole(options.hour, 3, 0, 23);
  const minute = whole(options.minute, 0, 0, 59);
  const hands = clockHands(hour, minute);
  const size = 260;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const hand = (length: number, label: string): NewObjectInput => ({
    type: 'shape',
    shape: 'line',
    label,
    x: Math.round(cx - length / 2),
    y: Math.round(cy - 30),
    w: length,
    h: 60,
  });
  const hourHand = hand(150, 'ঘণ্টার কাঁটা');
  const minuteHand = hand(210, 'মিনিটের কাঁটা');
  return [
    { type: 'shape', shape: 'circle', label: 'ঘড়ি', x, y, w: size, h: size },
    { ...hourHand, rotationHint: hands.hour },
    { ...minuteHand, rotationHint: hands.minute },
    { type: 'text', text: clockLabel(hour, minute), x, y: y + size + 12, w: 320, h: 60 },
  ];
}

/** The rotation a built hand needs, because `add` has no rotation field of its own. */
export function rotationsOf(inputs: BuiltInput[]): number[] {
  return inputs.map((input) => {
    return typeof input.rotationHint === 'number' ? input.rotationHint : 0;
  });
}

/**
 * What a die shows while it tumbles. The last frame is the result the class sees, so the board can be written
 * with exactly those faces instead of a second, invisible roll (ADR-113 amendment).
 */
export function rollFrames(count: number, frames = 10, random: () => number = Math.random): number[][] {
  const dice = whole(count, 1, 1, 6);
  const length = Math.max(2, Math.round(frames));
  return Array.from({ length }, () => Array.from({ length: dice }, () => rollDie(random)));
}

/** What a spinner passes on its way round; the last frame is where it stops. */
export function spinFaces(faces: string[], frames = 10, random: () => number = Math.random): string[] {
  const options = faces.filter((face) => face.trim().length > 0);
  const length = Math.max(2, Math.round(frames));
  return Array.from({ length }, () => spinWheel(options, random));
}

/** The randomness a die needs so that `buildManipulative` writes exactly the faces the class watched. */
export function diceRandom(faces: number[]): () => number {
  let at = 0;
  return () => {
    const face = Math.min(6, Math.max(1, Math.round(faces[at++] ?? 1)));
    return (face - 0.5) / 6;
  };
}

/** The randomness a spinner needs to stop on the face the class watched. */
export function spinRandom(faces: string[], picked: string): () => number {
  const options = faces.filter((face) => face.trim().length > 0);
  const at = Math.max(0, options.indexOf(picked));
  return () => (at + 0.5) / Math.max(1, options.length);
}
