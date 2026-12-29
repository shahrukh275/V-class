import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { BOARD_WIDTH } from '../src/engine/types';

describe('acceptance Test A — natural writing control', () => {
  it('runs the whole writing lifecycle without duplicating content', () => {
    const c = new Classroom();

    c.say('প্রথমে সমীকরণটি লিখে নিই।');
    expect(c.writing.state).toBe('WRITING');

    c.say('x^2 + 5x + 6 = 0');
    expect(c.board.live()).toHaveLength(1);
    expect(c.board.live()[0].type).toBe('equation');

    c.say('এখানে একটু থামি।');
    expect(c.writing.state).toBe('PAUSED');
    expect(c.board.live()).toHaveLength(1);

    c.say('এবার আবার শুরু করি।');
    expect(c.writing.state).toBe('WRITING');

    c.say('2x + 3 = 7');
    expect(c.board.live()).toHaveLength(2);

    const before = c.board.live().length;
    c.say('লেখা শেষ করলাম।');
    expect(c.writing.state).toBe('COMPLETED');
    expect(c.board.live()).toHaveLength(before);
  });
});

describe('acceptance Test B — natural erasing', () => {
  it('erases only the last line and can undo it', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('প্রথম লাইন');
    c.say('শেষ লাইন');
    expect(c.board.live()).toHaveLength(1); // both lines live in one text object while writing

    c.say('শেষের লাইনটা ভুল হয়েছে, বাদ দিলাম।');
    expect(c.board.live()).toHaveLength(0);

    c.say('আগের লেখাটা ফিরিয়ে নিই।');
    expect(c.board.live()).toHaveLength(1);
  });
});

describe('acceptance Test C — avatar movement', () => {
  it('moves by drag without touching board content', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('কিছু লেখা');
    const objectsBefore = JSON.stringify(c.board.live());
    c.dragAvatarTo(400, 500);
    expect(Math.round(c.avatarView().x)).toBe(400);
    expect(JSON.stringify(c.board.live())).toBe(objectsBefore);
  });

  it('moves to the centre on speech, clamped inside the board', () => {
    const c = new Classroom();
    c.say('এবার মাঝখানে দাঁড়াই।');
    expect(c.avatarView().x).toBeCloseTo(BOARD_WIDTH / 2 - 90, 0);
    c.dragAvatarTo(-9999, 99999);
    expect(c.avatarView().x).toBeGreaterThanOrEqual(60);
    expect(c.avatarView().y).toBeLessThanOrEqual(720);
  });
});

describe('acceptance Test F — teacher authority and safety', () => {
  it('does not mutate the board for an unknown utterance', () => {
    const c = new Classroom();
    const before = c.snapshot().objects.length;
    const { results } = c.say('আজ আবহাওয়া ভালো আছে।');
    expect(results[0].ok).toBe(false);
    expect(c.snapshot().objects.length).toBe(before);
  });

  it('never clears the board on an ambiguous erase', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('ABC');
    const { results } = c.say('সব মুছে ফেললাম।');
    // an erase without an identifiable target is a question, not an action (spec Part 7.5)
    expect(results[0]).toMatchObject({ ok: false, needsConfirmation: true });
    expect(c.board.live().length).toBe(1);
    expect(c.pendingConfirmation).not.toBeNull();
  });

  it('erases only after the teacher confirms', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('ABC');
    c.say('সব মুছে ফেললাম।');
    const { results } = c.say('হ্যাঁ।');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().length).toBe(0);
    expect(c.pendingConfirmation).toBeNull();
  });

  it('drops a pending erase when the teacher says no', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('ABC');
    c.say('সব মুছে ফেললাম।');
    const { results } = c.say('না।');
    expect(results[0].ok).toBe(false);
    expect(c.board.live().length).toBe(1);
    expect(c.pendingConfirmation).toBeNull();
  });

  it('refuses a maths request when there is nothing to solve', () => {
    const c = new Classroom();
    const { results } = c.say('সমাধান করি।');
    expect(results[0].ok).toBe(false);
    expect(results[0].message).toContain('no expression');
  });
});

