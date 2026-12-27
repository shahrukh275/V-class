import { describe, expect, test } from 'vitest';
import { filterLessons, lessonTitle, whenLabel } from '../src/lessons';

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
