/** Shared classroom domain types. No React, no DOM: the engine is portable to the Tauri shell. */
import type { PlotSpec } from './math/plot';

export type Lang = 'bn' | 'en' | 'mixed';
export type BoardTheme = 'white' | 'black';

export type BoardObjectType = 'text' | 'equation' | 'shape' | 'plot' | 'image';

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'circle' | 'triangle' | 'numberline';

export interface Geometry {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  scale: number;
}

export interface BoardStyle {
  ink: string;
  width: number;
  fontSize: number;
  highlight: string | null;
  underline: boolean;
}

export interface BoardObject {
  id: string;
  type: BoardObjectType;
  /** sampled curve and window, for plot objects (see engine/math/plot.ts) */
  plot?: PlotSpec | null;
  /** imported image as a data URL; never a remote URL, so a saved lesson stays offline */
  image?: { src: string; alt: string } | null;
  /** plain text (text objects) or the original expression (equation objects) */
  text: string;
  /** KaTeX source for equation objects */
  latex: string | null;
  shape: ShapeKind | null;
  /** spoken handle: what the teacher can say to refer to this object */
  label: string;
  geometry: Geometry;
  style: BoardStyle;
  z: number;
  /** objects sharing a group move as one until ungrouped */
  group?: string | null;
  /** a locked object refuses pointer moves, resizes and turns; it can still be recoloured */
  locked?: boolean;
  version: number;
  createdAt: number;
  deleted: boolean;
}

export type WritingState = 'IDLE' | 'WRITING' | 'PAUSED' | 'RESUMING' | 'COMPLETED';

export type AvatarPose = 'idle' | 'walk' | 'write' | 'erase' | 'point' | 'talk';

export interface AvatarState {
  /** board-space x (0..BOARD_WIDTH) */
  x: number;
  /** board-space y; larger = nearer the viewer */
  y: number;
  /** -1 = behind the board plane (far), +1 = in front (near); used for scale */
  depth: number;
  /** degrees */
  rotation: number;
  facing: 'board' | 'students';
  pose: AvatarPose;
  /** board-space point the writing/pointing arm should aim at, when known */
  gesture?: { x: number; y: number } | null;
}

export interface WritingContext {
  state: WritingState;
  /** object currently being appended to, if any */
  cursorObjectId: string | null;
  lineIndex: number;
}

export interface ClassroomSnapshot {
  schema: 1;
  lang: Lang;
  objects: BoardObject[];
  avatar: AvatarState;
  writing: WritingContext;
  zCounter: number;
  idCounter: number;
  updatedAt: number;
  problem?: string | null;
  scroll?: number;
  dictation?: boolean;
  boardTheme?: BoardTheme;
}

export const BOARD_WIDTH = 1280;
export const BOARD_HEIGHT = 720;

/** Actions the intent parser can produce. Internal identifiers, never rendered to students. */
export type Action =
  | { kind: 'WRITING_START' }
  | { kind: 'WRITING_CONTINUE' }
  | { kind: 'WRITING_PAUSE' }
  | { kind: 'WRITING_RESUME' }
  | { kind: 'WRITING_STOP' }
  | { kind: 'DICTATE'; text: string }
  | { kind: 'ERASE_LAST_LINE' }
  | { kind: 'ERASE_REFERENCED'; query: string }
  | { kind: 'CORRECT_LAST' }
  | { kind: 'UNDO' }
  | { kind: 'REDO' }
  | {
      kind: 'MOVE';
      direction: 'left' | 'right' | 'up' | 'down' | 'front' | 'back' | 'center' | 'reset' | 'board' | 'students';
    }
  | { kind: 'ROTATE'; direction: 'left' | 'right' }
  /** draw a figure the class can refer to later */
  | { kind: 'DRAW'; shape: ShapeKind; label: string }
  /** point at a board object: a quoted label, or the newest object */
  | { kind: 'POINT'; query: string }
  /** graph a function from a spoken expression */
  | { kind: 'PLOT'; input: string }
  | {
      kind: 'MATH';
      op:
        | 'solve'
        | 'simplify'
        | 'expand'
        | 'factor'
        | 'evaluate'
        | 'mean'
        | 'median'
        | 'mode'
        | 'gcd'
        | 'lcm'
        | 'percent'
        | 'add'
        | 'subtract'
        | 'multiply'
        | 'divide'
        | 'square';
      input: string | null;
    }
  | { kind: 'SET_LANG'; lang: Lang }
  /** deterministic Class 9 science: a physics formula, a balanced chemical equation, or a glossary definition */
  | { kind: 'SCIENCE'; op: 'physics' | 'balance' | 'define' | 'molar' | 'higher' | 'chem'; input: string }
  /** teacher talking to the class: acknowledged, never written to the board */
  | { kind: 'TEACH'; text: string }
  | { kind: 'SET_DICTATION'; on: boolean }
  /** write a solution one line at a time, on the teacher's cue */
  | { kind: 'STEP_MODE'; on: boolean }
  /** write the next queued line of a step-by-step solution */
  | { kind: 'NEXT_LINE' }
  /** whiteboard or the school blackboard look */
  | { kind: 'SET_BOARD_THEME'; theme: BoardTheme }
  | { kind: 'UNKNOWN'; text: string };

export type ActionResult =
  | { ok: true; action: Action; message: string; createdObjectId?: string }
  | { ok: false; action: Action; message: string; needsConfirmation?: boolean };
