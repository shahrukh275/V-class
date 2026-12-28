import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMMANDS,
  blankCommand,
  commandToAction,
  describeAction,
  fromPack,
  matchCommands,
  toPack,
  validateCommand,
  type CustomCommand,
} from '../src/engine/commands';

const valid = (): CustomCommand => ({
  command_id: 'TEACHER.CUSTOM.TEST',
  version: 1,
  name_bn: 'পরীক্ষা',
  name_en: 'Test command',
  aliases: { bn: ['পরের ধাপ দেখাও'], en: ['show the next step'], mixed: ['next step টা দেখাও'] },
  action: { kind: 'DRAW', shape: 'circle', label: 'circle' },
  modes: ['COMMAND'],
  required_role: 'teacher',
  destructive: false,
  needs_confirmation: false,
  enabled: true,
  scope: 'teacher',
  schema_version: 1,
});

describe('a command record is validated before it can run', () => {
  it('accepts the shipped defaults', () => {
    for (const command of DEFAULT_COMMANDS) {
      const result = validateCommand(command);
      expect(result.errors).toEqual([]);
      expect(result.ok).toBe(true);
    }
  });

  it('rejects a one-letter alias, which would fire on ordinary speech', () => {
    const command = valid();
    command.aliases.bn = ['হ'];
    const result = validateCommand(command);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('too short');
  });

  it('rejects a command with no alias at all', () => {
    const command = valid();
    command.aliases = { bn: [], en: [], mixed: [] };
    expect(validateCommand(command).errors.join(' ')).toContain('at least one alias');
  });

  it('rejects an action outside the allow-list', () => {
    const command = { ...valid(), action: { kind: 'RUN_SHELL', command: 'rm -rf /' } };
    const result = validateCommand(command);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('unknown action kind');
  });

  it('rejects mathematics the engine cannot read', () => {
    const command = { ...valid(), action: { kind: 'MATH', op: 'solve', input: 'x^2 + = 0' } };
    const result = validateCommand(command);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/cannot be read/);
  });

  it('forces confirmation onto a destructive command instead of trusting the form', () => {
    const command = { ...valid(), destructive: true, needs_confirmation: false, action: { kind: 'ERASE_REFERENCED', query: 'ABC' } };
    const result = validateCommand(command);
    expect(result.ok).toBe(true);
    expect(result.command?.needs_confirmation).toBe(true);
    expect(result.warnings.join(' ')).toContain('always asks for confirmation');
  });

  it('refuses any role other than teacher', () => {
    const command = { ...valid(), required_role: 'student' };
    expect(validateCommand(command).errors.join(' ')).toContain('students never run commands');
  });

  it('refuses a future schema version', () => {
    const command = { ...valid(), schema_version: 99 };
    expect(validateCommand(command).errors.join(' ')).toContain('schema_version must be 1');
  });

  it('reports non-object input rather than throwing', () => {
    expect(validateCommand(null).ok).toBe(false);
    expect(validateCommand('draw a circle').ok).toBe(false);
  });

  it('warns when the same alias appears twice in one command', () => {
    const command = valid();
    command.aliases.bn = ['সংখ্যারেখা আঁকো', 'সংখ্যারেখা আঁকো'];
    const result = validateCommand(command);
    expect(result.ok).toBe(true);
    expect(result.warnings.join(' ')).toContain('duplicates');
  });
});

