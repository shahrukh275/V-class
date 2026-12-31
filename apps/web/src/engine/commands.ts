/**
 * Teacher-defined voice commands.
 *
 * A teacher writes an alias ("সংখ্যারেখা আঁকো", "draw a number line") and picks one action from an
 * allow-list. Nothing in a command is executable: the record names an action this file knows how to
 * turn into a classroom `Action`, and every field is validated before it is stored or run. That is the
 * whole safety model — a command pack downloaded from the internet can only ever describe these actions.
 */

import { normaliseUtterance } from './intent';
import { runMath } from './math';
import { plotFunction } from './math/plot';
import type { ScienceOp } from './science';
import type { Action, Lang, ShapeKind } from './types';

export const COMMAND_SCHEMA_VERSION = 1;

export type MathOp = Extract<Action, { kind: 'MATH' }>['op'];
export type MoveDirection = Extract<Action, { kind: 'MOVE' }>['direction'];

/** Every action a custom command may name. Keep in step with `commandToAction`. */
export type CommandActionSpec =
  | { kind: 'WRITING_START' }
  | { kind: 'WRITING_PAUSE' }
  | { kind: 'WRITING_RESUME' }
  | { kind: 'WRITING_STOP' }
  | { kind: 'UNDO' }
  | { kind: 'REDO' }
  | { kind: 'ERASE_LAST_LINE' }
  | { kind: 'ERASE_REFERENCED'; query: string }
  | { kind: 'POINT'; query: string }
  | { kind: 'DRAW'; shape: ShapeKind; label: string }
  | { kind: 'PLOT'; input: string }
  | { kind: 'MOVE'; direction: MoveDirection }
  | { kind: 'SET_LANG'; lang: Lang }
  | { kind: 'SET_DICTATION'; on: boolean }
  | { kind: 'MATH'; op: MathOp; input: string | null }
  | { kind: 'SCIENCE'; op: ScienceOp; input: string }
  | { kind: 'TEACH'; text: string };

export type CommandMode = 'COMMAND' | 'DEMONSTRATION' | 'DICTATION';
export type CommandScope = 'system' | 'teacher' | 'classroom' | 'institution' | 'subject';

export interface CustomCommand {
  command_id: string;
  version: number;
  name_bn: string;
  name_en: string;
  aliases: { bn: string[]; en: string[]; mixed: string[] };
  action: CommandActionSpec;
  modes: CommandMode[];
  required_role: 'teacher';
  destructive: boolean;
  needs_confirmation: boolean;
  enabled: boolean;
  scope: CommandScope;
  schema_version: number;
}

export const SHAPES: ShapeKind[] = ['line', 'arrow', 'rect', 'circle', 'triangle', 'numberline', 'protractor', 'ruler'];
export const DIRECTIONS: MoveDirection[] = [
  'left',
  'right',
  'up',
  'down',
  'front',
  'back',
  'center',
  'reset',
  'board',
  'students',
];
export const MATH_OPS: MathOp[] = [
  'solve',
  'simplify',
  'expand',
  'factor',
  'evaluate',
  'mean',
  'median',
  'mode',
  'gcd',
  'lcm',
  'percent',
  'add',
  'subtract',
  'multiply',
  'divide',
  'square',
];
const BOTH_SIDES_OPS = new Set<string>(['add', 'subtract', 'multiply', 'divide', 'square']);
export const MODES: CommandMode[] = ['COMMAND', 'DEMONSTRATION', 'DICTATION'];
export const SCOPES: CommandScope[] = ['system', 'teacher', 'classroom', 'institution', 'subject'];

const ALIAS_LANES = ['bn', 'en', 'mixed'] as const;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/;
const MAX_ALIASES = 40;
const MAX_INPUT = 200;

export interface CommandValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  command: CustomCommand | null;
}

const asText = (value: unknown, limit: number): string | null =>
  typeof value === 'string' ? value.trim().slice(0, limit) : null;

function aliasList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    const alias = asText(item, 120);
    if (alias === null) return null;
    if (alias) out.push(alias);
  }
  return out;
}

