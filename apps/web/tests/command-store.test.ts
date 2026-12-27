import { describe, expect, it } from 'vitest';
import { CommandBook, type StorageLike } from '../src/command-store';
import { DEFAULT_COMMANDS, toPack, type CustomCommand } from '../src/engine/commands';

/** An in-memory stand-in for localStorage, so the book is tested without a browser. */
function memoryStorage(): StorageLike & { dump: Map<string, string> } {
  const dump = new Map<string, string>();
  return {
    dump,
    getItem: (key) => dump.get(key) ?? null,
    setItem: (key, value) => void dump.set(key, value),
    removeItem: (key) => void dump.delete(key),
  };
}

const mine = (overrides: Partial<CustomCommand> = {}): CustomCommand => ({
  ...DEFAULT_COMMANDS[0],
  command_id: 'TEACHER.CUSTOM.MINE',
  scope: 'teacher',
  name_bn: 'আমার কমান্ড',
  name_en: 'My command',
  aliases: { bn: ['আমার কমান্ড চালাও'], en: ['run my command'], mixed: [] },
  ...overrides,
});

describe('the teacher’s book of commands', () => {
  it('starts with the shipped defaults when nothing is stored', () => {
    const book = new CommandBook(memoryStorage());
    expect(book.list().map((c) => c.command_id)).toEqual(DEFAULT_COMMANDS.map((c) => c.command_id));
  });

  it('persists what the teacher writes, and survives a reload', () => {
    const storage = memoryStorage();
    const first = new CommandBook(storage);
    expect(first.upsert(mine()).ok).toBe(true);

    const second = new CommandBook(storage);
    expect(second.get('TEACHER.CUSTOM.MINE')?.name_en).toBe('My command');
  });

  it('refuses an invalid command and stores nothing', () => {
    const book = new CommandBook(memoryStorage());
    const result = book.upsert({ ...mine(), aliases: { bn: [], en: [], mixed: [] } });
    expect(result.ok).toBe(false);
    expect(book.get('TEACHER.CUSTOM.MINE')).toBeUndefined();
  });

  it('bumps the version when the content changes, and not when it does not', () => {
    const book = new CommandBook(memoryStorage());
    book.upsert(mine());
    const same = book.upsert(mine());
    expect(same.version).toBe(1);
    const changed = book.upsert(mine({ name_en: 'My renamed command' }));
    expect(changed.version).toBe(2);
    expect(book.get('TEACHER.CUSTOM.MINE')?.version).toBe(2);
  });

  it('keeps an append-only change history', () => {
    const book = new CommandBook(memoryStorage());
    book.upsert(mine());
    book.toggle('TEACHER.CUSTOM.MINE', false);
    book.remove('TEACHER.CUSTOM.MINE');
    expect(book.history().map((entry) => entry.action)).toEqual(['create', 'toggle', 'delete']);
  });

  it('disables a command without deleting it', () => {
    const book = new CommandBook(memoryStorage());
    book.upsert(mine());
    const toggled = book.toggle('TEACHER.CUSTOM.MINE', false);
    expect(toggled?.enabled).toBe(false);
    expect(book.get('TEACHER.CUSTOM.MINE')).toBeDefined();
  });

  it('duplicates under a new id, disabled until reviewed', () => {
    const book = new CommandBook(memoryStorage());
    book.upsert(mine());
    const copy = book.duplicate('TEACHER.CUSTOM.MINE');
    expect(copy?.command_id).toBe('TEACHER.CUSTOM.MINE_COPY');
    expect(copy?.enabled).toBe(false);
    expect(book.get('TEACHER.CUSTOM.MINE')?.enabled).not.toBe(false);
  });

  it('exports only the teacher’s own commands, and imports them back', () => {
    const source = new CommandBook(memoryStorage());
    source.upsert(mine());
    const pack = source.exportPack('class 8');

    const target = new CommandBook(memoryStorage());
    const imported = target.importPack(JSON.parse(JSON.stringify(pack)));
    expect(imported.ok).toBe(true);
    expect(imported.added).toEqual(['TEACHER.CUSTOM.MINE']);
    expect(target.get('TEACHER.CUSTOM.MINE')?.name_bn).toBe('আমার কমান্ড');
  });

  it('never lets an older pack overwrite newer local work', () => {
    const book = new CommandBook(memoryStorage());
    book.upsert(mine());
    book.upsert(mine({ name_en: 'newer' })); // version 2
    const stale = toPack([{ ...mine(), version: 1, name_en: 'older' }]);
    const result = book.importPack(JSON.parse(JSON.stringify(stale)));
    expect(result.ok).toBe(true);
    expect(result.skipped).toEqual(['TEACHER.CUSTOM.MINE']);
    expect(book.get('TEACHER.CUSTOM.MINE')?.name_en).toBe('newer');
  });

  it('restores the defaults without touching the teacher’s own commands', () => {
    const book = new CommandBook(memoryStorage());
    book.upsert(mine());
    book.remove('SYSTEM.DRAW.NUMBER_LINE');
    book.resetDefaults();
    expect(book.get('SYSTEM.DRAW.NUMBER_LINE')).toBeDefined();
    expect(book.get('TEACHER.CUSTOM.MINE')).toBeDefined();
  });

  it('falls back to the defaults when the stored book is corrupt', () => {
    const storage = memoryStorage();
    storage.setItem('vclass.commands.v1', '{not json');
    const book = new CommandBook(storage);
    expect(book.list().length).toBe(DEFAULT_COMMANDS.length);
  });

  it('works with no storage at all (a locked-down browser)', () => {
    const book = new CommandBook(null);
    expect(book.upsert(mine()).ok).toBe(true);
    expect(book.get('TEACHER.CUSTOM.MINE')).toBeDefined();
  });
});