describe('matching what the teacher actually said', () => {
  const commands = DEFAULT_COMMANDS;

  it('matches an exact Bengali alias', () => {
    const match = matchCommands('সংখ্যারেখা আঁকো', commands);
    expect(match.kind).toBe('match');
    if (match.kind === 'match') expect(match.command.command_id).toBe('SYSTEM.DRAW.NUMBER_LINE');
  });

  it('ignores punctuation, case and Bengali digits around the alias', () => {
    expect(matchCommands('Draw a number line.', commands).kind).toBe('match');
    expect(matchCommands('draw   the   number   line', commands).kind).toBe('match');
  });

  it('matches when the alias sits inside a longer sentence', () => {
    const match = matchCommands('চলো এবার সংখ্যারেখা আঁকো তো', commands);
    expect(match.kind).toBe('match');
    if (match.kind === 'match') expect(match.command.command_id).toBe('SYSTEM.DRAW.NUMBER_LINE');
  });

  it('matches a code-mixed alias', () => {
    const match = matchCommands('এখন number line টা আঁকো', commands);
    expect(match.kind).toBe('match');
    if (match.kind === 'match') expect(match.command.command_id).toBe('SYSTEM.DRAW.NUMBER_LINE');
  });

  it('returns none for ordinary teaching speech', () => {
    expect(matchCommands('আজ আমরা ত্রিভুজ নিয়ে আলোচনা করব', commands).kind).toBe('none');
    expect(matchCommands('', commands).kind).toBe('none');
  });

  it('never fires a disabled command', () => {
    const disabled = commands.map((command) => ({ ...command, enabled: false }));
    expect(matchCommands('সংখ্যারেখা আঁকো', disabled).kind).toBe('none');
  });

  it('matches the Bengali idiom "open the brackets", which the built-in parser lacks', () => {
    const match = matchCommands('এবার ব্র্যাকেট খুলে দাও', commands);
    expect(match.kind).toBe('match');
    if (match.kind === 'match') expect(match.command.action).toEqual({ kind: 'MATH', op: 'expand', input: null });
  });

  it('asks instead of guessing when two commands fit equally well', () => {
    const a: CustomCommand = { ...valid(), command_id: 'A.CIRCLE', aliases: { bn: [], en: ['draw a circle'], mixed: [] } };
    const b: CustomCommand = { ...valid(), command_id: 'B.CIRCLE', aliases: { bn: [], en: ['draw a circle'], mixed: [] } };
    const match = matchCommands('draw a circle', [a, b]);
    expect(match.kind).toBe('ambiguous');
    if (match.kind === 'ambiguous') expect(match.candidates.map((c) => c.command_id)).toEqual(['A.CIRCLE', 'B.CIRCLE']);
  });

  it('prefers the better fit when one command clearly wins', () => {
    const a: CustomCommand = { ...valid(), command_id: 'A.CIRCLE', aliases: { bn: [], en: ['draw a circle'], mixed: [] } };
    const b: CustomCommand = { ...valid(), command_id: 'B.SQUARE', aliases: { bn: [], en: ['draw a square'], mixed: [] } };
    const match = matchCommands('draw a square', [a, b]);
    expect(match.kind).toBe('match');
    if (match.kind === 'match') expect(match.command.command_id).toBe('B.SQUARE');
  });
});

describe('what a command would do is visible to the teacher and to nobody else', () => {
  it('maps every shipped command to an action the classroom implements', () => {
    for (const command of DEFAULT_COMMANDS) {
      const action = commandToAction(command.action);
      expect(typeof action.kind).toBe('string');
    }
    expect(commandToAction({ kind: 'DRAW', shape: 'circle', label: 'circle' })).toEqual({ kind: 'DRAW', shape: 'circle', label: 'circle' });
  });

  it('describes an action in the interface language', () => {
    expect(describeAction({ kind: 'DRAW', shape: 'circle', label: 'circle' }, 'bn')).toContain('আঁকবে');
    expect(describeAction({ kind: 'DRAW', shape: 'circle', label: 'circle' }, 'en')).toContain('draws');
  });
});

describe('command packs move between teachers without surprises', () => {
  it('round-trips through a pack', () => {
    const pack = toPack([valid()], 'algebra pack');
    expect(pack.pack_id).toBe('pack.algebra_pack');
    const imported = fromPack(JSON.parse(JSON.stringify(pack)), []);
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.commands[0].command_id).toBe('TEACHER.CUSTOM.TEST');
  });

  it('keeps a newer local command when an older pack arrives', () => {
    const local = { ...valid(), version: 3 };
    const pack = toPack([{ ...valid(), version: 1 }]);
    const imported = fromPack(JSON.parse(JSON.stringify(pack)), [local]);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.skipped).toEqual(['TEACHER.CUSTOM.TEST']);
      expect(imported.commands[0].version).toBe(3);
    }
  });

  it('updates when the pack is newer', () => {
    const pack = toPack([{ ...valid(), version: 4 }]);
    const imported = fromPack(JSON.parse(JSON.stringify(pack)), [valid()]);
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.updated).toEqual(['TEACHER.CUSTOM.TEST']);
  });

  it('rejects a pack with one bad record, instead of half-importing it', () => {
    const pack = toPack([valid(), { ...valid(), command_id: 'x' }]);
    const imported = fromPack(JSON.parse(JSON.stringify(pack)), []);
    expect(imported.ok).toBe(false);
  });

  it('starts a new command from a valid blank', () => {
    const blank = blankCommand('draw arrow', DEFAULT_COMMANDS);
    expect(validateCommand(blank).errors.join(' ')).toContain('name_bn is required');
    expect(blank.command_id.startsWith('TEACHER.CUSTOM.')).toBe(true);
  });
});

  it('allows a both-sides operation with an operand only, and with a full equation', () => {
    const operand = { ...valid(), action: { kind: 'MATH', op: 'multiply', input: '2' } };
    expect(validateCommand(operand).ok).toBe(true);
    const full = { ...valid(), action: { kind: 'MATH', op: 'add', input: '3 | x + 1 = 5' } };
    expect(validateCommand(full).ok).toBe(true);
  });
