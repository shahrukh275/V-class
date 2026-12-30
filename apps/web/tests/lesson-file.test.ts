import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import {
  LESSON_FILE_FORMAT,
  LessonFileError,
  lessonFileName,
  parseLessonFile,
  toLessonFile,
} from '../src/engine/lesson-file';

const classroom = () => {
  const c = new Classroom();
  c.chalk([{ x: 100, y: 100 }, { x: 200, y: 160 }, { x: 260, y: 120 }]);
  c.say('৩x + ৪ = ১৯ লিখো');
  return c;
};

describe('lesson file', () => {
  it('round-trips a lesson with its board intact', () => {
    const c = classroom();
    const before = c.snapshot();
    const text = JSON.stringify(toLessonFile(before, 'বাংলা ১ম — গদ্য'));
    const file = parseLessonFile(text);
    expect(file.title).toBe('বাংলা ১ম — গদ্য');
    expect(file.snapshot.objects).toHaveLength(before.objects.length);
    const reopened = new Classroom();
    reopened.load(file.snapshot);
    expect(reopened.board.live().map((o) => o.id)).toEqual(c.board.live().map((o) => o.id));
    expect(reopened.board.live().map((o) => o.type)).toEqual(c.board.live().map((o) => o.type));
  });

  it('keeps the tape when it is given', () => {
    const c = classroom();
    const file = toLessonFile(c.snapshot(), 'x', [{ at: 1 }]);
    expect(parseLessonFile(JSON.stringify(file)).tape).toEqual([{ at: 1 }]);
  });

  it('refuses text that is not a lesson file', () => {
    expect(() => parseLessonFile('not json')).toThrow(LessonFileError);
    expect(() => parseLessonFile('{}')).toThrow(/V-Class/);
    expect(() => parseLessonFile(JSON.stringify({ format: LESSON_FILE_FORMAT, version: 9 }))).toThrow(
      /version|সংস্করণ/,
    );
    expect(() =>
      parseLessonFile(JSON.stringify({ format: LESSON_FILE_FORMAT, version: 1, snapshot: {} })),
    ).toThrow(/board|বোর্ড/);
    expect(() =>
      parseLessonFile(
        JSON.stringify({ format: LESSON_FILE_FORMAT, version: 1, snapshot: { schema: 2, objects: [] } }),
      ),
    ).toThrow(/schema|সংস্করণ/);
  });

  it('names the file after the lesson and strips what a file system refuses', () => {
    expect(lessonFileName('বাংলা ১ম')).toBe('বাংলা-১ম.vclass.json');
    expect(lessonFileName('a/b:c*d?')).toBe('a-b-c-d-.vclass.json');
    expect(lessonFileName('   ')).toBe('vclass-lesson.vclass.json');
  });
});
