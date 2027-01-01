import { describe, expect, it } from 'vitest';
import { DEFAULT_RUBRIC, passMark, sanitiseRubric, weightedTotal, type MarkRow } from '../src/marks';

function row(quizPercent: number | null, homeworkPercent: number | null): Pick<MarkRow, 'quiz' | 'homework'> {
  return {
    quiz: { answered: quizPercent === null ? 0 : 4, correct: 3, of: 4, percent: quizPercent },
    homework: { handedIn: 0, ticked: 0, of: 2, percent: homeworkPercent },
  };
}

describe('the mark sheet preview', () => {
  it('weighs the same way the server does', () => {
    const rubric = { quizWeight: 60, homeworkWeight: 40, passPercent: 40 };
    // Amin: quiz 75, homework 100 → (75*60 + 100*40)/100 = 85
    expect(weightedTotal(row(75, 100), rubric)).toBe(85);
    // Karim answered the quiz badly and handed nothing in: both categories were set, so both count
    expect(weightedTotal(row(25, 0), rubric)).toBe(15);
  });

  it('leaves out a category the room never set', () => {
    const rubric = { quizWeight: 60, homeworkWeight: 40, passPercent: 40 };
    // no assignments at all: the quiz carries the whole mark
    expect(weightedTotal(row(50, null), rubric)).toBe(50);
    // no live quiz: the homework carries it
    expect(weightedTotal(row(null, 80), rubric)).toBe(80);
  });

  it('gives a name with no work no mark at all', () => {
    expect(weightedTotal(row(null, null), DEFAULT_RUBRIC)).toBeNull();
    expect(passMark(null, DEFAULT_RUBRIC)).toBe(false);
  });

  it('passes a total at the pass mark, not above it', () => {
    expect(passMark(40, DEFAULT_RUBRIC)).toBe(true);
    expect(passMark(39, DEFAULT_RUBRIC)).toBe(false);
  });

  it('keeps a hand-typed rubric inside 0..100 and refuses two empty weights', () => {
    expect(sanitiseRubric({ quizWeight: 130, homeworkWeight: -5, passPercent: 55.6 })).toEqual({
      quizWeight: 100,
      homeworkWeight: 0,
      passPercent: 56,
    });
    expect(sanitiseRubric({ quizWeight: 0, homeworkWeight: 0, passPercent: 40 }).quizWeight).toBe(50);
    expect(sanitiseRubric({ quizWeight: Number.NaN, homeworkWeight: 30, passPercent: 40 })).toEqual({
      quizWeight: 50,
      homeworkWeight: 30,
      passPercent: 40,
    });
  });
});
