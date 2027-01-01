/**
 * A question bank that lives on the teacher's own device, and the essay scaffold that turns a topic into the
 * three paragraphs an NCTB answer needs. Nothing here is graded and nothing is uploaded: the bank is a list
 * the teacher typed, a paper is a deterministic pick from it, and an essay skeleton is a set of headings with
 * the sentence starters a student has to finish.
 */
export interface BankQuestion {
  id: string;
  subject: string;
  chapter: string;
  marks: number;
  prompt: string;
  answer?: string;
}

export interface EssayPart {
  heading: string;
  guide: string;
}

export const ESSAY_PARTS: EssayPart[] = [
  { heading: 'ভূমিকা', guide: 'বিষয়টি কী, কেন গুরুত্বপূর্ণ — দুই বাক্যে।' },
  { heading: 'মূল অংশ', guide: 'তিনটি কারণ বা দৃষ্টান্ত, প্রতিটির সঙ্গে একটি উদাহরণ।' },
  { heading: 'উপসংহার', guide: 'শুরুর বাক্যটি অন্যভাবে, এবং একটি সুপারিশ।' },
];

export const ESSAY_PARTS_EN: EssayPart[] = [
  { heading: 'Introduction', guide: 'What the topic is and why it matters — in two sentences.' },
  { heading: 'Body', guide: 'Three reasons or examples, each with one concrete instance.' },
  { heading: 'Conclusion', guide: 'The opening sentence in other words, plus one recommendation.' },
];

const clean = (value: unknown, limit: number): string =>
  typeof value === 'string' ? value.trim().slice(0, limit) : '';

/** A bank file is data, so every field is repaired or dropped — never trusted. */
export function parseBank(value: unknown): BankQuestion[] {
  const list = Array.isArray(value) ? value : (value as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list)) return [];
  const out: BankQuestion[] = [];
  list.slice(0, 2000).forEach((raw, index) => {
    if (!raw || typeof raw !== 'object') return;
    const item = raw as Partial<BankQuestion>;
    const prompt = clean(item.prompt, 400);
    if (!prompt) return;
    const marks = Number(item.marks);
    out.push({
      id: clean(item.id, 40) || `q-${index + 1}`,
      subject: clean(item.subject, 40),
      chapter: clean(item.chapter, 80),
      marks: Number.isFinite(marks) && marks > 0 && marks <= 100 ? Math.round(marks) : 1,
      prompt,
      answer: clean(item.answer, 2000) || undefined,
    });
  });
  return out;
}

/**
 * A paper: the questions of one subject (or all), in the order they were written, until the marks run out.
 * Deterministic on purpose — the same bank and the same target always make the same paper, so a teacher can
 * print it twice and get the same sheet.
 */
export function pickPaper(bank: BankQuestion[], options: { subject?: string; marks?: number; count?: number } = {}): BankQuestion[] {
  const subject = options.subject?.trim();
  const pool = subject ? bank.filter((question) => question.subject === subject) : bank;
  const limit = Number.isFinite(options.marks) && (options.marks ?? 0) > 0 ? (options.marks as number) : Infinity;
  const count = Number.isFinite(options.count) && (options.count ?? 0) > 0 ? (options.count as number) : Infinity;
  const paper: BankQuestion[] = [];
  let total = 0;
  for (const question of pool) {
    if (paper.length >= count) break;
    if (total + question.marks > limit) continue;
    paper.push(question);
    total += question.marks;
  }
  return paper;
}

/** The essay scaffold as board lines: a title, then each heading with its instruction. */
export function essayLines(topic: string, lang: 'bn' | 'en' = 'bn'): string[] {
  const subject = topic.trim().slice(0, 120) || (lang === 'bn' ? 'বিষয়' : 'Topic');
  const parts = lang === 'bn' ? ESSAY_PARTS : ESSAY_PARTS_EN;
  const head = lang === 'bn' ? `রচনা: ${subject}` : `Essay: ${subject}`;
  const lines = [head, ''];
  parts.forEach((part, index) => {
    lines.push(`${index + 1}. ${part.heading}`);
    lines.push(`   ${part.guide}`);
    lines.push('');
  });
  lines.push(lang === 'bn' ? 'শব্দসংখ্যা: ২৫০–৩০০। প্রতিটি অনুচ্ছেদে একটি উদাহরণ দাও।' : 'Length: 250–300 words. Give one example in every paragraph.');
  return lines;
}

/** A paper as the board lines a teacher reads out, with the marks in the margin. */
export function paperLines(paper: BankQuestion[], lang: 'bn' | 'en' = 'bn'): string[] {
  if (paper.length === 0) return [];
  const total = paper.reduce((sum, question) => sum + question.marks, 0);
  const lines = [
    lang === 'bn' ? `প্রশ্নপত্র · মোট ${total} নম্বর` : `Question paper · ${total} marks`,
    '',
  ];
  paper.forEach((question, index) => {
    const tag = question.chapter ? ` (${question.chapter})` : '';
    lines.push(`${index + 1}. ${question.prompt}${tag}  [${question.marks}]`);
  });
  return lines;
}

export function bankCsv(bank: BankQuestion[]): string {
  const rows = [['id', 'subject', 'chapter', 'marks', 'prompt', 'answer']];
  for (const question of bank) {
    rows.push([question.id, question.subject, question.chapter, String(question.marks), question.prompt, question.answer ?? '']);
  }
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
}