describe('board look', () => {
  it('defaults to the school blackboard and switches by voice', () => {
    const c = new Classroom();
    expect(c.boardTheme).toBe('black');
    c.say('সাদা বোর্ড');
    expect(c.boardTheme).toBe('white');
    c.say('কালো বোর্ড');
    expect(c.boardTheme).toBe('black');
  });
});

describe('snapshot round-trip', () => {
  it('restores board, avatar, language and writing state', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x^2 = 4');
    c.apply({ kind: 'SET_LANG', lang: 'en' });
    c.dragAvatarTo(300, 420);
    c.setBoardTheme('black');
    const snap = c.snapshot();

    const restored = new Classroom();
    restored.load(snap);
    expect(restored.board.live()).toHaveLength(1);
    expect(restored.lang).toBe('en');
    expect(restored.boardTheme).toBe('black');
    expect(restored.writing.state).toBe('WRITING');
    expect(Math.round(restored.avatarView().x)).toBe(300);
  });

  it('uses the whiteboard theme for snapshots made before themes were added', () => {
    const c = new Classroom();
    const snapshot = c.snapshot();
    delete snapshot.boardTheme;

    const restored = new Classroom();
    restored.load(snapshot);

    expect(restored.boardTheme).toBe('black');
  });
});

describe('dictation fidelity', () => {
  it('keeps both sides of a dictated equation', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    const { results } = c.say('x^2 + 5x + 6 = 0');
    const obj = c.board.live()[0];
    expect(results[0].ok).toBe(true);
    expect(obj.type).toBe('equation');
    expect(obj.latex).toBe('x^{2} + 5x + 6 = 0');
  });

  it('does not invent or complete words in dictation', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('আজকের পাঠ');
    expect(c.board.live()[0].text).toBe('আজকের পাঠ');
  });
});

describe('teacher-facing messages', () => {
  it('reports roots in readable text, not raw LaTeX', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x^2 + 5x + 6 = 0');
    const res = c.runMathAction('solve', null);
    expect(res.ok).toBe(true);
    expect(res.message).toContain('x = -2 or x = -3');
    expect(res.message).not.toContain('\\\\');
  });

  it('does not write the answer twice', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x^2 + 5x + 6 = 0');
    c.runMathAction('solve', null);
    const latexes = c.board.live().filter((o) => o.type === 'equation').map((o) => o.latex);
    const answers = latexes.filter((l) => l === 'x = -2 \\;\\text{or}\\; x = -3');
    expect(answers.length).toBe(1);
  });
});

describe('no redundant board writes', () => {
  it('does not repeat the equation the teacher just dictated', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x^2 + 5x + 6 = 0');
    c.runMathAction('solve', null);
    const latexes = c.board.live().map((o) => o.latex).filter(Boolean);
    const given = latexes.filter((l) => l === 'x^{2} + 5x + 6 = 0');
    expect(given.length).toBe(1);
  });
});

describe('"solve it" targets the teacher problem, not solver output', () => {
  it('solves the dictated equation after narration lines and a previous solution', () => {
    const c = new Classroom();
    c.say('প্রথমে সমীকরণটি লিখে নিই।');
    c.say('x^2 + 5x + 6 = 0');
    expect(c.say('এটার সমাধান করো।').results[0].ok).toBe(true);
    // asking again must still target x^2 + 5x + 6 = 0 (an answer line has two "=" signs)
    expect(c.say('এটার সমাধান করো।').results[0].ok).toBe(true);
  });

  it('restores the problem with a saved snapshot', () => {
    const a = new Classroom();
    a.say('লিখছি।');
    a.say('2x + 3 = 9');
    const b = new Classroom();
    b.load(JSON.parse(JSON.stringify(a.snapshot())));
    const res = b.say('এটার সমাধান করো।').results[0];
    expect(res.ok).toBe(true);
    expect(b.board.live().some((o) => o.latex === 'x = 3')).toBe(true);
  });
});

