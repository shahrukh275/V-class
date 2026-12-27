/**
 * Lesson names and the small filter the teacher's library uses.
 *
 * A saved class must be findable a week later, so the name the teacher types wins; when they type
 * nothing the date is used, which is still better than "session-2026-12-27T10:00:00".
 */

export interface LessonSummary {
  id: string;
  title: string;
  updatedAt: number;
  /** How the class is filed. Blank when the teacher did not say. */
  subject?: string;
  level?: string;
  chapter?: string;
}

const MAX_TITLE = 120;

/** What to store as the title: the teacher's words, trimmed and bounded, or the date. */
export function lessonTitle(input: string, now: Date = new Date()): string {
  const clean = input.replace(/\s+/gu, ' ').trim().slice(0, MAX_TITLE);
  if (clean) return clean;
  return `ক্লাস ${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

/**
 * Matching ignores case and surrounding spaces; an empty query keeps everything. A teacher looking for
 * "সমীকরণ" should find a class filed under that chapter even when the name says something else.
 */
export function filterLessons(lessons: LessonSummary[], query: string): LessonSummary[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return lessons;
  return lessons.filter((lesson) =>
    [lesson.title, lesson.subject, lesson.level, lesson.chapter]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(needle)),
  );
}

/** "গণিত · নবম শ্রেণি · সমীকরণ" — only the parts the teacher filled in, never " · · ". */
export function filingLabel(lesson: Pick<LessonSummary, 'subject' | 'level' | 'chapter'>): string {
  return [lesson.subject, lesson.level, lesson.chapter]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' · ');
}

/** "আজ 10:42" for today, "27/12/2026" for older lessons — read at a glance, not parsed. */
export function whenLabel(updatedAt: number, now: Date = new Date()): string {
  const then = new Date(updatedAt);
  const sameDay =
    then.getFullYear() === now.getFullYear() && then.getMonth() === now.getMonth() && then.getDate() === now.getDate();
  if (sameDay) return then.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return then.toLocaleDateString();
}