function validateAction(value: unknown, errors: string[], warnings: string[]): CommandActionSpec | null {
  if (!value || typeof value !== 'object') {
    errors.push('action must be an object with a "kind"');
    return null;
  }
  const raw = value as Record<string, unknown>;
  const kind = raw.kind;
  const plain = [
    'WRITING_START',
    'WRITING_PAUSE',
    'WRITING_RESUME',
    'WRITING_STOP',
    'UNDO',
    'REDO',
    'ERASE_LAST_LINE',
  ];
  if (typeof kind === 'string' && plain.includes(kind)) return { kind } as CommandActionSpec;

  switch (kind) {
    case 'ERASE_REFERENCED':
    case 'POINT': {
      const query = asText(raw.query, 160);
      if (query === null) {
        errors.push(`${kind} needs a "query" (what to look for)`);
        return null;
      }
      return { kind, query };
    }
    case 'DRAW': {
      if (typeof raw.shape !== 'string' || !SHAPES.includes(raw.shape as ShapeKind)) {
        errors.push(`DRAW needs a shape: ${SHAPES.join(', ')}`);
        return null;
      }
      const label = asText(raw.label, 60);
      if (label === null || !label) {
        errors.push('DRAW needs a label so the teacher can talk about the figure later');
        return null;
      }
      return { kind: 'DRAW', shape: raw.shape as ShapeKind, label };
    }
    case 'PLOT': {
      const input = asText(raw.input, MAX_INPUT);
      if (!input) {
        errors.push('PLOT needs the expression to graph, e.g. x^2 - 4');
        return null;
      }
      const probe = plotFunction(input);
      if (!probe.ok) {
        errors.push(`PLOT input "${input}" cannot be graphed: ${probe.error}`);
        return null;
      }
      return { kind: 'PLOT', input };
    }
    case 'MOVE': {
      if (typeof raw.direction !== 'string' || !DIRECTIONS.includes(raw.direction as MoveDirection)) {
        errors.push(`MOVE needs a direction: ${DIRECTIONS.join(', ')}`);
        return null;
      }
      return { kind: 'MOVE', direction: raw.direction as MoveDirection };
    }
    case 'SET_LANG': {
      if (raw.lang !== 'bn' && raw.lang !== 'en' && raw.lang !== 'mixed') {
        errors.push('SET_LANG needs lang: bn, en or mixed');
        return null;
      }
      return { kind: 'SET_LANG', lang: raw.lang };
    }
    case 'SET_DICTATION': {
      if (typeof raw.on !== 'boolean') {
        errors.push('SET_DICTATION needs on: true or false');
        return null;
      }
      return { kind: 'SET_DICTATION', on: raw.on };
    }
    case 'MATH': {
      if (typeof raw.op !== 'string' || !MATH_OPS.includes(raw.op as MathOp)) {
        errors.push(`MATH needs an operation: ${MATH_OPS.join(', ')}`);
        return null;
      }
      let input: string | null = null;
      if (raw.input !== null && raw.input !== undefined && raw.input !== '') {
        input = asText(raw.input, MAX_INPUT);
        if (input === null) {
          errors.push('MATH input must be text');
          return null;
        }
        const operandOnly = BOTH_SIDES_OPS.has(raw.op) && !input.includes('=');
        if (!operandOnly) {
          const probe = runMath(raw.op as MathOp, input, raw.op === 'evaluate' ? 1 : undefined);
          if (!probe.ok) {
            errors.push(`MATH input "${input}" cannot be read by the engine: ${probe.error}`);
            return null;
          }
        }
      } else if (!BOTH_SIDES_OPS.has(raw.op)) {
        warnings.push('MATH without input works on the last equation on the board');
      }
      return { kind: 'MATH', op: raw.op as MathOp, input };
    }
    case 'SCIENCE': {
      if (raw.op !== 'physics' && raw.op !== 'balance' && raw.op !== 'define' && raw.op !== 'molar' && raw.op !== 'higher' && raw.op !== 'chem') {
        errors.push('SCIENCE needs an operation: physics, balance, define, molar, higher or chem');
        return null;
      }
      const input = asText(raw.input, MAX_INPUT);
      if (!input) {
        errors.push('SCIENCE needs the sentence to solve, e.g. "F বের করো m=5 a=2"');
        return null;
      }
      return { kind: 'SCIENCE', op: raw.op, input };
    }
    case 'TEACH': {
      const text = asText(raw.text, MAX_INPUT);
      if (text === null || !text) {
        errors.push('TEACH needs the sentence the class should see');
        return null;
      }
      return { kind: 'TEACH', text };
    }
    default:
      errors.push(`unknown action kind: ${String(kind)}`);
      return null;
  }
}

