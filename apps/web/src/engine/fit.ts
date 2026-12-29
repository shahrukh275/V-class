import { BOARD_HEIGHT, BOARD_WIDTH } from './types';

/**
 * Line height a written line occupies, as a multiple of its font size. The renderer draws a
 * multi-line object with the same factor, so the fit is computed from the same number it draws with.
 */
export const LINE_FACTOR = 1.45;

/** A blackboard margin: nothing is written in the last few pixels of the edge. */
export const BOARD_MARGIN = 24;

/** Gap between two columns of written lines. */
export const COLUMN_GAP = 24;

/** Below this a line stops being readable from the back row, so the board scrolls instead. */
export const MIN_READABLE_FONT = 18;

/** A class never needs a line larger than this; past it the teacher is shouting. */
export const MAX_FONT = 56;

/** Four 296 px columns hold a spoken sentence without wrapping it. */
export const MAX_COLUMNS = 4;

/** Lines of text one column carries at a given font size. */
export function linesThatFit(fontSize: number): number {
  return Math.floor((BOARD_HEIGHT - BOARD_MARGIN * 2) / (fontSize * LINE_FACTOR));
}

export interface PageLayout {
  font: number;
  columns: number;
  rows: number;
  columnWidth: number;
}

/**
 * The page a board of `lines` written lines needs.
 *
 * A Class 9 lesson speaks 50–100 lines. Shrinking them all into one column would take the font under
 * 10 px, which nobody at the back reads; so a page that does not fit in one column continues in the
 * next, the way a blackboard is filled left to right. The font is the largest that keeps the lines
 * inside `MAX_COLUMNS` columns and never below `MIN_READABLE_FONT`; a page even four columns cannot
 * hold keeps the readable font and scrolls, which is honest — nobody reads 6 px.
 */
export function pageLayout(lines: number): PageLayout {
  const count = Math.max(1, Math.ceil(lines));
  const columnWidth = (BOARD_WIDTH - BOARD_MARGIN * 2 - COLUMN_GAP * (MAX_COLUMNS - 1)) / MAX_COLUMNS;
  for (let font = MAX_FONT; font > MIN_READABLE_FONT; font -= 1) {
    const rows = linesThatFit(font);
    const columns = Math.ceil(count / rows);
    if (columns <= MAX_COLUMNS) return { font, columns, rows, columnWidth };
  }
  const rows = linesThatFit(MIN_READABLE_FONT);
  return { font: MIN_READABLE_FONT, columns: Math.max(1, Math.ceil(count / rows)), rows, columnWidth };
}

/** Only the font, for a caller that wants the number rather than the layout. */
export function fitFontSize(lines: number): number {
  return pageLayout(lines).font;
}

/** The x of a column on the fitted page. */
export function columnX(column: number, layout: PageLayout): number {
  return BOARD_MARGIN + column * (layout.columnWidth + COLUMN_GAP);
}
