import { describe, expect, it } from 'vitest';
import {
  buildManipulative,
  clockHands,
  clockLabel,
  diceRandom,
  rollDice,
  rollDie,
  rollFrames,
  spinFaces,
  spinRandom,
  spinWheel,
} from '../src/engine/manipulatives';
import { Classroom } from '../src/engine/classroom';

const fixed = (value: number) => () => value;

describe('dice', () => {
  it('always lands on a real face of a die', () => {
    expect(rollDie(fixed(0))).toBe(1);
    expect(rollDie(fixed(0.999))).toBe(6);
    expect(rollDice(3, fixed(0.5))).toEqual([4, 4, 4]);
  });

  it('keeps the count sane, so a typo cannot put a hundred dice on the board', () => {
    expect(rollDice(99, fixed(0.1))).toHaveLength(6);
    expect(rollDice(0, fixed(0.1))).toHaveLength(1);
  });

  it('writes the faces and the total as one line a class can read', () => {
    const [line] = buildManipulative('dice', 0, 0, { count: 2, random: fixed(0.5) });
    expect(line.text).toBe('🎲 4 + 4 = 8');
  });
});

describe('the spinner', () => {
  it('picks one of the faces the teacher typed, and nothing when the list is empty', () => {
    expect(spinWheel(['ক', 'খ'], fixed(0))).toBe('ক');
    expect(spinWheel(['ক', 'খ'], fixed(0.99))).toBe('খ');
    expect(spinWheel(['', '  '], fixed(0.5))).toBe('');
  });
});

describe('a fraction bar', () => {
  it('is one tile per part plus the label, and the parts cover the bar', () => {
    const built = buildManipulative('fraction', 100, 200, { parts: 5 });
    const tiles = built.filter((input) => input.shape === 'rect');
    expect(tiles).toHaveLength(5);
    expect(built[built.length - 1].text).toContain('5');
  });
});

describe('the clock', () => {
  it('turns the hands the way a real clock does', () => {
    expect(clockHands(3, 0)).toEqual({ hour: 90, minute: 0 });
    expect(clockHands(12, 30)).toEqual({ hour: 15, minute: 180 });
    expect(clockHands(15, 45)).toEqual({ hour: 112.5, minute: 270 });
  });

  it('names the time in both languages', () => {
    expect(clockLabel(3, 5, 'bn')).toContain('৩:০৫');
    expect(clockLabel(3, 5, 'en')).toBe('Clock 3:05');
  });
});

describe('a manipulative on the classroom board', () => {
  it('lands as ordinary objects and one undo takes the whole thing away', () => {
    const classroom = new Classroom();
    const made = classroom.addManipulative('clock', { hour: 3, minute: 0 });
    expect(made.length).toBe(4);
    const circle = made.find((object) => object.shape === 'circle')!;
    const minuteHand = made.find((object) => object.label === 'মিনিটের কাঁটা')!;
    expect(circle).toBeTruthy();
    expect(minuteHand.geometry.rotation).toBe(0);
    const hourHand = made.find((object) => object.label === 'ঘণ্টার কাঁটা')!;
    expect(hourHand.geometry.rotation).toBe(90);

    expect(classroom.board.undo()).toBe(true);
    expect(classroom.board.live()).toHaveLength(0);
  });

  it('the die the class watched is the die written on the board', () => {
    const frames = rollFrames(2, 8, fixed(0.62));
    expect(frames).toHaveLength(8);
    expect(frames.every((frame) => frame.length === 2)).toBe(true);
    expect(frames.every((frame) => frame.every((face) => face >= 1 && face <= 6))).toBe(true);
    const landed = frames[frames.length - 1];

    const [line] = buildManipulative('dice', 0, 0, { count: 2, random: diceRandom(landed) });
    expect(line.text).toContain(landed.join(' + '));
    expect(line.text).toContain(String(landed[0] + landed[1]));
  });

  it('a spinner plays a path of faces and stops on the one it writes', () => {
    const faces = ['১', '২', '৩', '৪'];
    const path = spinFaces(faces, 6, fixed(0.7));
    expect(path).toHaveLength(6);
    expect(path.every((face) => faces.includes(face))).toBe(true);
    const landed = path[path.length - 1];
    const [line] = buildManipulative('spinner', 0, 0, { faces, random: spinRandom(faces, landed) });
    expect(line.text).toContain(landed);
  });

  it('an empty face list has nothing to land on', () => {
    expect(spinFaces([], 4, fixed(0.5))).toEqual(['', '', '', '']);
    expect(spinRandom([], '১')()).toBeGreaterThanOrEqual(0);
  });

  it('the panel is mounted', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    expect(fs.readFileSync('src/views/TeacherView.tsx', 'utf8')).toContain('<ManipulativesPanel');
  });
});