/** Validates a stored or imported record. Never throws; a bad record is reported, not run. */
export function validateCommand(value: unknown): CommandValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (): CommandValidation => ({ ok: false, errors, warnings, command: null });

  if (!value || typeof value !== 'object') {
    errors.push('a command must be an object');
    return fail();
  }
  const raw = value as Record<string, unknown>;

  const command_id = asText(raw.command_id, 64) ?? '';
  if (!ID_PATTERN.test(command_id)) {
    errors.push('command_id must be 3-64 characters of A-Z, a-z, 0-9, dot, dash or underscore');
  }
  const version = typeof raw.version === 'number' && Number.isInteger(raw.version) ? raw.version : NaN;
  if (!Number.isInteger(version) || version < 1) errors.push('version must be an integer of at least 1');

  const schemaVersion = raw.schema_version;
  if (schemaVersion !== COMMAND_SCHEMA_VERSION) {
    errors.push(`schema_version must be ${COMMAND_SCHEMA_VERSION}`);
  }

  const name_bn = asText(raw.name_bn, 80) ?? '';
  const name_en = asText(raw.name_en, 80) ?? '';
  if (!name_bn) errors.push('name_bn is required');
  if (!name_en) errors.push('name_en is required');

  const aliasesRaw = raw.aliases;
  const aliases = { bn: [] as string[], en: [] as string[], mixed: [] as string[] };
  if (!aliasesRaw || typeof aliasesRaw !== 'object') {
    errors.push('aliases must be an object with bn, en and mixed lists');
  } else {
    for (const lane of ALIAS_LANES) {
      const list = aliasList((aliasesRaw as Record<string, unknown>)[lane]);
      if (list === null) {
        errors.push(`aliases.${lane} must be a list of strings`);
        continue;
      }
      aliases[lane] = list;
    }
  }

  const total = aliases.bn.length + aliases.en.length + aliases.mixed.length;
  if (total === 0) errors.push('a command needs at least one alias');
  if (total > MAX_ALIASES) errors.push(`a command may have at most ${MAX_ALIASES} aliases`);

  const seen = new Map<string, string>();
  for (const lane of ALIAS_LANES) {
    for (const alias of aliases[lane]) {
      if (alias.length < 2) {
        errors.push(`alias "${alias}" is too short — one letter would fire on ordinary speech`);
        continue;
      }
      const key = normaliseUtterance(alias);
      const previous = seen.get(key);
      if (previous) warnings.push(`"${alias}" duplicates "${previous}" in this command`);
      else seen.set(key, alias);
    }
  }

  const action = validateAction(raw.action, errors, warnings);

  const modesRaw = Array.isArray(raw.modes) ? raw.modes : [];
  const modes = modesRaw.filter((m): m is CommandMode => typeof m === 'string' && MODES.includes(m as CommandMode));
  if (modes.length === 0) errors.push(`modes must list at least one of ${MODES.join(', ')}`);
  if (modes.length !== modesRaw.length) errors.push(`modes may only contain ${MODES.join(', ')}`);
  if (modes.includes('DICTATION')) {
    warnings.push('a DICTATION command runs while everything is written to the board — check the alias is unmistakable');
  }

  if (raw.required_role !== 'teacher') errors.push('required_role must be "teacher" — students never run commands');

  const destructive = raw.destructive === true;
  let needs_confirmation = raw.needs_confirmation === true;
  if (destructive && !needs_confirmation) {
    needs_confirmation = true;
    warnings.push('a destructive command always asks for confirmation first');
  }
  if (typeof raw.destructive !== 'boolean') errors.push('destructive must be true or false');
  if (typeof raw.needs_confirmation !== 'boolean') errors.push('needs_confirmation must be true or false');

  if (typeof raw.enabled !== 'boolean') errors.push('enabled must be true or false');

  const scope = raw.scope;
  if (typeof scope !== 'string' || !SCOPES.includes(scope as CommandScope)) {
    errors.push(`scope must be one of ${SCOPES.join(', ')}`);
  }

  if (errors.length > 0 || !action) return fail();

  return {
    ok: true,
    errors,
    warnings,
    command: {
      command_id,
      version,
      name_bn,
      name_en,
      aliases,
      action,
      modes,
      required_role: 'teacher',
      destructive,
      needs_confirmation,
      enabled: raw.enabled as boolean,
      scope: scope as CommandScope,
      schema_version: COMMAND_SCHEMA_VERSION,
    },
  };
}

