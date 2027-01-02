/**
 * The four board surfaces and the ink that reads on each of them (ADR-133). This lives in the engine, not in the
 * component, because the pair "surface + ink" is a legibility promise: `tests/board-contrast.test.ts` measures every
 * pair against WCAG AA and a palette edit that breaks it fails the build instead of reaching a classroom.
 */
import type { BoardTheme } from './types';

export interface BoardPalette {
  ink: string;
  grid: string;
  surface: string;
  frame: string;
  dust: boolean;
  label: string;
}

export const PALETTES: Record<BoardTheme, BoardPalette> = {
  white: { ink: '#12263a', grid: 'rgba(18,38,58,0.07)', surface: '#fbfaf6', frame: '#d8d3c4', dust: false, label: 'Whiteboard' },
  black: { ink: '#f7f7ef', grid: 'rgba(247,247,239,0.09)', surface: '#1e3b32', frame: '#6b4b2a', dust: true, label: 'Blackboard' },
  green: { ink: '#f2f8f1', grid: 'rgba(242,248,241,0.08)', surface: '#20492f', frame: '#7a5a33', dust: true, label: 'Green board' },
  navy: { ink: '#eef4ff', grid: 'rgba(238,244,255,0.08)', surface: '#16324f', frame: '#3f5d7d', dust: true, label: 'Navy board' },
};

/** The green an answer is written in: paper weight on the whiteboard, chalk weight on every dark board. */
export const ANSWER_INK = { paper: '#0b6b3a', board: '#8ef0b4' } as const;

/**
 * An answer is written green. A green that reads on paper is unreadable on a dark board, so the stored value is a
 * *role*, not a colour: an old class that saved the paper green still comes out legible on the blackboard.
 */
export function resolveInk(theme: BoardTheme, value?: string): string {
  if (value === ANSWER_INK.paper || value === ANSWER_INK.board) {
    return theme === 'white' ? ANSWER_INK.paper : ANSWER_INK.board;
  }
  return value || PALETTES[theme].ink;
}
