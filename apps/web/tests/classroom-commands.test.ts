import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { DEFAULT_COMMANDS, type CustomCommand } from '../src/engine/commands';

const classroomWith = (commands: CustomCommand[] = DEFAULT_COMMANDS): Classroom => {
  const classroom = new Classroom();
  classroom.setCommands(commands);
  return classroom;
};

const custom = (overrides: Partial<CustomCommand> = {}): CustomCommand => ({
  ...DEFAULT_COMMANDS[0],
  command_id: 'TEACHER.CUSTOM.TEST',
  scope: 'teacher',
  name_bn: 'পরীক্ষা',
  name_en: 'Test',
  aliases: { bn: ['পরীক্ষা চালাও'], en: ['run the test'], mixed: [] },
  action: { kind: 'WRITING_PAUSE' },
  destructive: false,
  needs_confirmation: false,
  enabled: true,
  ...overrides,
});

describe('a teacher’s own command runs inside the classroom', () => {
  it('draws the labelled figure the command describes', () => {
    const classroom = classroomWith();
    const { results } = classroom.say('সংখ্যারেখা আঁকো');
    expect(results[0].ok).toBe(true);
    const drawn = classroom.board.live().find((object) => object.label === 'number line');
    expect(drawn).toBeDefined();
    expect(drawn?.shape).toBe('numberline');
  });

  it('says in the activity log which command ran', () => {
    const classroom = classroomWith();
    classroom.say('সংখ্যারেখা আঁকো');
    expect(classroom.log.at(-1)?.message).toContain('SYSTEM.DRAW.NUMBER_LINE');
  });

  it('runs a maths command that uses the board’s last equation', () => {
    const classroom = classroomWith();
    classroom.say('লিখছি।');
    classroom.say('2(x + 3) = 10');
    classroom.say('ব্র্যাকেট খুলে দাও');
    const texts = classroom.board.live().map((object) => object.text + (object.latex ?? ''));
    expect(texts.join(" ")).toContain("2x + 6 = 10");
  });

  it('wins over the built-in phrase rules when the teacher deliberately defines the words', () => {
    const classroom = classroomWith([custom({ aliases: { bn: ['থামলাম'], en: [], mixed: [] }, action: { kind: 'SET_LANG', lang: 'en' } })]);
    classroom.say('থামলাম');
    expect(classroom.lang).toBe('en');
    expect(classroom.writing.state).toBe('IDLE');
  });

  it('falls through to the built-in parser when nothing custom matches', () => {
    const classroom = classroomWith();
    classroom.say('এখন ইংরেজিতে লেখো');
    expect(classroom.lang).toBe('en');
  });

  it('never fires a disabled command', () => {
    const classroom = classroomWith([custom({ enabled: false, aliases: { bn: ['পরীক্ষা চালাও'], en: [], mixed: [] } })]);
    const { results } = classroom.say('পরীক্ষা চালাও');
    expect(results[0].action.kind).not.toBe('WRITING_PAUSE');
  });

  it('asks instead of guessing when two commands fit equally', () => {
    const a = custom({ command_id: 'A', aliases: { bn: ['একই কথা'], en: [], mixed: [] }, action: { kind: 'SET_LANG', lang: 'en' } });
    const b = custom({ command_id: 'B', aliases: { bn: ['একই কথা'], en: [], mixed: [] }, action: { kind: 'SET_LANG', lang: 'bn' } });
    const classroom = classroomWith([a, b]);
    const { results, parse } = classroom.say('একই কথা');
    expect(parse.needsConfirmation).toBe(true);
    expect(results[0].ok).toBe(false);
    expect(classroom.lang).toBe('bn');
    expect(classroom.log.at(-1)?.message).toContain('ambiguous');
  });
});

describe('a destructive command asks before it erases', () => {
  it('waits for হ্যাঁ, then erases only what the command names', () => {
    const classroom = classroomWith([custom({
      command_id: 'TEACHER.CUSTOM.ERASE',
      aliases: { bn: ['সূত্রটা মুছে দাও'], en: [], mixed: [] },
      action: { kind: 'ERASE_REFERENCED', query: 'সূত্র' },
      destructive: true,
      needs_confirmation: true,
    })]);
    classroom.say('লিখছি।');
    classroom.say('সূত্র x^2 + 5x + 6 = 0');
    const before = classroom.board.live().length;
    expect(before).toBeGreaterThan(0);

    const first = classroom.say('সূত্রটা মুছে দাও');
    expect(first.parse.needsConfirmation).toBe(true);
    expect(classroom.board.live().length).toBe(before);

    const second = classroom.say('হ্যাঁ');
    expect(second.results[0].ok).toBe(true);
    expect(classroom.board.live().length).toBeLessThan(before);
  });

  it('leaves the board alone when the teacher says না', () => {
    const classroom = classroomWith([custom({
      command_id: 'TEACHER.CUSTOM.ERASE',
      aliases: { bn: ['সূত্রটা মুছে দাও'], en: [], mixed: [] },
      action: { kind: 'ERASE_REFERENCED', query: 'সূত্র' },
      destructive: true,
    })]);
    classroom.say('লিখছি।');
    classroom.say('সূত্র x^2 + 5x + 6 = 0');
    const before = classroom.board.live().length;
    classroom.say('সূত্রটা মুছে দাও');
    const cancelled = classroom.say('না');
    expect(cancelled.results[0].ok).toBe(false);
    expect(classroom.board.live().length).toBe(before);
  });
});

describe('commands do not need the AI service', () => {
  it('runs with no service attached', async () => {
    const classroom = classroomWith();
    const { escalated } = await classroom.sayWithAi('সংখ্যারেখা আঁকো');
    expect(escalated).toBe(false);
    expect(classroom.board.live().some((object) => object.label === 'number line')).toBe(true);
  });
});