describe('board keeps every line (sliding surface, no overwrite)', () => {
  it('stacks 14 lines without two of them sharing a position', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    for (let i = 1; i <= 14; i += 1) c.say(`${i} + ${i} = ${2 * i}`);
    const ys = c.board.live().map((o) => o.geometry.y);
    expect(ys.length).toBe(14);
    expect(new Set(ys).size).toBe(14);
    const last = c.board.live()[13];
    expect(last.geometry.y + last.geometry.h).toBeLessThanOrEqual(720 + c.board.scroll);
    expect(c.board.scroll).toBeGreaterThan(0);
  });

  it('does not write a second copy of the same solution', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x^2 + 5x + 6 = 0');
    expect(c.say('এটার সমাধান করো।').results[0].ok).toBe(true);
    const count = c.board.live().length;
    const again = c.say('এটার সমাধান করো।').results[0];
    expect(again.ok).toBe(true);
    expect(c.board.live().length).toBe(count);
  });
});

describe('spec Part 9 — writing task rules in the real engine', () => {
  it('pause preserves content and the cursor', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('প্রথম লাইন');
    const objects = c.board.live().length;
    const cursor = c.writing.cursorObjectId;
    const { results } = c.say('এখানে একটু থামলাম।');
    expect(results[0].ok).toBe(true);
    expect(c.writing.state).toBe('PAUSED');
    expect(c.board.live().length).toBe(objects);
    expect(c.writing.cursorObjectId).toBe(cursor);
    expect(c.board.live()[0].text).toBe('প্রথম লাইন');
  });

  it('resume continues the same block instead of starting a new one', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('প্রথম লাইন');
    c.say('একটু থামি।');
    c.say('আবার শুরু করি।');
    expect(c.writing.state).toBe('WRITING');
    c.say('দ্বিতীয় লাইন');
    expect(c.board.live().length).toBe(1);
    expect(c.board.live()[0].text).toBe('প্রথম লাইন\nদ্বিতীয় লাইন');
  });

  it('repeated "start" does not duplicate content', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('লাইন');
    c.say('এখন লিখছি।');
    c.say('এখন লিখছি।');
    expect(c.board.live().length).toBe(1);
  });

  it('the teacher can finish from a paused task (manual override)', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('লাইন');
    c.say('এখানে থামি।');
    c.say('লেখা শেষ করলাম।');
    expect(c.writing.state).toBe('COMPLETED');
    expect(c.board.live().length).toBe(1);
  });
});

describe('spec Part 8 — explanation is not written', () => {
  it('acknowledges an explanation without touching the board', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('শুধু বুঝিয়ে দাও।');
    expect(c.dictationMode).toBe(false);
    const { parse, results } = c.say('এখন আমরা দেখতে পাচ্ছি দুই পাশে দুই যোগ করলে সমীকরণ ঠিক থাকে');
    expect(parse.speech).toBe('explanation');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().length).toBe(0);
    const view = c.avatarView();
    expect(view.facing).toBe('students');
    expect(view.pose).toBe('talk');
  });

  it('acknowledges an explanation while paused instead of failing', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('লাইন');
    c.say('এখানে থামি।');
    c.say('শুধু বুঝিয়ে দাও।');
    const { parse, results } = c.say('এখন আমরা দেখতে পাচ্ছি দুই পাশে দুই যোগ করলে সমীকরণ ঠিক থাকে');
    expect(parse.speech).toBe('explanation');
    expect(results[0].ok).toBe(true);
    expect(c.board.live()[0].text).toBe('লাইন');
  });

  it('an explicit board marker reopens a paused task', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('লাইন');
    c.say('এখানে থামি।');
    c.say('শুধু বুঝিয়ে দাও।');
    const { results } = c.say('বোর্ডে লেখো: x = 5');
    expect(results[0].ok).toBe(true);
    expect(c.writing.isActive()).toBe(true);
    expect(c.board.live().length).toBe(2);
  });

  it('writes again when the teacher names the board', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('শুধু বুঝিয়ে দাও।');
    c.say('বোর্ডে লেখো: x + 2 = 5');
    expect(c.board.live().length).toBe(1);
    expect(c.board.live()[0].type).toBe('equation');
  });

  it('keeps the dictation mode across a snapshot round-trip', () => {
    const c = new Classroom();
    c.say('শুধু বুঝিয়ে দাও।');
    const snapshot = c.snapshot();
    const other = new Classroom();
    other.load(snapshot);
    expect(other.dictationMode).toBe(false);
  });

  it('records what happened in the classroom log', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('মুছে দাও।');
    expect(c.log.some((e) => e.kind === 'confirm')).toBe(true);
    expect(c.log.some((e) => e.kind === 'action')).toBe(true);
  });
});

