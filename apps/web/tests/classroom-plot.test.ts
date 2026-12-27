import { beforeEach, describe, expect, test } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { DEFAULT_COMMANDS, validateCommand, type CustomCommand } from '../src/engine/commands';
import { extractPlotExpression } from '../src/engine/intent';
import { plotFunction } from '../src/engine/math/plot';

const say = (classroom: Classroom, text: string) => classroom.say(text);
const plots = (classroom: Classroom) => classroom.board.live().filter((o) => o.type === 'plot');

describe('plot by voice', () => {
  let classroom: Classroom;
  beforeEach(() => {
    classroom = new Classroom();
    classroom.setDictationMode(false);
  });

  test('"এক্স স্কোয়ার বিয়োগ চার এর গ্রাফ আঁকো" puts the curve on the board', () => {
    const { parse, results } = say(classroom, 'এক্স স্কোয়ার বিয়োগ চার এর গ্রাফ আঁকো');
    expect(parse.speech).toBe('action');
    expect(parse.actions[0]).toEqual({ kind: 'PLOT', input: 'x^2-4' });
    expect(results[0].ok).toBe(true);
    const drawn = plots(classroom);
    expect(drawn).toHaveLength(1);
    expect(drawn[0].plot?.pretty).toBe('y = x² − 4');
    expect(drawn[0].plot?.points.length).toBeGreaterThan(200);
    expect(drawn[0].label).toBe('গ্রাফ x^2-4');
    expect(results[0].message).toContain('y = x² − 4');
  });

  test('English and typed notation work the same way', () => {
    expect(say(classroom, 'plot x^2 - 4').parse.actions[0]).toEqual({ kind: 'PLOT', input: 'x^2-4' });
    expect(say(classroom, 'draw the graph of 2x + 1').parse.actions[0]).toEqual({ kind: 'PLOT', input: '2x+1' });
    expect(plots(classroom)).toHaveLength(2);
    expect(plots(classroom).map((o) => o.plot?.pretty)).toEqual(['y = x² − 4', 'y = 2x + 1']);
  });

  test('no expression asks instead of drawing empty axes', () => {
    const { parse, results } = say(classroom, 'এবার একটা গ্রাফ আঁকো');
    expect(parse.needsConfirmation).toBe(true);
    expect(parse.question).toContain('গ্রাফ');
    expect(results.every((r) => !r.ok)).toBe(true);
    expect(plots(classroom)).toHaveLength(0);
  });

  test('explaining a graph is not a request to draw one', () => {
    const { parse } = say(classroom, 'এই গ্রাফ থেকে আমরা দেখতে পাচ্ছি রেখাটা উপরে উঠছে');
    expect(parse.actions[0].kind).not.toBe('PLOT');
    expect(plots(classroom)).toHaveLength(0);
  });

  test('an expression the engine cannot sample is refused in words', () => {
    const { results } = say(classroom, '1/x এর গ্রাফ আঁকো');
    expect(results[0].ok).toBe(false);
    expect(results[0].message).toMatch(/cannot plot/);
    expect(plots(classroom)).toHaveLength(0);
  });

  test('the teacher can point at the graph and erase it by name', () => {
    say(classroom, 'x^2-4 এর গ্রাফ আঁকো');
    const graph = plots(classroom)[0];

    const point = say(classroom, 'গ্রাফটা দেখাও');
    expect(point.parse.actions[0]).toEqual({ kind: 'POINT', query: 'গ্রাফ' });
    expect(point.results[0].ok).toBe(true);
    expect(classroom.avatarView().x).toBeLessThan(graph.geometry.x);
    expect(classroom.avatarView().pose).toBe('point');

    const erase = say(classroom, 'গ্রাফটা মুছে দাও');
    expect(erase.results[0].ok).toBe(true);
    expect(plots(classroom)).toHaveLength(0);
  });

  test('two graphs are not erased on a guess', () => {
    say(classroom, 'x^2-4 এর গ্রাফ আঁকো');
    say(classroom, '2x+1 এর গ্রাফ আঁকো');
    expect(plots(classroom)).toHaveLength(2);
    const erase = say(classroom, 'গ্রাফটা মুছে দাও');
    expect(erase.results[0].ok).toBe(false);
    expect(erase.results[0].message).toMatch(/matches 2 objects/);
    expect(plots(classroom)).toHaveLength(2);
  });

  test('the plot survives a save and a restore unchanged', () => {
    say(classroom, 'x^2-4 এর গ্রাফ আঁকো');
    const snapshot = classroom.snapshot();
    const restored = new Classroom();
    restored.load(snapshot);
    const before = plots(classroom)[0].plot;
    const after = plots(restored)[0].plot;
    expect(after).toEqual(before);
    // and the restored copy is independent: editing one must not move the other's curve
    after!.points[0][1] = 999;
    expect(plots(classroom)[0].plot!.points[0][1]).not.toBe(999);
  });

  test('undo removes the graph and redo brings the same curve back', () => {
    say(classroom, 'x^2-4 এর গ্রাফ আঁকো');
    const first = plots(classroom)[0].plot;
    say(classroom, 'আনডু');
    expect(plots(classroom)).toHaveLength(0);
    say(classroom, 'redo');
    expect(plots(classroom)[0].plot).toEqual(first);
  });
});

