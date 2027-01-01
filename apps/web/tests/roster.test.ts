// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CODE_LENGTH,
  buildRoster,
  claimIdentity,
  clearIdentity,
  findEntryByCode,
  loadIdentity,
  loadRoster,
  makeJoinCode,
  normaliseCode,
  parseNameList,
  rosterCsv,
  saveIdentity,
  saveRoster,
} from '../src/roster';
import { buildGradebook, classAverage, gradebookCsv } from '../src/gradebook';

const fixed = (value: number) => () => value;

describe('the class roll', () => {
  it('makes codes a person can read aloud: no 0, O, 1, I or L', () => {
    for (const value of [0, 0.1, 0.35, 0.6, 0.99]) {
      const code = makeJoinCode(fixed(value));
      expect(code).toHaveLength(CODE_LENGTH);
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]+$/);
    }
  });

  it('reads names one per line or comma separated, trimmed and capped', () => {
    expect(parseNameList(' রফিক \n\n সুমি , জবা;')).toEqual(['রফিক', 'সুমি', 'জবা']);
    expect(parseNameList('   ')).toEqual([]);
  });

  it('numbers the roll and gives every student a different code', () => {
    let step = 0;
    const random = () => [0.1, 0.2, 0.3, 0.4, 0.5, 0.6][step++ % 6];
    const { roster, refused } = buildRoster('room1', ['রফিক', 'সুমি', 'জবা'], random, 1000);
    expect(refused).toBe(false);
    expect(roster.entries.map((entry) => entry.roll)).toEqual([1, 2, 3]);
    expect(new Set(roster.entries.map((entry) => entry.code)).size).toBe(3);
  });

  it('refuses a repeated name instead of merging two students into one row', () => {
    const { refused, duplicates, roster } = buildRoster('room1', ['রফিক', 'সুমি', 'রফিক'], fixed(0.4));
    expect(refused).toBe(true);
    expect(duplicates).toEqual(['রফিক']);
    expect(roster.entries).toHaveLength(0);
  });

  it('finds a student by code, and forgives the way people type it', () => {
    const { roster } = buildRoster('room1', ['রফিক'], fixed(0.4));
    const code = roster.entries[0].code;
    expect(findEntryByCode(roster, code.toLowerCase())?.name).toBe('রফিক');
    expect(findEntryByCode(roster, ` ${code.slice(0, 3)}-${code.slice(3)} `)?.name).toBe('রফিক');
    expect(findEntryByCode(roster, 'ZZZZZZ')).toBeNull();
    expect(findEntryByCode(null, code)).toBeNull();
    expect(normaliseCode('ab-12')).toBe('AB12');
  });

  it('the roll survives a reload, and rubbish in storage is dropped', () => {
    const { roster } = buildRoster('room1', ['রফিক', 'সুমি'], fixed(0.4));
    saveRoster(roster);
    expect(loadRoster('room1')?.entries).toHaveLength(2);

    localStorage.setItem('vclass.roster.room2', '{not json');
    expect(loadRoster('room2')).toBeNull();
    localStorage.setItem('vclass.roster.room3', JSON.stringify({ room: 'room3', entries: [{ name: 'x', code: 'TOO' }] }));
    expect(loadRoster('room3')).toBeNull();
  });

  it('a student claims a card once and the device remembers it', () => {
    const { roster } = buildRoster('room1', ['রফিক'], fixed(0.4));
    const identity = claimIdentity(roster, roster.entries[0].code, 5000)!;
    expect(identity).toMatchObject({ name: 'রফিক', joinedAt: 5000 });
    saveIdentity('room1', identity);
    expect(loadIdentity('room1')?.name).toBe('রফিক');
    clearIdentity('room1');
    expect(loadIdentity('room1')).toBeNull();
    expect(claimIdentity(roster, 'WRONG1')).toBeNull();
  });

  it('prints the roll as a sheet with the codes', () => {
    const { roster } = buildRoster('room1', ['রফিক "ভাই"'], fixed(0.4));
    const csv = rosterCsv(roster);
    expect(csv.split('\n')[0]).toBe('roll,name,code');
    expect(csv).toContain('"রফিক ""ভাই"""');
  });
});

describe('the gradebook joins on the roll, not on a typed name', () => {
  const roster = buildRoster('room1', ['রফিক', 'সুমি'], fixed(0.4)).roster;

  it('gives each student their own attendance, quiz and homework picture', () => {
    const rows = buildGradebook(roster, {
      attendance: [
        { name: 'রফিক', firstAt: 1, lastAt: 1, present: true, checked: true },
        { name: 'রফিক', firstAt: 2, lastAt: 2, present: false, checked: true },
        { name: 'সুমি', firstAt: 3, lastAt: 3, present: true, checked: true },
      ],
      quizzes: [
        { studentId: roster.entries[0].id, name: 'রফিক', score: 8, of: 10, title: 'কুইজ ১' },
        { studentId: roster.entries[1].id, name: 'সুমি', score: 4, of: 10, title: 'কুইজ ১' },
      ],
      homework: { studentId: '', name: '', done: 3, of: 4 },
    });
    const rafiq = rows.find((row) => row.name === 'রফিক')!;
    const sumi = rows.find((row) => row.name === 'সুমি')!;
    expect(rafiq).toMatchObject({ present: 1, absent: 1, quizPercent: 80, quizzesTaken: 1, homeworkDone: 3, homeworkOf: 4 });
    expect(sumi).toMatchObject({ present: 1, absent: 0, quizPercent: 40 });
    expect(rafiq.overallPercent).not.toBeNull();
  });

  it('two students with the same name never share a row', () => {
    const two = buildRoster('room2', ['রফিক', 'রফিক'], fixed(0.4));
    expect(two.refused).toBe(true);
    // and a submission carrying an id lands on exactly one student
    const rows = buildGradebook(roster, {
      quizzes: [{ studentId: roster.entries[1].id, name: 'রফিক', score: 10, of: 10, title: 'কুইজ' }],
    });
    expect(rows[0].quizPercent).toBeNull();
    expect(rows[1].quizPercent).toBe(100);
  });

  it('a class with nothing scored yet is honest about it', () => {
    const rows = buildGradebook(roster);
    expect(rows.every((row) => row.overallPercent === null)).toBe(true);
    expect(classAverage(rows)).toBeNull();
  });

  it('exports a sheet with a header and one line per student', () => {
    const csv = gradebookCsv(buildGradebook(roster, { attendance: [] }));
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('roll,name,present,absent,quiz_percent,quizzes,homework_done,homework_of,overall_percent');
    expect(lines).toHaveLength(3);
  });
});

describe('the roster is mounted in the teacher panel and the student card', () => {
  it('both components exist and are wired', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    expect(fs.readFileSync('src/views/TeacherView.tsx', 'utf8')).toContain('<RosterPanel');
    const student = fs.readFileSync('src/views/StudentView.tsx', 'utf8');
    expect(student).toContain('JoinCard');
  });
});

beforeEach(() => {
  localStorage.clear();
});