describe('Bengali spoken mathematics on the board', () => {
  it('aims the writing arm at the line it just wrote', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('বোর্ডে ৫ লিখো');
    const line = c.board.lastLine();
    const view = c.avatarView();
    expect(line).not.toBeNull();
    expect(view.pose).toBe('write');
    expect(view.gesture).not.toBeNull();
    expect(view.gesture?.x).toBe((line as { geometry: { x: number } }).geometry.x + 4);
  });

  it('writes a dictated Bengali equation as a real equation object', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    const { results, parse } = c.say('দুই এক্স যোগ পাঁচ সমান সাত');
    expect(parse.speech).toBe('dictation');
    expect(results[0].ok).toBe(true);
    const live = c.board.live();
    expect(live).toHaveLength(1);
    expect(live[0].type).toBe('equation');
    expect(live[0].text).toBe('2x+5=7');
    expect(live[0].latex).toContain('x');
  });

  it('solves that equation by voice and shows the steps', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('দুই এক্স যোগ পাঁচ সমান সাত');
    const { results } = c.say('সমাধান করো');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().length).toBeGreaterThan(1);
    expect(c.board.live().some((o) => o.text.includes('x = 1'))).toBe(true);
  });

  it('writes a mixed-script equation announced at the board', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('শুধু বুঝিয়ে দাও।');
    const { results } = c.say('বোর্ডে লেখো: তিন এক্স স্কোয়ার যোগ পাঁচ এক্স যোগ ছয় সমান শূন্য');
    expect(results[0].ok).toBe(true);
    const eq = c.board.live()[0];
    expect(eq.type).toBe('equation');
    expect(eq.text).toBe('3x^2+5x+6=0');
  });

  it('leaves prose with a number word as plain text', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('আজ আমরা দুইটা অধ্যায় শেষ করব');
    const obj = c.board.live()[0];
    expect(obj.type).toBe('text');
    expect(obj.text).toBe('আজ আমরা দুইটা অধ্যায় শেষ করব');
  });
});

describe('a teacher who works in another letter', () => {
  it('writes and solves for y from Bengali speech', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('তিন ওয়াই বিয়োগ চার সমান আট');
    const eq = c.board.live()[0];
    expect(eq.type).toBe('equation');
    expect(eq.text).toBe('3y-4=8');
    expect(eq.latex).toContain('y');

    const { results } = c.say('সমাধান করো');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().some((o) => o.text.includes('y = 4'))).toBe(true);
  });

  it('renders a two-unknown line and refuses to solve it alone, in words', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('দুই এক্স যোগ তিন ওয়াই সমান ছয়');
    const obj = c.board.live()[0];
    expect(obj.type).toBe('equation');
    expect(obj.latex).toContain('2x+3y');
    expect(obj.latex).toContain('6');

    // one line with two unknowns has no single answer, and the board is not given a pretend one
    const { results } = c.say('সমাধান করো');
    expect(results[0].ok).toBe(false);
    expect(results[0].message).toMatch(/maths engine/i);
  });
});