describe('extractPlotExpression', () => {
  test('keeps prose out and notation in', () => {
    expect(extractPlotExpression('এক্স স্কোয়ার বিয়োগ চার এর গ্রাফ আঁকো')).toBe('x^2-4');
    expect(extractPlotExpression('গ্রাফটা আঁকো')).toBeNull();
    expect(extractPlotExpression('লেখচিত্রটি আঁকি')).toBeNull();
    expect(extractPlotExpression('plot y = x^2 - 4')).not.toBeNull();
  });
});

describe('plot maths are the engine’s, not the renderer’s', () => {
  test('every sample of a quadratic is exact', () => {
    const result = plotFunction('x^2-4');
    if (!result.ok) throw new Error(result.error);
    for (const [x, y] of result.plot.points) {
      // x is a multiple of 0.05; comparing against the closed form catches any sampling slip
      expect(Math.abs(y - (x * x - 4))).toBeLessThan(1e-9);
    }
  });
});

describe('a teacher’s own command can plot a graph', () => {
  const command: CustomCommand = {
    ...DEFAULT_COMMANDS[0],
    command_id: 'TEACHER.CUSTOM.PLOT_PARABOLA',
    scope: 'teacher',
    name_bn: 'প্যারাবোলা',
    name_en: 'parabola',
    aliases: { bn: ['প্যারাবোলা দেখাও'], en: ['show me the parabola'], mixed: [] },
    action: { kind: 'PLOT', input: 'x^2-4' },
  };

  test('the record validates, and a graph the engine cannot sample is refused at save time', () => {
    expect(validateCommand(command).ok).toBe(true);
    expect(validateCommand({ ...command, action: { kind: 'PLOT', input: 'sin x' } }).ok).toBe(false);
    expect(validateCommand({ ...command, action: { kind: 'PLOT', input: 'x^2=4' } }).ok).toBe(false);
    expect(validateCommand({ ...command, action: { kind: 'PLOT', input: '' } }).ok).toBe(false);
  });

  test('speaking the teacher’s own words runs it and names the command in the log', () => {
    const classroom = new Classroom();
    classroom.setCommands([command]);
    classroom.setDictationMode(false);
    const { results } = classroom.say('show me the parabola');
    expect(results[0].ok).toBe(true);
    expect(plots(classroom)).toHaveLength(1);
    expect(plots(classroom)[0].plot?.pretty).toBe('y = x² − 4');
    expect(classroom.log.at(-1)?.message).toContain('TEACHER.CUSTOM.PLOT_PARABOLA');
  });
});

describe('a teacher can name one of two graphs by the id the log shows', () => {
  test('"WB-000001 মুছে দাও" removes exactly that object', () => {
    const classroom = new Classroom();
    classroom.setDictationMode(false);
    say(classroom, 'x^2-4 এর গ্রাফ আঁকো');
    say(classroom, '2x+1 এর গ্রাফ আঁকো');
    const [first, second] = plots(classroom);
    const erase = say(classroom, `${first.id} মুছে দাও`);
    expect(erase.parse.actions[0]).toEqual({ kind: 'ERASE_REFERENCED', query: first.id });
    expect(erase.results[0].ok).toBe(true);
    expect(plots(classroom).map((o) => o.id)).toEqual([second.id]);
  });
});
