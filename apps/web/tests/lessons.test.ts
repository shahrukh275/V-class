import { describe, expect, test } from 'vitest';
import { filingLabel, filterLessons, lessonTitle, whenLabel, type LessonSummary } from '../src/lessons';

describe('naming and finding a saved lesson', () => {
  test("the teacher's name wins, trimmed, with repeated spaces collapsed", () => {
    expect(lessonTitle('   ত্রিকোণমিতি   ৮ম অধ্যায়  ')).toBe('ত্রিকোণমিতি ৮ম অধ্যায়');
    expect(lessonTitle('Physics — Newton\'s laws')).toBe("Physics — Newton's laws");
  });

  test('an empty name falls back to the date, never to a session id', () => {
    const title = lessonTitle('   ', new Date('2026-12-27T10:42:00'));
    expect(title).toContain('ক্লাস');
    expect(title).not.toContain('session-');
    expect(title.length).toBeGreaterThan(6);
  });

  test('a very long name is bounded so the list stays readable', () => {
    expect(lessonTitle('ক'.repeat(300)).length).toBe(120);
  });

  test('the filter ignores case and spaces, and an empty query keeps everything', () => {
    const lessons = [
      { id: 'a', title: 'ত্রিকোণমিতি — অধ্যায় ৮', updatedAt: 1 },
      { id: 'b', title: 'Physics: Newton laws', updatedAt: 2 },
      { id: 'c', title: 'বীজগণিত', updatedAt: 3 },
    ];
    expect(filterLessons(lessons, '')).toHaveLength(3);
    expect(filterLessons(lessons, '   ')).toHaveLength(3);
    expect(filterLessons(lessons, 'physics').map((l) => l.id)).toEqual(['b']);
    expect(filterLessons(lessons, '  NEWTON ').map((l) => l.id)).toEqual(['b']);
    expect(filterLessons(lessons, 'অধ্যায়').map((l) => l.id)).toEqual(['a']);
    expect(filterLessons(lessons, 'zzz')).toHaveLength(0);
  });

  test("today's lesson shows a time, an older one shows a date", () => {
    const now = new Date('2026-12-27T18:00:00');
    expect(whenLabel(new Date('2026-12-27T10:42:00').getTime(), now)).toMatch(/\d/);
    expect(whenLabel(new Date('2026-12-20T10:42:00').getTime(), now)).not.toEqual(
      whenLabel(new Date('2026-12-27T09:00:00').getTime(), now),
    );
  });
});

describe('filing a class under its subject, level and chapter', () => {
  test('the subtitle only shows the parts the teacher filled in', () => {
    expect(filingLabel({ subject: 'গণিত', level: 'নবম শ্রেণি', chapter: 'সমীকরণ' })).toBe(
      'গণিত · নবম শ্রেণি · সমীকরণ',
    );
    expect(filingLabel({ subject: 'গণিত', level: '  ', chapter: '' })).toBe('গণিত');
    expect(filingLabel({})).toBe('');
  });

  test('a search reaches the chapter even when the class name does not mention it', () => {
    const lessons: LessonSummary[] = [
      { id: 'a', title: 'আজকের ক্লাস', updatedAt: 3, subject: 'গণিত', chapter: 'সমীকরণ' },
      { id: 'b', title: 'Physics revision', updatedAt: 2, subject: 'পদার্থবিজ্ঞান', level: 'দশম' },
    ];
    expect(filterLessons(lessons, 'সমীকরণ').map((l) => l.id)).toEqual(['a']);
    expect(filterLessons(lessons, 'দশম').map((l) => l.id)).toEqual(['b']);
    expect(filterLessons(lessons, '  গণিত ').map((l) => l.id)).toEqual(['a']);
    expect(filterLessons(lessons, '')).toHaveLength(2);
  });

  test('a class with no labels is still found by its name', () => {
    const lessons: LessonSummary[] = [{ id: 'c', title: 'ত্রিকোণমিতি — অধ্যায় ৮', updatedAt: 1 }];
    expect(filterLessons(lessons, 'ত্রিকোণমিতি')).toHaveLength(1);
    expect(filterLessons(lessons, 'গণিত')).toHaveLength(0);
  });
});
