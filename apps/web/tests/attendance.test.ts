import { afterEach, describe, expect, it } from 'vitest';
import {
  STUDENT_NAME_KEY,
  checkIn,
  downloadRegisterCsv,
  fetchRegister,
  fetchRegisterStatus,
  markAttendance,
  normaliseStudentName,
  openRegister,
} from '../src/attendance';
import { scoreSheet, scoreSheetCsv, type QuizResults } from '../src/assessment';

const originalWindow = (globalThis as { window?: unknown }).window;
const originalSession = (globalThis as { sessionStorage?: unknown }).sessionStorage;
const originalLocal = (globalThis as { localStorage?: unknown }).localStorage;
const originalDocument = (globalThis as { document?: unknown }).document;

function onlineWindow() {
  const storage = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    location: { search: '?relay=https%3A%2F%2Fgateway.test&room=s_a_0123456789abcdef', hash: '', origin: 'https://gateway.test' },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
    setTimeout: (fn: () => void) => setTimeout(fn, 0),
  };
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (key: string) => (key === 'vclass-token' ? 'teacher-a' : null),
    setItem: () => {},
  };
  (globalThis as { localStorage?: unknown }).localStorage = (globalThis as { window?: { localStorage?: unknown } }).window
    ?.localStorage;
  return storage;
}

afterEach(() => {
  (globalThis as { window?: unknown }).window = originalWindow;
  (globalThis as { sessionStorage?: unknown }).sessionStorage = originalSession;
  (globalThis as { localStorage?: unknown }).localStorage = originalLocal;
  (globalThis as { document?: unknown }).document = originalDocument;
});

describe('the attendance client', () => {
  it('checks a student in with the room on the gateway and remembers the name', async () => {
    const storage = onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ ok: true, name: 'রহিম আহমেদ', present: 1, seen: false }), { status: 200 });
    }) as typeof fetch;

    const result = await checkIn('  রহিম   আহমেদ ');

    expect(result.present).toBe(1);
    expect(calls[0].url).toBe('https://gateway.test/api/gateway/attendance/s_a_0123456789abcdef/present');
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ name: 'রহিম আহমেদ' });
    expect(storage.get(STUDENT_NAME_KEY)).toBe('রহিম আহমেদ');
  });

  it('refuses a blank name before it reaches the network', async () => {
    onlineWindow();
    globalThis.fetch = (async () => {
      throw new Error('the network must not be called');
    }) as typeof fetch;
    await expect(checkIn('   ')).rejects.toThrow(/name/);
  });

  it('sends the teacher token for the roll and not for the public status', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith('/status')) {
        return new Response(JSON.stringify({ open: true, present: 3 }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ room: 's_a_0123456789abcdef', open: true, openedAt: 1, present: 1, students: [] }),
        { status: 200 },
      );
    }) as typeof fetch;

    await fetchRegister();
    const status = await fetchRegisterStatus();

    expect(status).toEqual({ open: true, present: 3 });
    expect((calls[0].init?.headers as Record<string, string>)['x-vclass-token']).toBe('teacher-a');
    expect((calls[1].init?.headers as Record<string, string> | undefined)).toBeUndefined();
  });

  it('treats an unauthorised roll as unavailable rather than throwing at the student', async () => {
    onlineWindow();
    globalThis.fetch = (async () => new Response('teacher token required', { status: 401 })) as typeof fetch;
    await expect(fetchRegister()).resolves.toBeNull();
  });

  it('opens the roll and marks a name with the teacher token', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ room: 's_a_0123456789abcdef', open: true, openedAt: 1, present: 0, students: [] }), {
        status: 200,
      });
    }) as typeof fetch;

    await openRegister();
    await markAttendance('  করিম  ', false);

    expect(calls[0].init?.method).toBe('POST');
    expect(calls[1].url.endsWith('/mark')).toBe(true);
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({ name: 'করিম', present: false });
  });

  it('normalises a name the way the gateway does', () => {
    expect(normaliseStudentName('  Rahim   Ahmed ')).toBe('Rahim Ahmed');
    expect(normaliseStudentName('   ')).toBe('');
    expect(normaliseStudentName('x'.repeat(100))).toHaveLength(64);
  });

  it('downloads the sheet only with a teacher token', async () => {
    onlineWindow();
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response('room,student\n', { status: 200 });
    }) as typeof fetch;
    const created: Array<{ href: string; download: string }> = [];
    (globalThis as { document?: unknown }).document = {
      createElement: () => {
        let href = '';
        return {
          set href(value: string) {
            href = value;
          },
          set download(value: string) {
            created.push({ href, download: value });
          },
          click: () => {},
          remove: () => {},
        };
      },
      body: { appendChild: () => {} },
    };
    (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => 'blob:sheet';
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};

    await downloadRegisterCsv();

    expect(calls[0].url.endsWith('/csv')).toBe(true);
    expect((calls[0].init?.headers as Record<string, string>)['x-vclass-token']).toBe('teacher-a');
    expect(created[0].download).toBe('attendance-s_a_0123456789abcdef.csv');
  });
});

describe('the mark register', () => {
  const results: QuizResults = {
    quizId: 'q-1',
    correct: 3,
    total: 5,
    questions: 3,
    answers: [
      { student: 'রহিম', question: 'q-1', choice: 0, at: 1, correct: true },
      { student: 'রহিম', question: 'q-2', choice: 1, at: 2, correct: true },
      { student: 'রহিম', question: 'q-3', choice: 0, at: 3, correct: false },
      { student: 'Karim', question: 'q-1', choice: 2, at: 4, correct: false },
      { student: 'Karim', question: 'q-2', choice: 1, at: 5, correct: true },
    ],
  };

  it('gives one row per student, best first', () => {
    const rows = scoreSheet(results);
    expect(rows).toEqual([
      { student: 'রহিম', correct: 2, answered: 3, total: 3 },
      { student: 'Karim', correct: 1, answered: 2, total: 3 },
    ]);
  });

  it('counts a partial paper instead of assuming every question was answered', () => {
    const [karim] = scoreSheet(results).slice(1);
    expect(karim.answered).toBe(2);
    expect(karim.total).toBe(3);
  });

  it('writes a CSV a spreadsheet can open, quoting commas in a title', () => {
    const csv = scoreSheetCsv(scoreSheet(results), 'ভগ্নাংশ, কুইজ');
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('paper,student,correct,answered,questions');
    expect(lines[1]).toBe('"ভগ্নাংশ, কুইজ",রহিম,2,3,3');
    expect(lines[2]).toBe('"ভগ্নাংশ, কুইজ",Karim,1,2,3');
  });

  it('has an empty sheet, not a crash, when nobody answered', () => {
    expect(scoreSheet({ answers: [], questions: 3 })).toEqual([]);
    expect(scoreSheetCsv([], 'x').trim()).toBe('paper,student,correct,answered,questions');
  });
});
