/**
 * Where the teacher's commands live: a versioned book in this browser's storage.
 *
 * It is deliberately small and dependency-free so the same book can be moved to the Rust core later
 * without touching the editor or the classroom. Every write validates first, bumps the command version
 * when the content changed, and appends to an append-only change history the teacher can review.
 */

import {
  COMMAND_SCHEMA_VERSION,
  DEFAULT_COMMANDS,
  fromPack,
  toPack,
  validateCommand,
  type CommandPack,
  type CustomCommand,
} from './engine/commands';

export interface CommandChange {
  at: number;
  action: 'create' | 'update' | 'delete' | 'toggle' | 'import' | 'reset';
  command_id: string;
  version: number;
  note?: string;
}

export interface CommandBookState {
  schema: 1;
  commands: CustomCommand[];
  history: CommandChange[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'vclass.commands.v1';
const MAX_HISTORY = 200;

/** The defaults are module constants; every book gets its own copy so one teacher cannot edit another's. */
const clone = (command: CustomCommand): CustomCommand => ({
  ...command,
  aliases: { bn: [...command.aliases.bn], en: [...command.aliases.en], mixed: [...command.aliases.mixed] },
  modes: [...command.modes],
  action: { ...command.action },
});

const defaultCommands = (): CustomCommand[] => DEFAULT_COMMANDS.map(clone);

/** The browser's storage, or null when this page has none (a file:// page in some browsers, SSR, tests). */
export function browserStorage(): StorageLike | null {
  try {
    const store = globalThis.localStorage;
    if (!store) return null;
    const probe = '__vclass_probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}

/** Stable text for "did this command change?", ignoring the version number itself. */
function fingerprint(command: CustomCommand): string {
  const { version: _version, ...rest } = command;
  return JSON.stringify(rest);
}

export class CommandBook {
  private storage: StorageLike | null;
  private state: CommandBookState;
  private listeners = new Set<() => void>();

  constructor(storage: StorageLike | null = browserStorage()) {
    this.storage = storage;
    this.state = this.read();
  }

  private read(): CommandBookState {
    const blank = (): CommandBookState => ({ schema: 1, commands: defaultCommands(), history: [] });
    const raw = this.storage?.getItem(KEY);
    if (!raw) return blank();
    try {
      const parsed = JSON.parse(raw) as { commands?: unknown; history?: unknown };
      const commands: CustomCommand[] = [];
      for (const entry of Array.isArray(parsed.commands) ? parsed.commands : []) {
        const result = validateCommand(entry);
        if (result.ok && result.command) commands.push(clone(result.command));
      }
      const history: CommandChange[] = Array.isArray(parsed.history) ? (parsed.history as CommandChange[]).slice(-MAX_HISTORY) : [];
      return commands.length > 0 ? { schema: 1, commands, history } : { ...blank(), history };
    } catch {
      // A corrupted book must not cost the teacher the defaults.
      return blank();
    }
  }

  private write(): void {
    this.storage?.setItem(KEY, JSON.stringify(this.state));
    for (const listener of this.listeners) listener();
  }

  /** Called after every change, including a change adopted from the classroom file. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Takes a command that came from the classroom file at the exact version the file holds. The version is
   * not bumped, because it is the shared clock two devices compare — bumping it here would make the file
   * lose the teacher's own latest edit.
   */
  adopt(value: unknown, version: number): CustomCommand | null {
    const result = validateCommand({ ...(value as object), version });
    if (!result.ok || !result.command) return null;
    const incoming = clone({ ...result.command, version });
    const index = this.state.commands.findIndex((c) => c.command_id === incoming.command_id);
    if (index === -1) this.state.commands.push(incoming);
    else this.state.commands[index] = incoming;
    this.note({ action: 'update', command_id: incoming.command_id, version, note: 'from classroom file' });
    this.write();
    return incoming;
  }

  private note(change: Omit<CommandChange, 'at'>): void {
    this.state.history.push({ at: Date.now(), ...change });
    if (this.state.history.length > MAX_HISTORY) this.state.history = this.state.history.slice(-MAX_HISTORY);
  }

  list(): CustomCommand[] {
    return this.state.commands.map(clone);
  }

  get(id: string): CustomCommand | undefined {
    const found = this.state.commands.find((command) => command.command_id === id);
    return found ? clone(found) : undefined;
  }

  history(): CommandChange[] {
    return [...this.state.history];
  }

  /**
   * Creates or replaces a command. An edit of the content bumps the version, so an older copy in a pack
   * can never overwrite a newer local one.
   */
  upsert(value: unknown): { ok: boolean; errors: string[]; warnings: string[]; version?: number } {
    const result = validateCommand(value);
    if (!result.ok || !result.command) return { ok: false, errors: result.errors, warnings: result.warnings };

    const incoming = result.command;
    const index = this.state.commands.findIndex((command) => command.command_id === incoming.command_id);
    if (index === -1) {
      this.state.commands.push(incoming);
      this.note({ action: 'create', command_id: incoming.command_id, version: incoming.version });
    } else {
      const local = this.state.commands[index];
      const next = fingerprint(local) === fingerprint(incoming) ? { ...incoming, version: local.version } : { ...incoming, version: local.version + 1 };
      this.state.commands[index] = next;
      this.note({ action: 'update', command_id: next.command_id, version: next.version });
      this.write();
      return { ok: true, errors: [], warnings: result.warnings, version: next.version };
    }
    this.write();
    return { ok: true, errors: [], warnings: result.warnings, version: incoming.version };
  }

  remove(id: string): boolean {
    const index = this.state.commands.findIndex((command) => command.command_id === id);
    if (index === -1) return false;
    const [removed] = this.state.commands.splice(index, 1);
    this.note({ action: 'delete', command_id: id, version: removed.version });
    this.write();
    return true;
  }

  toggle(id: string, enabled?: boolean): CustomCommand | null {
    const index = this.state.commands.findIndex((command) => command.command_id === id);
    if (index === -1) return null;
    const next = { ...this.state.commands[index], enabled: enabled ?? !this.state.commands[index].enabled };
    this.state.commands[index] = next;
    this.note({ action: 'toggle', command_id: id, version: next.version, note: next.enabled ? 'enabled' : 'disabled' });
    this.write();
    return next;
  }

  /** A copy under a new id, disabled until the teacher reviews it. */
  duplicate(id: string): CustomCommand | null {
    const source = this.get(id);
    if (!source) return null;
    let candidate = `${source.command_id}_COPY`;
    let n = 2;
    while (this.get(candidate)) candidate = `${source.command_id}_COPY_${n++}`;
    const copy: CustomCommand = {
      ...source,
      command_id: candidate,
      version: 1,
      name_bn: `${source.name_bn} (কপি)`,
      name_en: `${source.name_en} (copy)`,
      aliases: { bn: [...source.aliases.bn], en: [...source.aliases.en], mixed: [...source.aliases.mixed] },
      enabled: false,
      scope: 'teacher',
    };
    this.state.commands.push(copy);
    this.note({ action: 'create', command_id: copy.command_id, version: 1, note: `duplicate of ${id}` });
    this.write();
    return copy;
  }

  exportPack(name?: string): CommandPack {
    return toPack(
      this.state.commands.filter((command) => command.scope !== 'system'),
      name ?? 'my commands',
    );
  }

  importPack(value: unknown): { ok: boolean; errors: string[]; added: string[]; updated: string[]; skipped: string[]; warnings: string[] } {
    const result = fromPack(value, this.state.commands);
    if (!result.ok) return { ok: false as const, errors: result.errors, added: [], updated: [], skipped: [], warnings: [] };
    this.state.commands = result.commands;
    this.note({
      action: 'import',
      command_id: `pack:${result.added.length}+${result.updated.length}`,
      version: COMMAND_SCHEMA_VERSION,
      note: `added ${result.added.length}, updated ${result.updated.length}, kept ${result.skipped.length}`,
    });
    this.write();
    return { ...result, errors: [] as string[] };
  }

  /** Puts the four shipped commands back, leaving the teacher's own commands alone. */
  resetDefaults(): CustomCommand[] {
    const mine = this.state.commands.filter((command) => command.scope !== 'system');
    this.state.commands = [...defaultCommands(), ...mine];
    this.note({ action: 'reset', command_id: 'system', version: COMMAND_SCHEMA_VERSION, note: 'defaults restored' });
    this.write();
    return this.state.commands;
  }

  /** Only for tests: wipe the stored book. */
  clear(): void {
    this.storage?.removeItem(KEY);
    this.state = { schema: 1, commands: defaultCommands(), history: [] };
  }
}
