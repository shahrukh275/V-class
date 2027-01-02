// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_LETTERS,
  LETTERS,
  clearTaughtLetters,
  learnLetter,
  loadTaughtLetters,
  recogniseDigit,
  recogniseLetter,
  type Stroke,
} from '../src/engine/handwriting';

/** The teacher's hand draws in a 100-unit square; the arguments here are fractions of that square. */
const UNIT = 100;

/** A hand-drawn line: a little wobble, drawn anywhere on the board. */
function hand(x1: number, y1: number, x2: number, y2: number, jitter = 1.6, steps = 26): Stroke {
  return Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    return {
      x: (x1 + (x2 - x1) * t) * UNIT + Math.sin(i * 1.7) * jitter,
      y: (y1 + (y2 - y1) * t) * UNIT + Math.cos(i * 1.3) * jitter * 0.7,
    };
  });
}

function ring(cx: number, cy: number, rx: number, ry: number, steps = 44): Stroke {
  return Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    return { x: cx * UNIT + rx * UNIT * Math.cos(angle), y: cy * UNIT + ry * UNIT * Math.sin(angle) };
  });
}

const place = (strokes: Stroke[], dx: number, dy: number): Stroke[] =>
  strokes.map((stroke) => stroke.map((point) => ({ x: point.x + dx, y: point.y + dy })));

describe('reading a capital off a stroke (ADR-119 amendment)', () => {
  beforeEach(() => localStorage.clear());

  it('every built-in capital is drawn, and no two of them are the same letter', () => {
    expect(BUILTIN_LETTERS).toHaveLength(26);
    expect(new Set(BUILTIN_LETTERS.map((entry) => entry.letter)).size).toBe(26);
    expect(BUILTIN_LETTERS.map((entry) => entry.letter)).toEqual([...LETTERS]);
  });

  it('reads a hand-drawn V that is drawn big, small and off to the side', () => {
    const v = [hand(0, 0, 0.35, 1), hand(0.35, 1, 0.7, 0)];
    expect(recogniseLetter(v)?.letter).toBe('V');
    expect(recogniseLetter(place(v, 420, 260))?.letter).toBe('V');
  });

  it('reads an H, an L and a T', () => {
    expect(recogniseLetter([hand(0.1, 0, 0.12, 1), hand(0.6, 0, 0.58, 1), hand(0.1, 0.5, 0.6, 0.5)])?.letter).toBe('H');
    expect(recogniseLetter([hand(0.1, 0, 0.1, 1), hand(0.1, 1, 0.55, 1)])?.letter).toBe('L');
    expect(recogniseLetter([hand(0.05, 0, 0.65, 0), hand(0.35, 0, 0.35, 1)])?.letter).toBe('T');
  });

  it('an upright stroke is a 1 in the digit alphabet and an I in the letter alphabet', () => {
    const upright = [hand(0.3, 0, 0.3, 1)];
    expect(recogniseDigit(upright)?.digit).toBe(1);
    expect(recogniseLetter(upright)?.letter).toBe('I');
  });

  it('reads a ring as an O, and the same ring is a 0 in the digit alphabet', () => {
    const circle = [ring(0.5, 0.5, 0.3, 0.4)];
    expect(recogniseLetter(circle)?.letter).toBe('O');
    expect(recogniseDigit(circle)?.digit).toBe(0);
  });

  it('refuses a scribble instead of calling it a letter', () => {
    const scribble: Stroke = Array.from({ length: 60 }, (_, i) => ({ x: 20 + (i % 7) * 9, y: 30 + Math.sin(i) * 25 }));
    const guess = recogniseLetter([scribble]);
    expect(guess === null || guess.confidence < 0.5).toBe(true);
  });

  it('an empty stroke is not a letter', () => {
    expect(recogniseLetter([])).toBeNull();
    expect(recogniseLetter([[{ x: 3, y: 3 }]])).toBeNull();
  });

  it('a taught capital is remembered per room and beats the built-in shape', () => {
    const room = 'room-q';
    expect(loadTaughtLetters(room)).toHaveLength(0);
    const myRing = [ring(0.5, 0.5, 0.28, 0.36)];
    learnLetter(room, 'o', myRing);
    const taught = loadTaughtLetters(room);
    expect(taught).toHaveLength(1);
    expect(taught[0].letter).toBe('O');
    expect(taught[0].source).toBe('taught');
    expect(recogniseLetter(myRing, [...BUILTIN_LETTERS, ...taught])?.letter).toBe('O');
    clearTaughtLetters(room);
    expect(loadTaughtLetters(room)).toHaveLength(0);
  });

  it('teaching a letter twice replaces the earlier shape, and a rubbish letter is ignored', () => {
    const room = 'room-r';
    learnLetter(room, 'N', [hand(0.1, 0, 0.1, 1)]);
    learnLetter(room, 'N', [hand(0.1, 0, 0.1, 1, 2)]);
    expect(loadTaughtLetters(room)).toHaveLength(1);
    learnLetter(room, 'AB', [hand(0, 0, 1, 1)]);
    learnLetter(room, '7', [hand(0, 0, 1, 1)]);
    expect(loadTaughtLetters(room)).toHaveLength(1);
  });
});

describe('reading a capital off the board (ADR-119 amendment)', () => {
  beforeEach(() => localStorage.clear());

  it('replaces the chalk with the letter, and one undo brings the ink back', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    classroom.snapShapes = false;
    const stroke = classroom.chalk(place([hand(0, 0, 0.35, 1), hand(0.35, 1, 0.7, 0)], 300, 240).flat());
    expect(stroke).not.toBeNull();

    const read = classroom.readLetter(stroke!.id);
    expect(read?.letter).toBe('V');
    expect(read?.text).toBe('V');
    expect(classroom.board.live().some((object) => object.id === stroke!.id)).toBe(false);
    expect(classroom.board.live().filter((object) => object.type === 'text')).toHaveLength(1);

    classroom.board.undo();
    expect(classroom.board.live().some((object) => object.id === stroke!.id)).toBe(true);
    expect(classroom.board.live().filter((object) => object.type === 'text')).toHaveLength(0);
  });

  it('teaches a capital, so the same hand reads the same letter next time', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    classroom.room = 'room-teach-letter';
    classroom.snapShapes = false;
    const myK = [hand(0.1, 0, 0.1, 1), hand(0.55, 0, 0.1, 0.55), hand(0.1, 0.55, 0.6, 1)];
    const stroke = classroom.chalk(place(myK, 260, 220).flat());
    expect(classroom.teachHandwriting(stroke!.id, 'k')).toBe(true);
    expect(loadTaughtLetters('room-teach-letter')[0].letter).toBe('K');
    expect(classroom.readLetter(stroke!.id)?.letter).toBe('K');
  });

  it('a scribble on the board stays ink, and a text block is not read as a letter', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    classroom.snapShapes = false;
    const scribble = Array.from({ length: 60 }, (_, i) => ({ x: 120 + (i % 7) * 30, y: 140 + Math.sin(i) * 70 }));
    const stroke = classroom.chalk(scribble);
    expect(classroom.readLetter(stroke!.id)).toBeNull();
    classroom.board.add({ type: 'text', text: 'A' });
    const text = classroom.board.live().find((object) => object.type === 'text')!;
    expect(classroom.readLetter(text.id)).toBeNull();
  });
});
