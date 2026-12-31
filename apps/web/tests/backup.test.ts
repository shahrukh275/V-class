import { describe, expect, it } from 'vitest';
import { parseBackup } from '../src/persist';

const snapshot = { objects: [], lang: 'bn', avatar: {}, writing: {} };

describe('the all-lesson backup', () => {
  it('reads a complete backup and keeps every valid lesson', () => {
    const parsed = parseBackup({
      app: 'v-class',
      version: 1,
      exportedAt: 1,
      sessions: [
        { id: 'one', title: 'First', updatedAt: 10, snapshot },
        { id: 'two', title: 'Second', updatedAt: 20, snapshot, subject: 'Maths' },
      ],
    });
    expect(parsed.sessions.map((s) => s.id)).toEqual(['one', 'two']);
    expect(parsed.sessions[1].subject).toBe('Maths');
    expect(parsed.skipped).toBe(0);
  });

  it('skips a resume slot, a missing snapshot and a wrong id instead of failing the file', () => {
    const parsed = parseBackup({
      app: 'v-class',
      version: 1,
      exportedAt: 1,
      sessions: [
        { id: '__resume', title: 'draft', updatedAt: 1, snapshot },
        { id: 'bad', title: 'no snapshot' },
        { id: '', title: 'empty id', updatedAt: 1, snapshot },
        { id: 'good', title: 'Good', updatedAt: 1, snapshot },
      ],
    });
    expect(parsed.sessions.map((s) => s.id)).toEqual(['good']);
    expect(parsed.skipped).toBe(3);
  });

  it('refuses a file that is not a V-Class backup', () => {
    expect(() => parseBackup({ app: 'other', version: 1, sessions: [] })).toThrow('not a V-Class backup');
    expect(() => parseBackup({ app: 'v-class', version: 2, sessions: [] })).toThrow('not a V-Class backup');
    expect(() => parseBackup(null)).toThrow('not a V-Class backup');
  });
});
