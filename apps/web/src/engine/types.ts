/** Shared classroom domain types. No React, no DOM: the engine is portable to the Tauri shell. */
import type { PlotSpec } from './math/plot';

import type { AnnotationStroke } from './annotate';
export type Lang = 'bn' | 'en' | 'mixed';
export type BoardTheme = 'white' | 'black' | 'green' | 'navy';

/** What is printed on the board surface: a grid, ruled lines, dots, or nothing. */
export type BoardWallpaper = 'grid' | 'ruled' | 'dots' | 'plain';

export type BoardObjectType = 'text' | 'equation' | 'shape' | 'plot' | 'image' | 'stroke' | 'figure' | 'table' | 'book';

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'square' | 'circle' | 'triangle' | 'numberline' | 'protractor' | 'ruler';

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
  /** a side note: the text is drawn on a sticky card, so it stays readable on any board */
  note?: boolean;
}

/** Free-hand chalk: points in board units, drawn as one polyline. */
export interface StrokeSpec {
  points: { x: number; y: number }[];
  width: number;
}

/** A measured figure: the engine solves the geometry, the renderer only draws the result. */
export type FigureKind = 'triangle' | 'rectangle' | 'square' | 'circle' | 'parabola' | 'hyperbola' | 'ellipse';

export interface FigureSpec {
  kind: FigureKind;
  /** vertices in local units, origin at the top-left of the figure box */
  points: { x: number; y: number }[];
  /** the true length of each side, in the unit the teacher spoke (cm, m, unit) */
  sideLabels: string[];
  radius?: number;
  /** vertex index carrying a right-angle marker, when the sides really make one */
  rightAngleAt?: number | null;
  /** the true measurements, so a saved lesson can be re-drawn without the original sentence */
  sizes: number[];
  /** open curves (parabola, hyperbola, ellipse), one polyline per branch */
  curves?: { x: number; y: number }[][];
  /** dashed reference lines such as axes or asymptotes, in figure units */
  guides?: { x1: number; y1: number; x2: number; y2: number; dash?: string }[];
  /** the equation printed above a conic */
  caption?: string;
}

/** A table is one block: every cell moves with it and one undo takes the whole table back. */
export interface TableSpec {
  rows: number;
  cols: number;
  /** row-major cells; a short list is padded with empty cells when drawn */
  cells: string[];
  /** the first row is painted as a heading */
  header: boolean;
}

export type BookKind = 'pdf' | 'pptx' | 'docx';
/** Which side of the board the book is parked on; 'free' keeps the dragged position. */
export type BookDock = 'left' | 'right' | 'top' | 'bottom' | 'center' | 'free';

/** A PDF, PPTX or DOCX rendered page by page into one animated board block. */
export interface BookSpec {
  kind: BookKind;
  title: string;
  /** JPEG/PNG data URLs, one per page; the renderer never parses the original document */
  pages: string[];
  /** zero-based page shown to the class */
  page: number;
  dock: BookDock;
  /** advance without a button; the teacher view runs the clock */
  auto: boolean;
}

export interface BoardObject {
  id: string;
  type: BoardObjectType;
  /** sampled curve and window, for plot objects (see engine/math/plot.ts) */
  plot?: PlotSpec | null;
  /** imported image as a data URL; never a remote URL, so a saved lesson stays offline */
  image?: { src: string; alt: string } | null;
  /** free-hand chalk polyline */
  stroke?: StrokeSpec | null;
  /** a solved, measured figure */
  figure?: FigureSpec | null;
  /** a movable table block */
  table?: TableSpec | null;
  /** a PDF or PPTX book, one page at a time */
  book?: BookSpec | null;
  /** this arrow keeps its ends on two objects and follows them (ADR-112) */
  connector?: {
    from: string;
    to: string;
    /** a straight segment (default), an L that turns once (ADR-124), or a curve through that corner (ADR-148) */
    route?: 'straight' | 'elbow' | 'curve';
    /** the elbow's polyline (or the curve's three points), 0..1 inside the box, so the painter needs no engine call */
    points?: { x: number; y: number }[] | null;
    /** a caption printed beside the line */
    caption?: string;
  } | null;
  /** a picture clipped to this shape's outline, so a diagram can hold a real photo (ADR-115) */
  fill?: { src: string; alt: string } | null;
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

/** What a pointer does on the board: pick and move, pan, rub out, chalk, highlight, point, or drop a note. */
export type BoardTool = 'select' | 'pan' | 'duster' | 'chalk' | 'highlighter' | 'laser' | 'note';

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
  /** viewport zoom and horizontal pan (ADR-083); absent means 100 % at x=0 */
  zoom?: number;
  panX?: number;
  dictation?: boolean;
  boardTheme?: BoardTheme;
  wallpaper?: BoardWallpaper;
  /** Hand-drawn shapes are straightened as the pen lifts; absent means yes, like a fresh class. */
  snapShapes?: boolean;
  /** Ink over the presented screen, in the shared 0..1000 square. */
  annotations?: AnnotationStroke[];
  /** y lines that cut the written page into pages for the sorter (ADR-110). */
  pageBreaks?: number[];
  /** appearance preset id (engine/look.ts) */
  look?: string;
  /** class name and paper shown on the student screen (ADR-063) */
  title?: string;
  subject?: string;
  /** the teacher's own photograph, a small data URL (ADR-064) */
  photo?: string;
  /** the silicon teacher is hidden from the student screen; board and voice carry the class (ADR-066) */
  teacherHidden?: boolean;
  /** the teacher is showing a screen (Zoom, Meet, a slide deck) instead of the camera (ADR-074) */
  presenting?: boolean;
  /** a lit circle on the board; the rest is dimmed for every viewer */
  spotlight?: { x: number; y: number; r: number } | null;
  /** the board is covered for students; the teacher keeps a dimmed working view */
  curtain?: boolean;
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
        | 'derivative'
        | 'integral'
        | 'limit'
        | 'series'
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
  | { kind: 'CYCLE_BOARD_THEME' }
  | { kind: 'SET_WALLPAPER'; wallpaper: BoardWallpaper }
  | { kind: 'SET_LOOK'; look: string }
  | { kind: 'CYCLE_LOOK' }
  | { kind: 'CYCLE_WALLPAPER' }
  | { kind: 'FIT_BOARD' }
  | { kind: 'NOTE'; x: number; y: number; text: string }
  | { kind: 'DISCUSSION' }
  | { kind: 'WRITE_MODE' }
  | { kind: 'CLEAR_BOARD' }
  | { kind: 'SET_TOOL'; tool: BoardTool }
  | { kind: 'CHALK'; points: { x: number; y: number }[] }
  | { kind: 'DUSTER'; rect: { x: number; y: number; w: number; h: number } }
  | { kind: 'DRAW_FIGURE'; figureKind: FigureKind; sizes: number[]; unit: string }
  | { kind: 'DRAW_TABLE'; rows: number; cols: number }
  | { kind: 'UNKNOWN'; text: string };

export type ActionResult =
  | { ok: true; action: Action; message: string; createdObjectId?: string }
  | { ok: false; action: Action; message: string; needsConfirmation?: boolean };
