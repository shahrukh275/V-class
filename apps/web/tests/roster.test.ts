// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  removeFromRoster,
  rosterCardLink,
  rotateEveryRosterCode,
  cleanRotateReason,
  MAX_ROTATE_REASON,
  rosterCsv,
  rotateRosterCode,
  saveIdentity,
  saveRoster,
  type Roster,
} from '../src/roster';
import { buildGradebook, classAverage, gradebookCsv } from '../src/gradebook';
import { lastShareLink, rememberShareLink } from '../src/share';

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
  sessionStorage.clear();
});

describe('the gateway roll (ADR-117)', () => {
  it('publishes the roll with the teacher token and stores the codes the gateway minted', async () => {
    const rosterModule = await import('../src/roster');
    const calls: { url: string; body: unknown; headers: Record<string, string> }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo, init?: RequestInit) => {
      calls.push({ url: String(input), body: init?.body, headers: (init?.headers ?? {}) as Record<string, string> });
      return new Response(
        JSON.stringify({ ok: true, entries: [{ id: 'st_1', name: 'রফিক', code: 'ABC234', roll: 1 }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    sessionStorage.setItem('vclass-token', 'teacher-a');
    localStorage.setItem('vclass.relay', JSON.stringify({ base: 'https://school.example', room: 's_a_room1' }));

    const published = await rosterModule.publishRosterToGateway(['রফিক']);
    expect(calls[0].url).toBe('https://school.example/api/gateway/roster/s_a_room1');
    expect(calls[0].headers['x-vclass-token']).toBe('teacher-a');
    expect(published?.entries[0].code).toBe('ABC234');
    expect(rosterModule.loadRoster('s_a_room1')?.entries[0].name).toBe('রফিক');
    vi.unstubAllGlobals();
  });

  it('a refused roll reports the duplicate name', async () => {
    const rosterModule = await import('../src/roster');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: 'the same name is on the roll twice', duplicates: ['রফিক'] }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    localStorage.setItem('vclass.relay', JSON.stringify({ base: 'https://school.example', room: 's_a_room2' }));
    await expect(rosterModule.publishRosterToGateway(['রফিক', 'রফিক'])).rejects.toThrow(/রফিক/);
    vi.unstubAllGlobals();
  });

  it('a join answers the name and the token, and the check-in carries that token', async () => {
    const rosterModule = await import('../src/roster');
    const attendance = await import('../src/attendance');
    const seen: Record<string, string>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo, init?: RequestInit) => {
        seen.push((init?.headers ?? {}) as Record<string, string>);
        if (String(input).endsWith('/join')) {
          return new Response(JSON.stringify({ studentId: 'st_1', name: 'রফিক', token: 'tok-1' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ ok: true, name: 'রফিক', present: 1, seen: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );
    localStorage.setItem('vclass.relay', JSON.stringify({ base: 'https://school.example', room: 's_a_room3' }));

    const identity = await rosterModule.joinViaGateway('abc-234');
    expect(identity).toMatchObject({ id: 'st_1', name: 'রফিক', token: 'tok-1' });
    rosterModule.saveIdentity('s_a_room3', identity!);
    expect(rosterModule.studentToken('s_a_room3')).toBe('tok-1');

    await attendance.checkIn('রফিক');
    expect(seen[1]['x-vclass-student']).toBe('tok-1');
    vi.unstubAllGlobals();
  });
});

describe('the gradebook panel (ADR-118)', () => {
  it('turns the class mark sheet into the roll rows', async () => {
    const { gradebookInputFromMarks, buildGradebook } = await import('../src/gradebook');
    const roster = buildRoster('room1', ['রফিক', 'সুমি'], fixed(0.4)).roster;
    const input = gradebookInputFromMarks({
      room: 'room1',
      rubric: { quizWeight: 60, homeworkWeight: 40, passPercent: 40 },
      quiz: { title: 'কুইজ ১', questions: 10 },
      homework: { of: 4 },
      class: { students: 2, present: 1 },
      rows: [
        {
          student: 'রফিক',
          roll: 'present',
          quiz: { answered: 10, correct: 8, of: 10, percent: 80 },
          homework: { handedIn: 3, ticked: 2, of: 4, percent: 75 },
          total: 78,
          pass: true,
        },
        {
          student: 'সুমি',
          roll: 'absent',
          quiz: { answered: 10, correct: 4, of: 10, percent: 40 },
          homework: { handedIn: 1, ticked: 1, of: 4, percent: 25 },
          total: 34,
          pass: false,
        },
      ],
    });
    const rows = buildGradebook(roster, input);
    expect(rows[0]).toMatchObject({ name: 'রফিক', present: 1, absent: 0, quizPercent: 80, homeworkDone: 3 });
    expect(rows[1]).toMatchObject({ name: 'সুমি', present: 0, absent: 1, quizPercent: 40 });
  });

  it('an unknown roll state is not counted as absent', async () => {
    const { gradebookInputFromMarks } = await import('../src/gradebook');
    const input = gradebookInputFromMarks({
      room: 'r',
      rubric: { quizWeight: 50, homeworkWeight: 50, passPercent: 40 },
      quiz: { title: 'q', questions: 1 },
      homework: { of: 0 },
      class: { students: 1, present: 0 },
      rows: [
        {
          student: 'রফিক',
          roll: 'unknown',
          quiz: { answered: 0, correct: 0, of: 1, percent: null },
          homework: { handedIn: 0, ticked: 0, of: 0, percent: null },
          total: null,
          pass: false,
        },
      ],
    });
    expect(input.attendance).toHaveLength(0);
    expect(input.quizzes).toHaveLength(0);
  });

  it('the panel is mounted in the teacher view and offers a CSV', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    expect(fs.readFileSync('src/views/TeacherView.tsx', 'utf8')).toContain('<GradebookPanel');
    const panel = fs.readFileSync('src/components/GradebookPanel.tsx', 'utf8');
    expect(panel).toContain('gradebookCsv');
    expect(panel).toContain('classAverage');
  });
});

describe('a roll that is edited keeps the codes of the children who stay', () => {
  it('removing one name leaves every other code alone', () => {
    const built = buildRoster('r', ['রহিম', 'করিম', 'জবা']);
    const trimmed = removeFromRoster(built.roster, 'করিম');
    expect(trimmed.entries.map((entry) => entry.name)).toEqual(['রহিম', 'জবা']);
    expect(trimmed.entries[0].code).toBe(built.roster.entries[0].code);
    expect(trimmed.entries[1].code).toBe(built.roster.entries[2].code);
    // the source roll is untouched: the panel replaces it, never mutates it
    expect(built.roster.entries).toHaveLength(3);
  });

  it('a reissue asks the server and swaps only that code', async () => {
    const built = buildRoster('s_a_rot', ['রহিম', 'করিম']);
    saveRoster(built.roster);
    const calls: { url: string; body: unknown }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo, init?: RequestInit) => {
      calls.push({ url: String(input), body: init?.body });
      return new Response(JSON.stringify({ ok: true, entry: { ...built.roster.entries[0], code: 'ZZZZZZ' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('vclass.relay', JSON.stringify({ base: 'https://school.example', room: 's_a_rot' }));

    const rotated = await rotateRosterCode('রহিম');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://school.example/api/gateway/roster/s_a_rot/rotate');
    expect(JSON.parse(String(calls[0].body))).toEqual({ name: 'রহিম', reason: '' });
    expect(rotated?.entries[0].code).toBe('ZZZZZZ');
    expect(rotated?.entries[1].code).toBe(built.roster.entries[1].code);
    // the browser's own copy is updated too, so a reload shows the new code
    expect(loadRoster('s_a_rot')?.entries[0].code).toBe('ZZZZZZ');
    vi.unstubAllGlobals();
  });

  it('a reissue carries the reason and the card keeps it', async () => {
    const built = buildRoster('s_a_reason', ['রহিম']);
    saveRoster(built.roster);
    const bodies: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        return new Response(
          JSON.stringify({
            ok: true,
            entry: { ...built.roster.entries[0], code: 'ZZZZZZ', rotatedAt: 1_700_000_000_000, rotateReason: 'কার্ড হারিয়ে গেছে' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );
    localStorage.setItem('vclass.relay', JSON.stringify({ base: 'https://school.example', room: 's_a_reason' }));

    const rotated = await rotateRosterCode('রহিম', '  কার্ড\nহারিয়ে গেছে  ');
    expect(bodies[0]).toEqual({ name: 'রহিম', reason: 'কার্ড হারিয়ে গেছে' });
    expect(rotated?.entries[0].rotateReason).toBe('কার্ড হারিয়ে গেছে');
    expect(rotated?.entries[0].rotatedAt).toBe(1_700_000_000_000);
    // the stored roll keeps the note, so the panel shows it after a reload without asking the server again
    expect(loadRoster('s_a_reason')?.entries[0].rotateReason).toBe('কার্ড হারিয়ে গেছে');
    vi.unstubAllGlobals();
  });

  it('a reason is flattened onto one line and capped, exactly as the servers cap it', async () => {
    expect(cleanRotateReason('a\tb\nc')).toBe('a b c');
    expect(cleanRotateReason('   ')).toBe('');
    expect([...cleanRotateReason('ক'.repeat(200))]).toHaveLength(MAX_ROTATE_REASON);
  });

  it('a refused reissue throws rather than showing a code that does not work', async () => {
    saveRoster(buildRoster('s_a_rot2', ['রহিম']).roster);
    localStorage.setItem('vclass.relay', JSON.stringify({ base: 'https://school.example', room: 's_a_rot2' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: 'that name is not on the roll' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await expect(rotateRosterCode('কেউ নেই')).rejects.toThrow('not on the roll');
    vi.unstubAllGlobals();
  });

  it('the panel prints a card per student through the native print path', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const panel = fs.readFileSync('src/components/RosterPanel.tsx', 'utf8');
    // a card sheet, not a second CSV: the Android WebView has no print dialog, so printPageNative is the path
    expect(panel).toContain('roster-sheet');
    expect(panel).toContain('roster-card-code');
    expect(panel).toContain('printPageNative');
    const css = fs.readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('@media print');
    expect(css).toContain('break-inside: avoid');
  });

  it('the panel offers a reissue and a remove on every row', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const panel = fs.readFileSync('src/components/RosterPanel.tsx', 'utf8');
    expect(panel).toContain('rotateRosterCode');
    expect(panel).toContain('removeFromRoster');
    expect(panel).toContain('publishRosterToGateway(trimmed');
  });
});

describe('a card link joins the class and names the child', () => {
  const link = `https://class.example.edu?view=student&room=7&relay=https%3A%2F%2Fclass.example.edu#s=${'a1b2c3d4e5f60718'}`;

  it('puts the code in the query and keeps the share in the fragment', () => {
    const url = rosterCardLink(link, 'ab2cd3');
    expect(url).toBeTruthy();
    const parsed = new URL(url!);
    expect(parsed.searchParams.get('code')).toBe('AB2CD3');
    expect(parsed.searchParams.get('room')).toBe('7');
    expect(parsed.hash).toBe('#s=a1b2c3d4e5f60718');
  });

  it('refuses a code that is not on the roll alphabet', () => {
    expect(rosterCardLink(link, 'ABC')).toBeNull();
    expect(rosterCardLink(link, 'ABCDEI')).toBeNull();
    expect(rosterCardLink(link, 'not a link code')).toBeNull();
  });

  it('remembers the student link this browser made, and forgets yesterday\'s', () => {
    rememberShareLink(link, 1_000);
    expect(lastShareLink(1_000 + 60_000)).toBe(link);
    expect(lastShareLink(1_000 + 25 * 60 * 60 * 1000)).toBeNull();
    localStorage.clear();
    expect(lastShareLink()).toBeNull();
  });

  it('reads a broken remembered link as nothing rather than crashing', () => {
    localStorage.setItem('vclass.sharelink.v1', '{"url":42}');
    expect(lastShareLink()).toBeNull();
    localStorage.setItem('vclass.sharelink.v1', 'not json');
    expect(lastShareLink()).toBeNull();
    localStorage.clear();
  });
});

describe('a whole class can be reissued at once', () => {
  const roll = (): Roster => buildRoster('room-1', ['Rima Akter', 'Jamal Hossain', 'Sumaiya Islam']).roster;

  it('asks the server once per student, in roll order, and returns the last roll', async () => {
    const start = roll();
    const asked: string[] = [];
    const result = await rotateEveryRosterCode(start.entries.map((entry) => entry.name), async (name) => {
      asked.push(name);
      return start;
    });
    expect(asked).toEqual(['Rima Akter', 'Jamal Hossain', 'Sumaiya Islam']);
    expect(result.done).toBe(3);
    expect(result.error).toBeUndefined();
    expect(result.roster).not.toBeNull();
  });

  it('stops at the first refusal and says how many were done', async () => {
    const start = roll();
    let calls = 0;
    const result = await rotateEveryRosterCode(start.entries.map((entry) => entry.name), async () => {
      calls += 1;
      if (calls === 2) throw new Error('the teacher token is missing');
      return start;
    });
    expect(result.done).toBe(1);
    expect(result.error).toBe('the teacher token is missing');
    expect(calls).toBe(2);
  });

  it('reports a class with no server instead of pretending the codes changed', async () => {
    const start = roll();
    const result = await rotateEveryRosterCode(start.entries.map((entry) => entry.name), async () => null);
    expect(result.done).toBe(0);
    expect(result.error).toBe('no-server');
    expect(result.roster).toBeNull();
  });
});
