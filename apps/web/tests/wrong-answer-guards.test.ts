import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';

const board = (line: string): string => {
  const classroom = new Classroom();
  classroom.say(line);
  const lines = classroom.board.live().map((object) => object.latex ?? object.text ?? '');
  return lines.slice(-1)[0] ?? (classroom.say(line).results[0] as { message?: string })?.message ?? '';
};

const message = (line: string): string => {
  const classroom = new Classroom();
  return (classroom.say(line).results[0] as { message?: string })?.message ?? '';
};

describe('physics never answers a question it was not asked (ADR-154)', () => {
  it('refuses when the matched formula does not use a value the teacher gave', () => {
    // this used to answer T = 0.1 s by silently ignoring u = 30
    expect(message('find v u=30 f=10')).toContain('does not use u, v');
    const classroom = new Classroom();
    expect(classroom.say('find v u=30 f=10').results[0]?.ok).toBe(false);
    expect(classroom.board.live()).toHaveLength(0);
  });

  it('still answers the formulas it owns', () => {
    expect(board('calculate force m=5 a=2')).toContain('10');
    expect(board('find momentum m=5 v=3')).toContain('15');
    expect(board('calculate resistance V=12 I=3')).toContain('4');
  });

  it('reads d as the displacement of the work formula', () => {
    expect(board('find work F=10 d=4')).toContain('40');
    expect(board('find work F=10 s=4')).toContain('40');
  });
});

describe('the standard-angle table reaches the second and third quadrant (ADR-154)', () => {
  it('answers the angles a Class 9–10 paper uses', () => {
    expect(board('sin 150')).toContain('\\frac{1}{2}');
    expect(board('cos 120')).toContain('-\\frac{1}{2}');
    expect(board('tan 135')).toContain('-1');
    expect(board('sin 270')).toContain('-1');
    expect(board('cos 180')).toContain('-1');
    expect(board('sin 45')).toContain('\\frac{\\sqrt{2}}{2}');
  });

  it('says tan 270 is undefined rather than printing a number', () => {
    expect(board('tan 270')).toContain('undefined');
  });

  it('still refuses an angle outside the table, and names the table', () => {
    expect(message('sin 20')).toContain('120, 135, 150, 180');
  });
});

describe('a percentage keeps its decimal point and its romanised particle (ADR-154)', () => {
  it('reads ০.৫ এর ২০% and the romanised er', () => {
    expect(board('০.৫ এর ২০%')).toBe('0.1');
    expect(board('80 er 25%')).toBe('20');
    expect(board('২৫% of ৮০')).toBe('20');
  });
});