describe('drawing and pointing by voice', () => {
  it('draws a circle when the teacher says "একটা বৃত্ত আঁকো"', () => {
    const c = new Classroom();
    c.say('শুরু করি।');
    const { results } = c.say('একটা বৃত্ত আঁকো।');
    expect(results[0].ok).toBe(true);
    const shape = c.board.live().find((o) => o.type === 'shape');
    expect(shape?.shape).toBe('circle');
    expect(shape?.label).toBe('বৃত্ত');
  });

  it('draws a line and an arrow in English', () => {
    const c = new Classroom();
    c.say('Start writing.');
    c.say('draw a line');
    c.say('draw an arrow');
    expect(c.board.live().filter((o) => o.type === 'shape').map((o) => o.shape)).toEqual(['line', 'arrow']);
  });

  it('does not turn "লিখি" or a maths sentence into a drawing', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('তিন এক্স যোগ দুই সমান আট');
    expect(c.board.live().every((o) => o.type !== 'shape')).toBe(true);
  });

  it('points at the newest object and stands beside it', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x = 9');
    const target = c.board.live()[0];
    const { results } = c.say('এইটা দেখাও।');
    expect(results[0].ok).toBe(true);
    const view = c.avatarView();
    expect(view.pose).toBe('point');
    expect(view.facing).toBe('board');
    expect(Math.abs(view.x - (target.geometry.x - 60))).toBeLessThan(120);
  });

  it('asks what to point at when the board is empty', () => {
    const c = new Classroom();
    const { results, parse } = c.say('ওখানটা দেখাও।');
    expect(parse.needsConfirmation).toBe(true);
    expect(results[0].ok).toBe(false);
    expect(parse.question).toMatch(/কী দেখাব/);
  });
});

describe('simultaneous equations said out loud', () => {
  it('solves a pair spoken in one breath, in Bengali words', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    const { results, parse } = c.say('এক্স যোগ ওয়াই সমান পাঁচ, এক্স বিয়োগ ওয়াই সমান এক — দুই সমীকরণ সমাধান করি।');
    expect(parse.speech).toBe('action');
    expect(results.some((r) => r.ok)).toBe(true);
    const last = c.board.live().filter((o) => o.type === 'equation').at(-1);
    expect(last?.latex).toContain('x = 3');
    expect(last?.latex).toContain('y = 2');
  });

  it('solves the last two equations on the board when the teacher only says "solve the pair"', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x + y = 5');
    c.say('x - y = 1');
    const { results } = c.say('দুই সমীকরণ সমাধান করি।');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().at(-1)?.latex).toContain('x = 3');
  });

  it('answers in words when the lines have no single meeting point', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x + y = 2');
    c.say('x + y = 5');
    const { results } = c.say('দুই সমীকরণ সমাধান করি।');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().at(-1)?.latex).toContain('no solution');
  });

  it('does not treat a single equation as a pair', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('2y - 4 = 8');
    const { results } = c.say('সমাধান করি।');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().at(-1)?.latex).toContain('y = 6');
  });
});

describe('maths panel reaches autosave and the class', () => {
  it('notifies subscribers when the panel solves an equation', () => {
    const c = new Classroom();
    let notifications = 0;
    c.subscribe(() => {
      notifications += 1;
    });
    const before = c.getRevision();

    const result = c.runMathAction('solve', 'x^2 + 5x + 6 = 0');

    expect(result.ok).toBe(true);
    expect(c.getRevision()).toBeGreaterThan(before);
    expect(notifications).toBeGreaterThan(0);
  });

  it('puts the solved lines into the snapshot that gets saved', () => {
    const c = new Classroom();
    c.runMathAction('solve', '2x + 3 = 7');

    const saved = c.snapshot();
    expect(saved.objects.length).toBeGreaterThan(1);
    expect(saved.objects.at(-1)?.latex).toContain('x = 2');
  });

  it('stays quiet when the board already shows the answer', () => {
    const c = new Classroom();
    c.runMathAction('solve', '2x + 3 = 7');
    const settled = c.getRevision();
    let notifications = 0;
    c.subscribe(() => {
      notifications += 1;
    });

    const again = c.runMathAction('solve', '2x + 3 = 7');

    expect(again.ok).toBe(true);
    expect(notifications).toBe(0);
    expect(c.getRevision()).toBe(settled);
  });
});

