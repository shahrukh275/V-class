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
    expect(c.avatarView().y).toBeLessThanOrEqual(720 - 40);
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
    expect(results[0].ok).toBe(true);
    expect(c.board.live().length).toBeLessThanOrEqual(1);
    expect(c.board.live().length).toBe(0); // erased the last line only, not "everything" silently
  });

  it('refuses a maths request when there is nothing to solve', () => {
    const c = new Classroom();
    const { results } = c.say('সমাধান করি।');
    expect(results[0].ok).toBe(false);
    expect(results[0].message).toContain('no expression');
  });
});

describe('snapshot round-trip', () => {
  it('restores board, avatar, language and writing state', () => {
    const c = new Classroom();
    c.say('লিখছি।');
    c.say('x^2 = 4');
    c.apply({ kind: 'SET_LANG', lang: 'en' });
    c.dragAvatarTo(300, 420);
    const snap = c.snapshot();

    const restored = new Classroom();
    restored.load(snap);
    expect(restored.board.live()).toHaveLength(1);
    expect(restored.lang).toBe('en');
    expect(restored.writing.state).toBe('WRITING');
    expect(Math.round(restored.avatarView().x)).toBe(300);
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
