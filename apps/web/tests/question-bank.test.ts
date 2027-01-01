import { describe, expect, it } from 'vitest';
import { bankCsv, essayLines, ESSAY_PARTS, paperLines, parseBank, pickPaper } from '../src/engine/question-bank';

const bank = parseBank({
  questions: [
    { subject: 'বিজ্ঞান', chapter: 'গতি', marks: 5, prompt: 'দ্রুতি ও বেগের পার্থক্য লেখো।' },
    { subject: 'বিজ্ঞান', chapter: 'গতি', marks: 3, prompt: 'ত্বরণ কাকে বলে?' },
    { subject: 'গণিত', marks: 10, prompt: 'সমাধান করো: x + 2 = 5' },
  ],
});

describe('the question bank is data, and every field is repaired', () => {
  it('keeps a good question and drops one with no prompt', () => {
    expect(bank).toHaveLength(3);
    expect(parseBank([{ marks: 5 }, null, 'x'])).toHaveLength(0);
  });

  it('clamps marks and never trusts a huge number', () => {
    const odd = parseBank([{ prompt: 'a', marks: 500 }, { prompt: 'b', marks: -2 }]);
    expect(odd.map((q) => q.marks)).toEqual([1, 1]);
  });

  it('refuses a file that is not a bank at all', () => {
    expect(parseBank(null)).toHaveLength(0);
    expect(parseBank('nope')).toHaveLength(0);
  });
});

describe('a paper is a deterministic pick', () => {
  it('takes one subject and stops at the marks', () => {
    const paper = pickPaper(bank, { subject: 'বিজ্ঞান', marks: 5 });
    expect(paper.map((q) => q.prompt)).toEqual(['দ্রুতি ও বেগের পার্থক্য লেখো।']);
  });

  it('skips a question that would overflow the target instead of stopping', () => {
    const paper = pickPaper(bank, { marks: 4 });
    expect(paper.map((q) => q.marks)).toEqual([3]);
  });

  it('honours a count and the same bank gives the same paper twice', () => {
    expect(pickPaper(bank, { count: 2 })).toEqual(pickPaper(bank, { count: 2 }));
    expect(pickPaper(bank, { count: 2 })).toHaveLength(2);
  });

  it('writes the paper with the marks in the margin', () => {
    const lines = paperLines(pickPaper(bank, { subject: 'গণিত' }));
    expect(lines[0]).toContain('১০'.replace('১০', '10'));
    expect(lines.join('\n')).toContain('[10]');
  });
});

describe('an essay gets its three parts', () => {
  it('writes a Bengali scaffold with every heading and its guide', () => {
    const lines = essayLines('বাংলাদেশের নদী');
    expect(lines[0]).toBe('রচনা: বাংলাদেশের নদী');
    for (const part of ESSAY_PARTS) expect(lines.join('\n')).toContain(part.heading);
    expect(lines.join('\n')).toContain('২৫০–৩০০');
  });

  it('writes an English scaffold when the class is in English', () => {
    const lines = essayLines('The rivers of Bangladesh', 'en');
    expect(lines[0]).toBe('Essay: The rivers of Bangladesh');
    expect(lines.join('\n')).toContain('Introduction');
  });

  it('an empty topic still makes a usable sheet', () => {
    expect(essayLines('   ')[0]).toBe('রচনা: বিষয়');
  });
});

describe('a bank leaves as a CSV the teacher can open', () => {
  it('quotes every cell and escapes a quote inside one', () => {
    const csv = bankCsv(parseBank([{ prompt: 'বলো "হ্যাঁ"', marks: 2 }]));
    expect(csv.split('\n')[0]).toBe('"id","subject","chapter","marks","prompt","answer"');
    expect(csv).toContain('"বলো ""হ্যাঁ"""');
  });
});

describe('a sheet lands on the board in one undo step', () => {
  it('writes the paper as one text block and one undo removes it', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    const made = classroom.writeSheet(paperLines(bank));
    expect(made).toHaveLength(1);
    expect(made[0].text).toContain('প্রশ্নপত্র');
    expect(made[0].text.split('\n').length).toBeGreaterThan(3);
    classroom.board.undo();
    expect(classroom.snapshot().objects.filter((o) => !(o as { deleted?: boolean }).deleted)).toHaveLength(0);
  });

  it('writes nothing for an empty sheet rather than an empty box', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    expect(classroom.writeSheet([])).toHaveLength(0);
  });
});