describe('a saved class reopens with its content', () => {
  it('round-trips a solved board through the snapshot', () => {
    const teacher = new Classroom();
    teacher.runMathAction('solve', 'x^2 + 5x + 6 = 0');
    teacher.moveAvatar('board');
    const saved = JSON.parse(JSON.stringify(teacher.snapshot()));

    const reopened = new Classroom();
    let notified = 0;
    reopened.subscribe(() => {
      notified += 1;
    });
    reopened.load(saved);

    expect(reopened.board.live()).toHaveLength(teacher.board.live().length);
    expect(reopened.board.live().at(-1)?.latex).toBe(teacher.board.live().at(-1)?.latex);
    expect(reopened.avatarView().facing).toBe('board');
    expect(notified).toBeGreaterThan(0);
  });
});

describe('erasing by the name the teacher spoke', () => {
  it('erases the line they named and keeps the rest', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x + y = 7');
    c.say('3x + 4y = 12');
    expect(c.board.live()).toHaveLength(2);

    const { results } = c.say('3x + 4y = 12 মুছে দাও');

    expect(results[0].ok).toBe(true);
    expect(c.board.live()).toHaveLength(1);
    expect(c.board.live()[0].text).toContain('x + y = 7');
  });

  it('erases a named diagram label', () => {
    const c = new Classroom();
    c.say('একটা ত্রিভুজ আঁকো ABC');
    const before = c.board.live().length;
    expect(before).toBeGreaterThan(0);

    const { results } = c.say('ABC মুছে দাও');

    expect(results[0].ok).toBe(true);
    expect(c.board.live()).toHaveLength(before - 1);
  });

  it('asks instead of guessing when the target is vague', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x + y = 7');

    const { results } = c.say('সব মুছে দাও');

    expect('needsConfirmation' in results[0] && results[0].needsConfirmation).toBe(true);
    expect(c.board.live()).toHaveLength(1);
  });

  it('reports a target that is not on the board without removing anything', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x + y = 7');

    const { results } = c.say('zzz + 1 = 0 মুছে দাও');

    expect(results[0].ok).toBe(false);
    expect(c.board.live()).toHaveLength(1);
  });
});

describe('dictating a line with two unknowns', () => {
  it('writes both letters instead of renaming one of them', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('y = 3x + 1');

    const line = c.board.live().at(-1);
    expect(line?.text).toBe('y = 3x + 1');
    expect(line?.latex).toContain('x');
    expect(line?.latex).toContain('y');
  });

  it('keeps a single-unknown equation in that unknown', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('2y + 4 = 8');

    expect(c.board.live().at(-1)?.latex).toBe('2y + 4 = 8');
  });
});

describe('notes the teacher must not miss', () => {
  it('records a note in the activity list and notifies listeners', () => {
    const c = new Classroom();
    let notified = 0;
    const off = c.subscribe(() => (notified += 1));
    c.note('another teacher window is live in this classroom', 'error');
    const entry = c.log.at(-1);
    expect(entry?.message).toContain('another teacher window');
    expect(entry?.kind).toBe('error');
    expect(notified).toBe(1);
    off();
  });
});

describe('both-sides operations from the teacher', () => {
  it('uses the last equation and the spoken operand', () => {
    const c = new Classroom();
    c.runMathAction('solve', 'x + 3 = 7');

    const result = c.runMathAction('multiply', '2');

    expect(result.ok).toBe(true);
    expect(c.board.live().some((o) => o.latex?.includes('2x + 6 = 14'))).toBe(true);
  });

  it('runs the acceptance phrase through say()', () => {
    const c = new Classroom();
    c.runMathAction('solve', 'x + 3 = 7');

    const { results } = c.say('উভয় পাশে ২ দিয়ে গুণ করো।');

    expect(results[0].ok).toBe(true);
    expect(results[0].action).toMatchObject({ kind: 'MATH', op: 'multiply', input: '2' });
  });
});