/** What the classroom would do. Every branch maps to an action the engine already implements. */
export function commandToAction(spec: CommandActionSpec): Action {
  switch (spec.kind) {
    case 'ERASE_REFERENCED':
      return { kind: 'ERASE_REFERENCED', query: spec.query };
    case 'POINT':
      return { kind: 'POINT', query: spec.query };
    case 'DRAW':
      return { kind: 'DRAW', shape: spec.shape, label: spec.label };
    case 'PLOT':
      return { kind: 'PLOT', input: spec.input };
    case 'MOVE':
      return { kind: 'MOVE', direction: spec.direction };
    case 'SET_LANG':
      return { kind: 'SET_LANG', lang: spec.lang };
    case 'SET_DICTATION':
      return { kind: 'SET_DICTATION', on: spec.on };
    case 'MATH':
      return { kind: 'MATH', op: spec.op, input: spec.input };
    case 'SCIENCE':
      return { kind: 'SCIENCE', op: spec.op, input: spec.input };
    case 'TEACH':
      return { kind: 'TEACH', text: spec.text };
    default:
      return { kind: spec.kind };
  }
}

/** A short sentence for the teacher's panel, in the UI language. */
export function describeAction(spec: CommandActionSpec, lang: Lang = 'bn'): string {
  const bn = lang !== 'en';
  switch (spec.kind) {
    case 'DRAW':
      return bn ? `${spec.label} আঁকবে (${spec.shape})` : `draws ${spec.label} (${spec.shape})`;
    case 'PLOT':
      return bn ? `${spec.input} এর গ্রাফ আঁকবে` : `graphs ${spec.input}`;
    case 'POINT':
      return bn ? `"${spec.query || 'সর্বশেষ'}" দেখাবে` : `points at "${spec.query || 'the newest object'}"`;
    case 'ERASE_REFERENCED':
      return bn ? `"${spec.query}" মুছে ফেলবে (আগে জিজ্ঞেস করবে)` : `erases "${spec.query}" (asks first)`;
    case 'MOVE':
      return bn ? `শিক্ষক ${spec.direction} যাবে` : `avatar moves ${spec.direction}`;
    case 'SET_LANG':
      return bn ? `লেখার ভাষা ${spec.lang}` : `writing language becomes ${spec.lang}`;
    case 'SET_DICTATION':
      return bn ? (spec.on ? 'সব বলা বোর্ডে লেখা হবে' : 'শুধু নির্দিষ্ট লেখা বোর্ডে যাবে') : spec.on ? 'everything said is written' : 'only explicit writing reaches the board';
    case 'MATH':
      return bn ? `${spec.op}${spec.input ? ` (${spec.input})` : ''} চালাবে` : `runs ${spec.op}${spec.input ? ` on ${spec.input}` : ''}`;
    case 'SCIENCE':
      return bn ? `${spec.op} বোর্ডে সমাধান করবে (${spec.input})` : `solves ${spec.op} on the board (${spec.input})`;
    case 'TEACH':
      return bn ? `ক্লাসকে বলবে: "${spec.text}"` : `tells the class: "${spec.text}"`;
    default:
      return spec.kind;
  }
}

/* ------------------------------------------------------------------ matching */

export type CommandMatch =
  | { kind: 'match'; command: CustomCommand; score: number; alias: string }
  | { kind: 'ambiguous'; candidates: CustomCommand[]; score: number }
  | { kind: 'none' };

const tokens = (text: string): string[] => text.split(' ').filter(Boolean);

