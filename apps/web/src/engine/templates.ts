import type { NewObjectInput } from './board';

/** A ready-made arrangement of ordinary board objects: undo, move, save and replay all keep working. */
export interface BoardTemplate {
  id: 'lesson' | 'geometry' | 'science';
  bn: string;
  en: string;
  description: string;
  title: string;
  subject: string;
  blocks: (top: number) => NewObjectInput[];
}

const text = (value: string, x: number, y: number, w: number, h: number, fontSize = 30, note = false): NewObjectInput => ({
  type: 'text',
  text: value,
  x,
  y,
  w,
  h,
  style: { fontSize, ...(note ? { note: true } : {}) },
});

const heading = (value: string, y: number): NewObjectInput => text(value, 60, y, 1120, 54, 38);

export const TEMPLATES: BoardTemplate[] = [
  {
    id: 'lesson',
    bn: 'পাঠের খাতা',
    en: 'Lesson plan',
    description: 'শিরোনাম, লক্ষ্য, উদাহরণ ও শেষের প্রশ্ন · title, objective, example and exit ticket',
    title: 'আজকের পাঠ',
    subject: 'সাধারণ',
    blocks: (top) => [
      heading('আজকের পাঠ · Today’s lesson', top),
      text('শ্রেণি · Class: ______          তারিখ · Date: ______', 60, top + 78, 1120, 46, 26),
      text('শেখার লক্ষ্য · Learning objective', 60, top + 160, 1120, 46, 30),
      text('• ', 60, top + 214, 1120, 46, 28),
      text('উদাহরণ · Worked example', 60, top + 300, 1120, 46, 30),
      text('প্রশ্ন ১ · Question 1', 60, top + 420, 1120, 46, 28),
      text('প্রশ্ন ২ · Question 2', 60, top + 480, 1120, 46, 28),
      text('শেষের টিকিট · Exit ticket: একটি জিনিস লিখুন যা আজ শিখলেন।', 60, top + 600, 520, 130, 26, true),
    ],
  },
  {
    id: 'geometry',
    bn: 'জ্যামিতি খাতা',
    en: 'Geometry sheet',
    description: 'সংজ্ঞা, চিত্রের বৈশিষ্ট্য ও মাপার সারণি · definitions, properties and a measurement table',
    title: 'জ্যামিতি',
    subject: 'গণিত',
    blocks: (top) => [
      heading('জ্যামিতি · Geometry', top),
      text('সংজ্ঞা · Definition', 60, top + 86, 1120, 46, 30),
      text('বৈশিষ্ট্য · Properties', 60, top + 230, 1120, 46, 30),
      {
        type: 'table',
        x: 60,
        y: top + 300,
        w: 640,
        h: 260,
        table: { rows: 4, cols: 3, header: true, cells: ['চিত্র · Figure', 'বাহু · Sides', 'কোণ · Angles', 'বর্গ · Square', '৪', '৪', 'আয়ত · Rectangle', '৪', '৪', 'ত্রিভুজ · Triangle', '৩', '৩'] },
      },
      text('মাপ · Measurement: ______ cm', 760, top + 320, 420, 80, 28, true),
    ],
  },
  {
    id: 'science',
    bn: 'বিজ্ঞান খাতা',
    en: 'Science sheet',
    description: 'প্রশ্ন, সূত্র, একক ও পর্যবেক্ষণ · question, formula, units and observation',
    title: 'বিজ্ঞান',
    subject: 'বিজ্ঞান',
    blocks: (top) => [
      heading('বিজ্ঞান · Science', top),
      text('প্রশ্ন · Question', 60, top + 86, 1120, 46, 30),
      text('আমরা জানি · We know', 60, top + 190, 1120, 46, 28),
      text('সূত্র · Formula: ____________________', 60, top + 260, 1120, 46, 28),
      text('একক · Unit: ____________________', 60, top + 330, 1120, 46, 28),
      text('পর্যবেক্ষণ · Observation', 60, top + 430, 1120, 46, 30),
      text('সিদ্ধান্ত · Conclusion', 60, top + 540, 1120, 46, 30),
    ],
  },
];

export function templateById(id: string): BoardTemplate | null {
  return TEMPLATES.find((entry) => entry.id === id) ?? null;
}