describe('class name and subject (ADR-063)', () => {
  it('names the class for the student screen and trims whitespace', () => {
    const c = new Classroom();
    c.setTitle('  নবম শ্রেণি — বিজ্ঞান  ');
    c.setSubject(' পদার্থবিজ্ঞান  ');

    expect(c.title).toBe('নবম শ্রেণি — বিজ্ঞান');
    expect(c.subject).toBe('পদার্থবিজ্ঞান');
    expect(c.snapshot().title).toBe('নবম শ্রেণি — বিজ্ঞান');
    expect(c.snapshot().subject).toBe('পদার্থবিজ্ঞান');
  });

  it('caps the lengths so a pasted paragraph cannot stretch the top bar', () => {
    const c = new Classroom();
    c.setTitle('x'.repeat(200));
    c.setSubject('y'.repeat(200));

    expect(c.title).toHaveLength(60);
    expect(c.subject).toHaveLength(40);
  });

  it('survives a save and restore', () => {
    const c = new Classroom();
    c.setTitle('Class 9 Science');
    c.setSubject('Chemistry');
    const saved = JSON.parse(JSON.stringify(c.snapshot())) as ReturnType<Classroom['snapshot']>;

    const restored = new Classroom();
    restored.load(saved);

    expect(restored.title).toBe('Class 9 Science');
    expect(restored.subject).toBe('Chemistry');
  });

  it('loads a class saved before the fields existed without inventing a name', () => {
    const c = new Classroom();
    const saved: Record<string, unknown> = { ...c.snapshot() };
    delete saved.title;
    delete saved.subject;

    c.load(saved as unknown as ReturnType<Classroom['snapshot']>);

    expect(c.title).toBe('');
    expect(c.subject).toBe('');
  });
});

describe('the teacher photograph rides with the class (ADR-064)', () => {
  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(400);

  it('only accepts an image data URL, and only reports a real change', () => {
    const c = new Classroom();
    expect(c.setPhoto(photo)).toBe(true);
    expect(c.setPhoto(photo)).toBe(false);
    expect(c.photo).toBe(photo);
    expect(c.setPhoto('https://example.com/face.jpg')).toBe(false);
    expect(c.photo).toBe(photo);
    expect(c.setPhoto('')).toBe(true);
    expect(c.photo).toBe('');
    expect(c.setPhoto('')).toBe(false);
  });

  it('carries the photo in the snapshot and restores it with a saved class', () => {
    const c = new Classroom();
    c.setPhoto(photo);
    expect(c.snapshot().photo).toBe(photo);
    const restored = new Classroom();
    restored.load(c.snapshot() as unknown as ReturnType<Classroom['snapshot']>);
    expect(restored.photo).toBe(photo);
  });

  it('drops a photo that is not an image when an old file is loaded', () => {
    const c = new Classroom();
    c.load({ schema: 1, lang: 'mixed', objects: [], avatar: { x: 0, y: 0, pose: 'idle', facing: 'students', scale: 1, rotation: 0 }, writing: false, zCounter: 0, idCounter: 0, updatedAt: 0, photo: 'javascript:alert(1)' } as unknown as ReturnType<Classroom['snapshot']>);
    expect(c.photo).toBe('');
  });

  it('leaves an old snapshot without a photo drawing the illustration', () => {
    const c = new Classroom();
    c.load({ schema: 1, lang: 'mixed', objects: [], avatar: { x: 0, y: 0, pose: 'idle', facing: 'students', scale: 1, rotation: 0 }, writing: false, zCounter: 0, idCounter: 0, updatedAt: 0 } as unknown as ReturnType<Classroom['snapshot']>);
    expect(c.photo).toBe('');
  });
});
