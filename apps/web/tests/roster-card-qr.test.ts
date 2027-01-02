import { describe, expect, it } from 'vitest';
import { parseShareTarget } from '../src/engine/scan';
import { buildRoster, rosterCardLink } from '../src/roster';

const base = 'https://school.example/?room=s_a_1b2c3d4e#s=0123456789abcdef';
const { roster } = buildRoster('s_a_1b2c3d4e', ['রিমা', 'Rafiq']);

describe('a student card joins the class and names the child (ADR-129)', () => {
  it('carries the room, the share id and the code, and survives the rebuild', () => {
    const entry = roster.entries[0]!;
    const link = rosterCardLink(base, entry.code);
    expect(link).toBeTruthy();
    const target = parseShareTarget(link!);
    expect(target).toMatchObject({ room: 's_a_1b2c3d4e', share: '0123456789abcdef', code: entry.code });
    // the code rides the query, the share id stays in the fragment
    expect(target!.url).toContain(`code=${entry.code}`);
    expect(new URL(target!.url).search).not.toContain('0123456789abcdef');
  });

  it('refuses a card whose code is not a join code, rather than passing it on', () => {
    expect(rosterCardLink(base, 'abc')).toBeNull();
    expect(rosterCardLink(base, 'ABCDE0')).toBeNull(); // 0 is not in the roll alphabet
    expect(rosterCardLink('javascript:alert(1)', 'ABCDEF')).toBeNull();
    const forged = parseShareTarget(`https://school.example/?room=s_a_1b2c3d4e&code=bad#s=0123456789abcdef`);
    expect(forged?.code).toBeUndefined();
  });

  it('gives every child a different code, so two cards never name the same student', () => {
    const codes = roster.entries.map((entry) => entry.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });
});
