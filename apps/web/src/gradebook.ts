import type { Attendee } from './attendance';
import type { MarkSheet } from './marks';
import type { Roster } from './roster';

/**
 * One student's whole subject picture: the roll, the quizzes, and the homework (ADR-116). It joins on the roll,
 * never on a typed name, so two students who share a name no longer collapse into one row.
 */
export interface QuizResult {
  /** the student's roster id when the paper was answered with a join code, else '' */
  studentId: string;
  name: string;
  score: number;
  of: number;
  title: string;
}

export interface HomeworkResult {
  studentId: string;
  name: string;
  done: number;
  of: number;
}

export interface GradebookInput {
  attendance?: Attendee[];
  quizzes?: QuizResult[];
  homework?: HomeworkResult;
}

export interface GradebookRow {
  id: string;
  roll: number;
  name: string;
  code: string;
  /** days marked present by the roll call, and how many times the student was marked absent */
  present: number;
  absent: number;
  /** the mean percentage across every quiz the class sat, or null when none is scored yet */
  quizPercent: number | null;
  quizzesTaken: number;
  homeworkDone: number;
  homeworkOf: number;
  /** the mean of the three parts that exist, or null when there is nothing to average */
  overallPercent: number | null;
}

const percent = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

export function buildGradebook(roster: Roster, input: GradebookInput = {}): GradebookRow[] {
  const attendance = input.attendance ?? [];
  const quizzes = input.quizzes ?? [];
  const homework = input.homework;

  return roster.entries.map((entry) => {
    const byId = (candidate: { studentId: string; name: string }) =>
      candidate.studentId ? candidate.studentId === entry.id : candidate.name === entry.name;

    const mine = attendance.filter((row) => row.name === entry.name);
    const present = mine.filter((row) => row.present).length;
    const absent = mine.filter((row) => !row.present).length;

    const myQuizzes = quizzes.filter(byId);
    const quizPercent = myQuizzes.length
      ? Math.round((myQuizzes.reduce((sum, quiz) => sum + (quiz.of > 0 ? quiz.score / quiz.of : 0), 0) / myQuizzes.length) * 1000) / 10
      : null;

    const done = homework ? (byId({ studentId: entry.id, name: entry.name }) ? homework.done : 0) : 0;
    const attendancePercent = percent(present, present + absent);

    const parts = [attendancePercent, quizPercent, homework ? percent(done, homework.of) : null].filter(
      (value): value is number => value !== null,
    );
    const overallPercent = parts.length ? Math.round((parts.reduce((sum, value) => sum + value, 0) / parts.length) * 10) / 10 : null;

    return {
      id: entry.id,
      roll: entry.roll,
      name: entry.name,
      code: entry.code,
      present,
      absent,
      quizPercent,
      quizzesTaken: myQuizzes.length,
      homeworkDone: done,
      homeworkOf: homework?.of ?? 0,
      overallPercent,
    };
  });
}

/**
 * The class's own mark sheet as gradebook input (ADR-118). `marks.ts` already merges the register, the quiz and the
 * homework per student name; this turns that into the roll's rows so a student sees one line for the whole subject.
 */
export function gradebookInputFromMarks(sheet: MarkSheet): GradebookInput {
  const attendance: Attendee[] = [];
  const quizzes: QuizResult[] = [];
  const homework = { studentId: '', name: '', done: 0, of: sheet.homework.of };
  let handedIn = 0;

  for (const row of sheet.rows) {
    if (row.roll !== 'unknown') {
      attendance.push({
        name: row.student,
        firstAt: 0,
        lastAt: 0,
        present: row.roll === 'present',
        checked: true,
      });
    }
    if (row.quiz.of > 0 && row.quiz.answered > 0) {
      quizzes.push({
        studentId: '',
        name: row.student,
        score: row.quiz.correct,
        of: row.quiz.of,
        title: sheet.quiz.title,
      });
    }
    handedIn = Math.max(handedIn, row.homework.handedIn);
  }
  return { attendance, quizzes, homework: { ...homework, done: handedIn } };
}

export function gradebookCsv(rows: GradebookRow[]): string {
  const header = 'roll,name,present,absent,quiz_percent,quizzes,homework_done,homework_of,overall_percent';
  const body = rows.map((row) =>
    [
      row.roll,
      `"${row.name.replace(/"/g, '""')}"`,
      row.present,
      row.absent,
      row.quizPercent ?? '',
      row.quizzesTaken,
      row.homeworkDone,
      row.homeworkOf,
      row.overallPercent ?? '',
    ].join(','),
  );
  return `${[header, ...body].join('\n')}\n`;
}

/** The class average, so a teacher can see the class and not only the children. */
export function classAverage(rows: GradebookRow[]): number | null {
  const scored = rows.map((row) => row.overallPercent).filter((value): value is number => value !== null);
  if (scored.length === 0) return null;
  return Math.round((scored.reduce((sum, value) => sum + value, 0) / scored.length) * 10) / 10;
}