function scoreAlias(text: string, alias: string): number {
  if (!alias || !text) return 0;
  if (text === alias) return 1;
  const padded = ` ${text} `;
  if (padded.includes(` ${alias} `)) return 0.9;
  if (text.length >= 3 && alias.startsWith(text) && text.includes(' ') === false && alias.split(' ').length > 1) {
    return 0.75;
  }
  const a = new Set(tokens(text));
  const b = new Set(tokens(alias));
  let shared = 0;
  for (const token of b) if (a.has(token)) shared += 1;
  if (shared === 0) return 0;
  const jaccard = shared / (a.size + b.size - shared);
  return jaccard >= 0.6 ? jaccard * 0.7 : 0;
}

/**
 * One utterance against the teacher's book. A tie is reported as ambiguous, never resolved by guesswork:
 * the teacher is asked which command they meant.
 */
export function matchCommands(text: string, commands: CustomCommand[]): CommandMatch {
  const spoken = normaliseUtterance(text);
  if (!spoken) return { kind: 'none' };

  const scored: { command: CustomCommand; score: number; alias: string }[] = [];
  for (const command of commands) {
    if (!command.enabled) continue;
    let best = 0;
    let bestAlias = '';
    for (const lane of ALIAS_LANES) {
      for (const alias of command.aliases[lane]) {
        const score = scoreAlias(spoken, normaliseUtterance(alias));
        if (score > best) {
          best = score;
          bestAlias = alias;
        }
      }
    }
    if (best >= 0.6) scored.push({ command, score: best, alias: bestAlias });
  }

  if (scored.length === 0) return { kind: 'none' };
  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const rival = scored[1];
  if (rival && rival.score >= 0.6 && top.score - rival.score < 0.05) {
    return {
      kind: 'ambiguous',
      candidates: scored.filter((entry) => top.score - entry.score < 0.05).map((entry) => entry.command),
      score: top.score,
    };
  }
  return { kind: 'match', command: top.command, score: top.score, alias: top.alias };
}

/* ------------------------------------------------------------------ factory and defaults */

const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24) || 'command';

/** A blank, valid command ready for the teacher to fill in. */
export function blankCommand(name = 'new command', existing: CustomCommand[] = []): CustomCommand {
  let id = `TEACHER.CUSTOM.${slug(name).toUpperCase()}`;
  let n = 2;
  const taken = new Set(existing.map((c) => c.command_id));
  while (taken.has(id)) id = `TEACHER.CUSTOM.${slug(name).toUpperCase()}_${n++}`;
  return {
    command_id: id,
    version: 1,
    name_bn: '',
    name_en: name,
    aliases: { bn: [], en: [], mixed: [] },
    action: { kind: 'WRITING_START' },
    modes: ['COMMAND'],
    required_role: 'teacher',
    destructive: false,
    needs_confirmation: false,
    enabled: true,
    scope: 'teacher',
    schema_version: COMMAND_SCHEMA_VERSION,
  };
}

/** Four commands that show each action family, including the two the built-in phrases lack. */
export const DEFAULT_COMMANDS: CustomCommand[] = [
  {
    command_id: 'SYSTEM.DRAW.NUMBER_LINE',
    version: 1,
    name_bn: 'সংখ্যারেখা আঁকো',
    name_en: 'Draw a number line',
    aliases: {
      bn: ['সংখ্যারেখা আঁকো', 'সংখ্যা রেখা আঁকো'],
      en: ['draw a number line', 'draw the number line'],
      mixed: ['number line টা আঁকো'],
    },
    // the label matters: this is the handle the teacher can point at or erase later
    action: { kind: 'DRAW', shape: 'numberline', label: 'number line' },
    modes: ['COMMAND', 'DEMONSTRATION'],
    required_role: 'teacher',
    destructive: false,
    needs_confirmation: false,
    enabled: true,
    scope: 'system',
    schema_version: COMMAND_SCHEMA_VERSION,
  },
  {
    command_id: 'SYSTEM.MATH.OPEN_BRACKETS',
    version: 1,
    name_bn: 'ব্র্যাকেট খুলে দাও',
    name_en: 'Open the brackets',
    aliases: {
      bn: ['ব্র্যাকেট খুলে দাও', 'বন্ধনী খুলে দাও'],
      en: ['open the brackets', 'expand the brackets'],
      mixed: ['bracket খুলে দাও'],
    },
    // no input: the engine expands whatever equation is on the board
    action: { kind: 'MATH', op: 'expand', input: null },
    modes: ['COMMAND', 'DEMONSTRATION'],
    required_role: 'teacher',
    destructive: false,
    needs_confirmation: false,
    enabled: true,
    scope: 'system',
    schema_version: COMMAND_SCHEMA_VERSION,
  },
  {
    command_id: 'SYSTEM.BOARD.ERASE_FORMULA',
    version: 1,
    name_bn: 'সূত্রটা মুছে দাও',
    name_en: 'Erase the formula',
    aliases: {
      bn: ['সূত্রটা মুছে দাও', 'সূত্র মুছে দাও'],
      en: ['erase the formula', 'remove the formula'],
      mixed: ['formula টা মুছে দাও'],
    },
    action: { kind: 'ERASE_REFERENCED', query: 'সূত্র' },
    modes: ['COMMAND'],
    required_role: 'teacher',
    destructive: true,
    needs_confirmation: true,
    enabled: true,
    scope: 'system',
    schema_version: COMMAND_SCHEMA_VERSION,
  },
  {
    command_id: 'SYSTEM.AVATAR.STEP_BACK',
    version: 1,
    name_bn: 'এক কদম পিছিয়ে যাও',
    name_en: 'One step back',
    aliases: {
      bn: ['এক কদম পিছিয়ে যাও', 'এক কদম পিছনে যাও'],
      en: ['one step back', 'take a step back'],
      mixed: ['step back করো'],
    },
    action: { kind: 'MOVE', direction: 'back' },
    modes: ['COMMAND'],
    required_role: 'teacher',
    destructive: false,
    needs_confirmation: false,
    enabled: true,
    scope: 'system',
    schema_version: COMMAND_SCHEMA_VERSION,
  },
];

/* ------------------------------------------------------------------ packs */

export interface CommandPack {
  pack_id: string;
  pack_version: number;
  name: string;
  schema_version: number;
  exported_at: string;
  commands: CustomCommand[];
}

export function toPack(commands: CustomCommand[], name = 'my commands', pack_version = 1): CommandPack {
  return {
    pack_id: `pack.${slug(name)}`,
    pack_version,
    name,
    schema_version: COMMAND_SCHEMA_VERSION,
    exported_at: new Date().toISOString(),
    commands,
  };
}

export type PackImport =
  | { ok: true; commands: CustomCommand[]; added: string[]; updated: string[]; skipped: string[]; warnings: string[] }
  | { ok: false; errors: string[] };

/**
 * Merges an imported pack into the teacher's book. A local command is never overwritten by an older or
 * equal version, and a malformed record fails the whole import rather than half-applying it.
 */
export function fromPack(value: unknown, existing: CustomCommand[]): PackImport {
  if (!value || typeof value !== 'object') return { ok: false, errors: ['a pack must be an object'] };
  const raw = value as { schema_version?: unknown; commands?: unknown };
  if (raw.schema_version !== COMMAND_SCHEMA_VERSION) {
    return { ok: false, errors: [`pack schema_version must be ${COMMAND_SCHEMA_VERSION}`] };
  }
  if (!Array.isArray(raw.commands)) return { ok: false, errors: ['pack.commands must be a list'] };

  const errors: string[] = [];
  const warnings: string[] = [];
  const incoming: CustomCommand[] = [];
  raw.commands.forEach((entry, index) => {
    const result = validateCommand(entry);
    if (!result.ok || !result.command) {
      errors.push(`command ${index + 1}: ${result.errors.join('; ')}`);
      return;
    }
    warnings.push(...result.warnings.map((w) => `${result.command!.command_id}: ${w}`));
    incoming.push(result.command);
  });
  if (errors.length > 0) return { ok: false, errors };

  const byId = new Map(existing.map((command) => [command.command_id, command]));
  const added: string[] = [];
  const updated: string[] = [];
  const skipped: string[] = [];
  for (const command of incoming) {
    const local = byId.get(command.command_id);
    if (!local) {
      byId.set(command.command_id, command);
      added.push(command.command_id);
    } else if (command.version > local.version) {
      byId.set(command.command_id, { ...command, version: command.version });
      updated.push(command.command_id);
    } else {
      skipped.push(command.command_id);
    }
  }
  return { ok: true, commands: [...byId.values()], added, updated, skipped, warnings };
}
