import { addStroke, parseAnnotations, type AnnotationStroke, type InkPoint } from './annotate';
import { readRoom, saveRoom } from './rooms';
import { addBreak, cleanBreaks, movePagePlan, pagesOf, removeBreak, type BoardPage } from './pages';
import type { ConnectorRoute } from './connectors';
import { buildManipulative, rotationsOf, type Manipulative, type ManipulativeOptions } from './manipulatives';
import { isPhotoDataUrl } from './avatar-photo';
import { rasterFillSrc, svgFillSrc } from './svg-fill';
import { dropBookText } from './book-text';
import { Board, type AlignMode, type DistributeAxis, type NewObjectInput } from './board';
import {
  BUILTIN_LETTERS,
  BUILTIN_TEMPLATES,
  bnDigit,
  learnDigit,
  learnLetter,
  loadTaught,
  loadTaughtLetters,
  recogniseDigit,
  recogniseLetter,
} from './handwriting';
import { commandToAction, matchCommands, type CustomCommand } from './commands';
import { isCancel, isConfirm, parseUtterance, type ParseResult } from './intent';
import { spokenMath } from './spoken';
import { looksMathematical, runMath, type MathOp, type MathOutcome } from './math';
import { parseTwoVar, solvePair, twoVarLatex } from './math/system';
import { solveThree, splitThree } from './math/three';
import { parseEquationWithVar, parseExpressionWithVar } from './math/parser';
import { polyToLatex } from './math/poly';
import { spokenMathToLatex } from './math/dictate';
import { plotFunction } from './math/plot';
import type { Action, ActionResult, AvatarPose, AvatarState, BoardObject, BoardTheme, BoardTool, BoardWallpaper, BookDock, BookKind, BookSpec, ClassroomSnapshot, FigureKind, Lang, ShapeKind } from './types';
import { BOARD_MARGIN, LINE_FACTOR, columnX, pageLayout } from './fit';
import { LOOKS, lookById, nextLook, type TeacherLook } from './look';
import { BOARD_WIDTH, BOARD_HEIGHT } from './types';

import { WritingMachine } from './writing';
import { validateRemoteAction, type RemoteIntent, type RemoteMath } from './ai-client';
import { balanceEquation, chemNumeric, lookupDefinition, molarMass, solvePhysics, type ScienceOp } from './science';
import { higherMath } from './higher';
import { templateById } from './templates';
import { solveCircle, solveEllipse, solveHyperbola, solveParabola, solveRectangle, solveSquare, solveTriangle } from './geometry';

/** The rectangle a docked book occupies, in board units. */
type BookObjectGeometry = { x: number; y: number; w: number; h: number };

/** LaTeX → short readable text for teacher-facing messages (never shown to students). */
export function plainFromLatex(latex: string): string {
  // exponents first: SymPy writes x^{3}, which would otherwise break the fraction pattern
  return latex
    .replace(/\\text\{([^{}]*)\}/g, '$1')
    // an operator the activity list reads aloud stops looking like source: ∫, ∞, →, and the function names
    .replace(/\\int/g, '∫')
    .replace(/\\infty/g, '∞')
    .replace(/\\to/g, '→')
    .replace(/\\lim/g, 'lim')
    .replace(/\\(sinh|cosh|tanh|arcsin|arccos|arctan|sin|cos|tan|cot|sec|csc|ln|log|exp)/g, '$1')
    .replace(/\\mathrm\{([^{}]*)\}/g, '$1')
    .replace(/\^\{([^{}]*)\}/g, '^$1')
    .replace(/_\{([^{}]*)\}/g, '_$1')
    .replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)')
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\pm/g, '±')
    .replace(/\\pi/g, 'pi')
    .replace(/\\left|\\right/g, '')
    .replace(/\\(?:quad|qquad|;|,|!| )/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A confirmed destructive action becomes a normal parse result so callers see one shape. */
function confirmedParse(action: Action, reason: string): ParseResult {
  return { actions: [action], confidence: 1, needsConfirmation: false, reason, speech: 'action' };
}

/** "x + y = 5, x - y = 1" → the two equations the teacher said in one breath. */
export function splitPair(src: string): [string, string] | null {
  const parts = src
    .split(/[,;]|\band\b|\bএবং\b/u)
    .map((part) => part.trim())
    .filter((part) => (part.match(/=/g) ?? []).length === 1);
  return parts.length >= 2 ? [parts[0], parts[1]] : null;
}

export interface ClassroomEvent {
  at: number;
  kind: 'action' | 'error' | 'info' | 'confirm';
  message: string;
  transcript?: string;
  action?: Action;
}

export interface AvatarView extends AvatarState {
  /** convenience for the renderer */
  scale: number;
}

const AVATAR_DEFAULT: AvatarState = { x: BOARD_WIDTH - 250, y: BOARD_HEIGHT, depth: 0, rotation: 0, facing: 'students', pose: 'idle' };

/**
 * The authoritative classroom state. Both the teacher view and the student view render from this.
 * Actions are validated here; the UI never mutates the board directly.
 */
/** The operations the TypeScript engine owns; anything else needs the AI service. */
const LOCAL_MATH_OPS = new Set<string>([
  'solve',
  'simplify',
  'expand',
  'factor',
  'evaluate',
  'mean',
  'median',
  'mode',
  'add',
  'subtract',
  'multiply',
  'divide',
  'square',
  'derivative',
  'integral',
  'det',
  'inverse',
  'rank',
  'dot',
  'cross',
  'magnitude',
  'unit',
  'angle',
  'limit',
  'series',
]);
const BOTH_SIDES_OPS = new Set<string>(['add', 'subtract', 'multiply', 'divide', 'square']);

const HEX = /^#[0-9a-f]{6}$/i;

export class Classroom {
  readonly board = new Board();
  readonly writing = new WritingMachine();
  lang: Lang = 'bn';
  boardTheme: BoardTheme = 'black';
  wallpaper: BoardWallpaper = 'grid';
  /**
   * Hand-drawn shapes are straightened as the pen lifts (engine/shape-recognize.ts). On by default
   * because a recognised stroke is an undo away from the teacher's own hand; off for a teacher who
   * wants every mark to stay exactly as drawn.
   */
  snapShapes = true;
  /** Ink laid over the presented screen; it belongs to the presentation, not to the board. */
  annotations: AnnotationStroke[] = [];
  /** The room this class belongs to; several rooms can live in one tab. */
  room = 'classroom';
  /** y lines that cut the written page into pages (ADR-110). */
  pageBreaks: number[] = [];
  /**
   * A page edit changes the seams, and the seams are not part of the board's own history. Each edit is recorded
   * against the board depth it sits at, so undo and redo take the seams with them instead of leaving a seam
   * cutting through a block.
   */
  private seamSteps: { depth: number; before: number[]; after: number[] }[] = [];
  /** what the class is called and which paper it is, shown on the student screen (ADR-063) */
  title = '';
  subject = '';
  /** the teacher's own photograph, as a small data URL; empty draws the illustrated figure (ADR-064) */
  photo = '';
  /**
   * False hides the silicon teacher from the student screen entirely: the board keeps writing and the
   * class keeps hearing the real teacher, so a voice-only lesson needs no figure (ADR-066).
   */
  teacherHidden = false;
  /**
   * True while the teacher's own screen (a Zoom/Meet call, a slide deck, a WhatsApp window) is on the
   * student stage instead of their camera. The camera may still be off; this is only what is shown.
   */
  presenting = false;
  /** a lit circle on the shared board; null means the board is fully visible */
  spotlight: { x: number; y: number; r: number } | null = null;
  /** true hides the board from every student while the teacher keeps a dimmed working view */
  curtain = false;

  /** appearance preset id — the look the 2D figure and the 3D rig both paint from (ADR-061) */
  look: string = LOOKS[0].id;
  /** what a pointer does on the board: pick and move, rub out with the duster, or chalk free-hand */
  tool: BoardTool = 'select';
  /** true: everything said while writing goes to the board. false: only explicit board markers write. */
  dictationMode = true;
  /** write a solution one line at a time, on the teacher's cue */
  stepwise = false;
  private pendingLines: NewObjectInput[] = [];
  log: ClassroomEvent[] = [];
  /** the teacher's own voice commands; they are matched before the built-in phrases */
  private commands: CustomCommand[] = [];
  /** action waiting for a yes/no from the teacher (destructive actions only) */
  private pending: Action | null = null;

  private avatar: AvatarState = { ...AVATAR_DEFAULT };
  private poseUntil = 0;
  private pose: AvatarPose = 'idle';
  private listeners = new Set<() => void>();
  private selection: string[] = [];
  /** The teacher chose a block and is about to tap its new place on the board. */
  private placing = false;
  /** Where the next dictated line starts; null means the next free line. */
  private writeCursor: { x: number; y: number } | null = null;
  /** The teacher pressed "write here" and the next tap sets the cursor. */
  private placingWrite = false;
  /** monotonic counter used by React's useSyncExternalStore */
  private revisionCounter = 0;

  /**
   * The hardware profile decides how many board objects this machine should carry (ADR-028). The
   * refusal is explicit rather than silent: a teacher who loses a line must know why.
   */
  setObjectLimit(limit: number | null) {
    this.board.setLimit(limit);
    this.emit();
  }

  get objectLimit(): number | null {
    return this.board.limit;
  }

  /** Ink that reads on the current surface: navy on the whiteboard, chalk on every dark board. */
  private inkColour(): string {
    return this.boardTheme === 'white' ? '#12263a' : '#f7f7ef';
  }

  /** The green an answer is written in; a dark green on white, a light green on a dark board. */
  private resultInk(): string {
    return this.boardTheme === 'white' ? '#0b6b3a' : '#8ef0b4';
  }

  /** The student screen names the class, so a student opening the link knows what they joined. */
  setTitle(title: string): void {
    const next = title.trim().slice(0, 60);
    if (next === this.title) return;
    this.title = next;
    this.emit();
  }

  /**
   * True when the teacher is shown as themselves. The photo must already be a downscaled data URL —
   * `engine/avatar-photo.ts` owns that work, and a value that is not one is refused rather than rendered.
   */
  setPhoto(photo: string): boolean {
    if (photo === '') {
      if (!this.photo) return false;
      this.photo = '';
      this.emit();
      return true;
    }
    if (!isPhotoDataUrl(photo) || photo === this.photo) return false;
    this.photo = photo;
    this.emit();
    return true;
  }

  /**
   * Show or hide the silicon teacher on the student screen (ADR-066). Hiding it changes nothing else:
   * the board, the writing and the relayed voice carry the lesson on their own.
   */
  setTeacherHidden(hidden: boolean): boolean {
    if (hidden === this.teacherHidden) return false;
    this.teacherHidden = hidden;
    this.emit();
    return true;
  }

  /** Show (or stop showing) the teacher's screen on the student stage (ADR-074). */
  setPresenting(on: boolean): boolean {
    if (on === this.presenting) return false;
    this.presenting = on;
    this.emit();
    return true;
  }

  setSpotlight(x: number, y: number, r = 180): void {
    this.spotlight = {
      x: Math.max(0, Math.min(1280, Math.round(x))),
      y: Math.max(0, Math.min(720, Math.round(y))),
      r: Math.max(40, Math.min(600, Math.round(r))),
    };
    this.emit();
  }

  clearSpotlight(): void {
    if (!this.spotlight) return;
    this.spotlight = null;
    this.emit();
  }

  /** Cover the board for students without changing a single object. */
  setCurtain(on: boolean): void {
    if (this.curtain === on) return;
    this.curtain = on;
    this.note(on ? 'board curtain closed' : 'board curtain opened', 'info');
    this.emit();
  }

  toggleCurtain(): void {
    this.setCurtain(!this.curtain);
  }

  setSubject(subject: string): void {
    const next = subject.trim().slice(0, 40);
    if (next === this.subject) return;
    this.subject = next;
    this.emit();
  }

  setBoardTheme(theme: BoardTheme): void {
    if (this.boardTheme === theme) return;
    this.boardTheme = theme;
    this.emit();
  }

  /** The four board looks, in the order a teacher would cycle them. */
  static readonly THEMES: BoardTheme[] = ['black', 'white', 'green', 'navy'];

  /** What is printed on the surface, in the order a teacher would cycle it. */
  static readonly WALLPAPERS: BoardWallpaper[] = ['grid', 'ruled', 'dots', 'plain'];

  /** One finished mark over the presented screen, in the shared 0..1000 square. */
  annotate(points: InkPoint[], ink = '#ef4444'): void {
    const next = addStroke(this.annotations, points, ink);
    if (next === this.annotations) return;
    this.annotations = next;
    this.emit();
  }

  /** Ink never outlives the screen it was drawn on. */
  clearAnnotations(): void {
    if (this.annotations.length === 0) return;
    this.annotations = [];
    this.emit();
  }

  /** Straighten the next hand-drawn shape, or leave every mark exactly as drawn. */
  setSnapShapes(on: boolean): void {
    if (this.snapShapes === on) return;
    this.snapShapes = on;
    this.emit();
  }

  setWallpaper(wallpaper: BoardWallpaper): void {
    if (this.wallpaper === wallpaper) return;
    this.wallpaper = wallpaper;
    this.emit();
  }

  cycleWallpaper(): BoardWallpaper {
    const at = Classroom.WALLPAPERS.indexOf(this.wallpaper);
    const next = Classroom.WALLPAPERS[(at + 1) % Classroom.WALLPAPERS.length];
    this.setWallpaper(next);
    return next;
  }

  /** The current appearance, resolved to colours and shapes. */
  teacherLook(): TeacherLook {
    return lookById(this.look);
  }

  /** An unknown id is ignored rather than reset, so a typo never wipes the teacher's choice. */
  setLook(id: string): void {
    const look = LOOKS.find((l) => l.id === id);
    if (!look || this.look === look.id) return;
    this.look = look.id;
    this.emit();
  }

  cycleLook(): TeacherLook {
    const look = nextLook(this.look);
    this.setLook(look.id);
    return look;
  }

  /**
   * A side note the teacher drops anywhere on the board. A second note asked for the same spot slides
   * down until it is visible, so a spoken "নোট লেখো" never hides the previous note under a new one.
   */
  placeNote(x: number, y: number, text: string): BoardObject {
    let at = y;
    for (let i = 0; i < 8; i += 1) {
      const clash = this.board
        .live()
        .some((o) => o.style.note && Math.abs(o.geometry.x - x) < 16 && Math.abs(o.geometry.y - at) < 16);
      if (!clash) break;
      at += 48;
    }
    const note = this.board.addNote(x, at, text);
    this.emit();
    return note;
  }

  cycleBoardTheme(): BoardTheme {
    const at = Classroom.THEMES.indexOf(this.boardTheme);
    const next = Classroom.THEMES[(at + 1) % Classroom.THEMES.length];
    this.setBoardTheme(next);
    return next;
  }

  setTool(tool: BoardTool): void {
    if (this.tool === tool) return;
    this.tool = tool;
    this.placing = false;
    this.placingWrite = false;
    this.emit();
  }

  /** The duster: wipe everything the rubber passed over, one undo step. */
  duster(rect: { x: number; y: number; w: number; h: number }): number {
    return this.board.eraseRegion(rect).length;
  }

  /** Wipe the whole board, one undo step. The voice path asks first; this is the button's direct call. */
  clearBoard(): number {
    const n = this.board.eraseAll();
    this.writing.setCursor(null);
    this.writeCursor = null;
    this.placingWrite = false;
    this.emit();
    return n;
  }

  /** Free-hand chalk, in board units. */
  chalk(points: { x: number; y: number }[]): BoardObject | null {
    const ink = this.inkColour();
    const obj = this.board.addStroke(points, 6, ink, this.snapShapes);
    if (obj) this.emit();
    return obj;
  }

  /**
   * Read a hand-written digit off the board (ADR-119). The stroke is replaced by a text object holding the digit
   * the teacher wrote — in Bengali glyphs by default, because the board is a Bengali classroom. It refuses
   * (`null`) when the matcher is not sure, and the ink stays: a wrong digit is worse than no digit. One undo
   * brings the stroke back.
   */
  readHandwriting(id: string, options: { bengali?: boolean } = {}): { digit: number; text: string } | null {
    const obj = this.board.live().find((item) => item.id === id);
    if (!obj || obj.type !== 'stroke' || !obj.stroke) return null;
    const templates = [...BUILTIN_TEMPLATES, ...loadTaught(this.room)];
    const guess = recogniseDigit([obj.stroke.points], templates);
    if (!guess) return null;
    const text = options.bengali === false ? String(guess.digit) : bnDigit(guess.digit);
    if (!this.swapStrokeForText(obj, text, 72, 90, 110)) return null;
    return { digit: guess.digit, text };
  }

  /**
   * Read a hand-written capital off the board. It is the digit reader with the letter alphabet, because a
   * single upright stroke is a `1` or an `I` and only the teacher knows which — and it refuses the same way,
   * leaving the ink when the hand does not clearly match one capital.
   */
  readLetter(id: string): { letter: string; text: string } | null {
    const obj = this.board.live().find((item) => item.id === id);
    if (!obj || obj.type !== 'stroke' || !obj.stroke) return null;
    const guesses = [...BUILTIN_LETTERS, ...loadTaughtLetters(this.room)];
    const guess = recogniseLetter([obj.stroke.points], guesses);
    if (!guess) return null;
    if (!this.swapStrokeForText(obj, guess.letter, 84, 110, 120)) return null;
    return { letter: guess.letter, text: guess.letter };
  }

  /** Replace a chalk stroke with the text it was read as, as **one** history entry: one undo returns the ink. */
  private swapStrokeForText(obj: BoardObject, text: string, fontSize: number, w: number, h: number): boolean {
    this.board.eraseIds([obj.id]);
    const added = this.board.add(
      {
        type: 'text',
        text,
        style: { fontSize },
        x: obj.geometry.x,
        y: obj.geometry.y,
        w,
        h,
      },
      false,
    );
    if (!added) return false;
    this.emit();
    return true;
  }

  /**
   * Teach the recogniser this stroke as `symbol` — a digit `0`–`9` or a capital `A`–`Z` — so the teacher's own
   * hand is recognised next time.
   */
  teachHandwriting(id: string, symbol: number | string): boolean {
    const obj = this.board.live().find((item) => item.id === id);
    if (!obj || obj.type !== 'stroke' || !obj.stroke) return false;
    if (typeof symbol === 'number') {
      learnDigit(this.room, symbol, [obj.stroke.points]);
      return true;
    }
    learnLetter(this.room, symbol, [obj.stroke.points]);
    return true;
  }

  /** A broad translucent stroke for marking a line without hiding the writing under it. */
  highlight(points: { x: number; y: number }[]): BoardObject | null {
    const obj = this.board.addStroke(points, 22, 'rgba(250, 204, 21, 0.42)');
    if (obj) this.emit();
    return obj;
  }

  /**
   * A measured figure from the sizes the teacher spoke. The solver throws for an impossible shape,
   * so a "triangle" 1-1-9 is refused with a reason instead of drawn wrong.
   */
  drawFigure(kind: FigureKind, sizes: number[], unit = '', at?: { x: number; y: number }): BoardObject | Error {
    this.placingWrite = false;
    let spec;
    try {
      spec =
        kind === 'triangle'
          ? solveTriangle(sizes, unit)
          : kind === 'rectangle'
            ? solveRectangle(sizes, unit)
            : kind === 'square'
              ? solveSquare(sizes[0], unit)
              : kind === 'circle'
                ? solveCircle(sizes, unit)
                : kind === 'parabola'
                  ? solveParabola(sizes, unit)
                  : kind === 'hyperbola'
                    ? solveHyperbola(sizes, unit)
                    : solveEllipse(sizes, unit);
    } catch (err) {
      return err instanceof Error ? err : new Error('bad figure');
    }
    const label = spec.caption ?? `${kind} ${spec.sideLabels.join(' · ')}`;
    const spot = this.board.activeBook()
      ? this.board.writingSpot(520)
      : { x: 40, y: Math.max(this.board.scroll + 40, this.board.nextBottom(24)) };
    const x = Math.max(20, Math.min(BOARD_WIDTH - 520 - 20, at?.x ?? spot.x));
    const obj = this.board.add({
      type: 'figure',
      figure: spec,
      label,
      text: label,
      x,
      y: at?.y ?? spot.y,
      w: 520,
      h: 420,
    });
    this.emit();
    return obj;
  }

  /** A plain shape from the toolbar, placed in the visible part of the board. */
  drawShape(shape: ShapeKind, label: string, at?: { x: number; y: number }): BoardObject {
    this.placingWrite = false;
    const w = shape === 'numberline' ? 520 : shape === 'protractor' ? 360 : shape === 'ruler' ? 440 : shape === 'line' || shape === 'arrow' ? 320 : 260;
    const spot = this.board.activeBook()
      ? this.board.writingSpot(w)
      : { x: 40, y: Math.max(this.board.scroll + 60, this.board.nextBottom(24)) };
    const x = Math.max(20, Math.min(BOARD_WIDTH - w - 20, at?.x ?? spot.x));
    const obj = this.board.add({
      type: 'shape',
      shape,
      label,
      x,
      y: at?.y ?? spot.y,
      w,
      h: shape === 'numberline' ? 90 : shape === 'protractor' ? 200 : shape === 'ruler' ? 110 : shape === 'line' || shape === 'arrow' ? 60 : 220,
    });
    this.avatar = { ...this.avatar, facing: 'board' };
    this.setPose('write', 900);
    this.emit();
    return obj;
  }

  /** A table is one block: move it, turn it or erase it as a whole. */
  addTable(rows = 3, cols = 3, at?: { x: number; y: number }): BoardObject {
    this.placingWrite = false;
    const r = Math.max(1, Math.min(12, Math.round(rows)));
    const c = Math.max(1, Math.min(8, Math.round(cols)));
    const cells = Array.from({ length: r * c }, (_, i) => (i < c ? String(i + 1) : ''));
    const w = Math.max(360, c * 150);
    const h = Math.max(180, r * 64);
    const spot = this.board.activeBook()
      ? this.board.writingSpot(w)
      : { x: 40, y: Math.max(this.board.scroll + 60, this.board.nextBottom(24)) };
    const x = Math.max(20, Math.min(BOARD_WIDTH - w - 20, at?.x ?? spot.x));
    const obj = this.board.add({
      type: 'table',
      table: { rows: r, cols: c, cells, header: true },
      label: `table ${r}×${c}`,
      x,
      y: at?.y ?? spot.y,
      w,
      h,
    });
    this.emit();
    return obj;
  }

  /** Insert a ready-made lesson sheet as ordinary objects, in one undo step. */
  applyTemplate(id: string): BoardObject[] {
    const template = templateById(id);
    if (!template) return [];
    const top = Math.max(this.board.scroll + 40, this.board.nextBottom(36));
    const made = this.board.addMany(template.blocks(top));
    if (template.title) this.title = template.title;
    if (template.subject) this.subject = template.subject;
    this.selection = [];
    this.emit();
    return made;
  }

  /** The book a teacher imported, if one is on the board. */
  get book(): BookSpec | null {
    return this.bookObject()?.book ?? null;
  }

  get bookDock(): BookDock {
    return this.book?.dock ?? 'left';
  }

  /** The id of the open book object, which keys the device-local search index. */
  get bookId(): string | null {
    return this.bookObject()?.id ?? null;
  }

  private bookObject(): BoardObject | null {
    return this.board.activeBook();
  }

  /** A book parks on one side of the page; the other side is left for writing. */
  private bookGeometry(dock: BookDock, current?: BoardObject['geometry']): BookObjectGeometry {
    if (dock === 'free' && current) return { x: current.x, y: current.y, w: current.w, h: current.h };
    const pad = 24;
    if (dock === 'top') return { x: 40, y: this.board.scroll + pad, w: BOARD_WIDTH - 80, h: 320 };
    if (dock === 'bottom') return { x: 40, y: this.board.scroll + BOARD_HEIGHT - 320 - pad, w: BOARD_WIDTH - 80, h: 320 };
    if (dock === 'center') return { x: Math.round((BOARD_WIDTH - 760) / 2), y: this.board.scroll + pad, w: 760, h: 640 };
    const w = 560;
    const h = 620;
    return { x: dock === 'right' ? BOARD_WIDTH - w - 40 : 40, y: this.board.scroll + pad, w, h };
  }

  /**
   * Import a PDF or PPTX as one animated book block. Pages are already rendered to local images:
   * the board never stores the uploaded document and the renderer never parses it.
   */
  addBook(kind: BookKind, title: string, pages: string[], dock: BookDock = 'center'): BoardObject | Error {
    const clean = (title || kind.toUpperCase()).slice(0, 80);
    if (!pages.length) return new Error('the book has no page');
    if (pages.length > 24) return new Error('the book has too many pages (max 24)');
    let total = 0;
    for (const page of pages) {
      if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(page)) {
        return new Error('a book page is not a local image');
      }
      if (page.length > 3_500_000) return new Error('a book page is too large');
      total += page.length;
    }
    if (total > 14_000_000) return new Error('the book is too large for one classroom file');
    const existing = this.bookObject();
    const spec: BookSpec = { kind, title: clean, pages: [...pages], page: 0, dock, auto: false };
    if (existing) {
      const geometry = this.bookGeometry(dock, existing.geometry);
      const updated = this.board.update(existing.id, { book: spec, label: clean, text: clean, geometry: { ...existing.geometry, ...geometry } });
      this.selection = [existing.id];
      this.emit();
      return updated ?? new Error('the book could not be updated');
    }
    const geometry = this.bookGeometry(dock);
    const obj = this.board.add({
      type: 'book',
      book: spec,
      label: clean,
      text: clean,
      ...geometry,
    });
    this.selection = [obj.id];
    this.emit();
    return obj;
  }

  dockBook(dock: BookDock): boolean {
    const obj = this.bookObject();
    if (!obj?.book) return false;
    const geometry = this.bookGeometry(dock, obj.geometry);
    this.board.update(obj.id, {
      book: { ...obj.book, dock },
      geometry: { ...obj.geometry, ...geometry },
    });
    this.emit();
    return true;
  }

  bookNext(): boolean {
    return this.bookPage(1);
  }

  bookPrev(): boolean {
    return this.bookPage(-1);
  }

  bookPage(delta: number): boolean {
    const obj = this.bookObject();
    if (!obj?.book?.pages.length) return false;
    const n = obj.book.pages.length;
    const page = ((obj.book.page + delta) % n + n) % n;
    if (page === obj.book.page) return false;
    this.board.update(obj.id, { book: { ...obj.book, page } }, false);
    this.emit();
    return true;
  }

  setBookPage(index: number): boolean {
    const obj = this.bookObject();
    if (!obj?.book?.pages.length) return false;
    const page = Math.max(0, Math.min(obj.book.pages.length - 1, Math.round(index)));
    if (page === obj.book.page) return false;
    this.board.update(obj.id, { book: { ...obj.book, page } }, false);
    this.emit();
    return true;
  }

  toggleBookAuto(): boolean {
    const obj = this.bookObject();
    if (!obj?.book) return false;
    this.board.update(obj.id, { book: { ...obj.book, auto: !obj.book.auto } }, false);
    this.emit();
    return true;
  }

  removeBook(): boolean {
    const obj = this.bookObject();
    if (!obj) return false;
    this.board.eraseIds([obj.id]);
    this.selection = [];
    dropBookText(obj.id);
    this.emit();
    return true;
  }

  /** Move the visible window; the toolbar and a mouse wheel both come through here. */
  scrollBoardBy(dy: number): number {
    const before = this.board.scroll;
    const next = this.board.scrollBy(dy);
    if (next !== before) this.emit();
    return next;
  }

  scrollBoardTo(y: number): number {
    const before = this.board.scroll;
    const next = this.board.scrollTo(y);
    if (next !== before) this.emit();
    return next;
  }

  get maxBoardScroll(): number {
    return this.board.maxScroll();
  }

  get boardScroll(): number {
    return this.board.scroll;
  }

  get boardView() {
    return this.board.view;
  }

  get boardZoom(): number {
    return this.board.zoom;
  }

  /** Ctrl+wheel / pinch / the dock buttons: zoom around a stage fraction. */
  zoomBoardAt(factor: number, fractionX = 0.5, fractionY = 0.5): number {
    const before = this.board.zoom;
    const next = this.board.zoomBy(factor, fractionX, fractionY);
    if (next !== before) this.emit();
    return next;
  }

  setBoardZoom(zoom: number): number {
    const before = this.board.zoom;
    const next = this.board.zoomAt(zoom);
    if (next !== before) this.emit();
    return next;
  }

  panBoardBy(dx: number, dy: number): void {
    const before = `${this.board.panX}:${this.board.scroll}`;
    this.board.panBy(dx, dy);
    if (`${this.board.panX}:${this.board.scroll}` !== before) this.emit();
  }

  resetBoardView(): void {
    const before = `${this.board.zoom}:${this.board.panX}:${this.board.scroll}`;
    this.board.resetView();
    if (`${this.board.zoom}:${this.board.panX}:${this.board.scroll}` !== before) this.emit();
  }

  /** The next dictated line starts here instead of below the last line. */
  get writeAt(): { x: number; y: number } | null {
    return this.writeCursor;
  }

  get placingWriteAt(): boolean {
    return this.placingWrite;
  }

  beginWriteHere(): void {
    this.placingWrite = true;
    this.placing = false;
    this.tool = 'select';
    this.emit();
  }

  cancelWriteHere(): void {
    if (!this.placingWrite) return;
    this.placingWrite = false;
    this.emit();
  }

  placeWriteHere(x: number, y: number): boolean {
    if (!this.placingWrite) return false;
    this.placingWrite = false;
    this.writeCursor = { x: Math.max(0, Math.min(BOARD_WIDTH - 80, Math.round(x))), y: Math.max(0, Math.round(y)) };
    // a new cursor starts a new block, so the previous paragraph is not appended to
    this.writing.setCursor(null);
    this.scrollBoardTo(this.writeCursor.y - 80);
    this.emit();
    return true;
  }

  clearWriteHere(): void {
    if (!this.writeCursor) return;
    this.writeCursor = null;
    this.emit();
  }

  /** Null when there is room; a refusal message when the budget is spent. */
  private budgetRefusal(): string | null {
    if (!this.board.full) return null;
    return `বোর্ড পূর্ণ (${this.board.limit} objects) · board full: ${this.board.limit} objects on this machine`;
  }

  /**
   * Move the thing the pointer grabbed. When the grabbed object belongs to a multi-selection, the
   * whole selection travels with it, so a teacher can rubber-band several lines and drag them as one
   * block. A single object still moves with its group.
   */
  moveObject(id: string, dx: number, dy: number, record = true): boolean {
    if (dx === 0 && dy === 0) return false;
    const obj = this.board.live().find((o) => o.id === id);
    if (!obj) return false;
    const ids =
      this.selection.includes(id) && this.selection.length > 1
        ? this.selection
        : obj.group
          ? this.board.groupMembers(this.topGroupOf(obj.group)).map((o) => o.id)
          : [id];
    const changed = this.board.moveMany(ids, dx, dy, record);
    if (changed.length === 0) return false;
    if (obj.type === 'book' && obj.book && obj.book.dock !== 'free') {
      this.board.update(id, { book: { ...obj.book, dock: 'free' } }, false);
    }
    this.emit();
    return true;
  }

  /** One frame of a pointer drag: the first frame records history, the rest ride on it. */
  dragObject(id: string, dx: number, dy: number): boolean {
    const moved = this.moveObject(id, dx, dy, !this.moving);
    if (moved) this.moving = true;
    return moved;
  }

  /** A pointer drag begins: the first frame records history and the rest ride on it. */
  beginMove() {
    this.moving = false;
  }

  endMove() {
    this.moving = false;
  }

  /**
   * Start a "move here" gesture: the selection stays visible, and the next tap on the board puts the
   * block's centre at that point. This is the touch-friendly version of dragging several lines.
   */
  beginMoveSelection(): boolean {
    if (this.selection.length === 0) return false;
    this.placing = true;
    this.emit();
    return true;
  }

  get placingSelection(): boolean {
    return this.placing;
  }

  cancelMoveSelection(): void {
    if (!this.placing) return;
    this.placing = false;
    this.emit();
  }

  /** Put the selected block's centre at (x, y), clamped by `moveMany`, as one undo step. */
  placeSelectionAt(x: number, y: number): boolean {
    if (!this.placing) return false;
    this.placing = false;
    const targets = this.board.live().filter((o) => this.selection.includes(o.id));
    if (targets.length === 0) {
      this.emit();
      return false;
    }
    const left = Math.min(...targets.map((o) => o.geometry.x));
    const right = Math.max(...targets.map((o) => o.geometry.x + o.geometry.w));
    const top = Math.min(...targets.map((o) => o.geometry.y));
    const bottom = Math.max(...targets.map((o) => o.geometry.y + o.geometry.h));
    const changed = this.board.moveMany(
      targets.map((o) => o.id),
      Math.round(x - (left + right) / 2),
      Math.round(y - (top + bottom) / 2),
    );
    this.emit();
    return changed.length > 0;
  }

  /** Move the whole selection by a fixed nudge, in one undo step (arrow keys, toolbar buttons). */
  nudgeSelection(dx: number, dy: number): number {
    const changed = this.board.moveMany(this.selection, dx, dy);
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Turn the selected object. Returns false when nothing was selected. */
  rotateObject(id: string, degrees: number): boolean {
    const rotated = this.board.rotate(id, degrees);
    if (rotated) this.emit();
    return Boolean(rotated);
  }

  /** Copy an object next to itself and select the copy. */
  duplicateObject(id: string, dx = 24, dy = 24): string | null {
    const full = this.budgetRefusal();
    if (full) {
      this.note(full, 'error');
      return null;
    }
    const copy = this.board.duplicate(id, dx, dy);
    if (!copy) return null;
    this.selection = [copy.id];
    this.emit();
    return copy.id;
  }

  /**
   * Import a picture onto the board. Only a local raster data URL is accepted: a remote URL would
   * stop working offline, and SVG can carry script. The cap keeps a saved classroom file small.
   */
  addImage(src: string, alt = 'ছবি'): BoardObject | null {
    if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src)) {
      this.note('ছবি হিসেবে PNG, JPEG বা WebP দিন · image must be a local PNG, JPEG or WebP', 'error');
      return null;
    }
    if (src.length > 3_000_000) {
      this.note('ছবিটি খুব বড় · image is too large (max about 2 MB)', 'error');
      return null;
    }
    const full = this.budgetRefusal();
    if (full) {
      this.note(full, 'error');
      return null;
    }
    const images = this.board.live().filter((o) => o.type === 'image').length;
    const spot = this.board.activeBook()
      ? this.board.writingSpot(480)
      : { x: 120 + (images % 3) * 50, y: 180 + images * 40 };
    const obj = this.board.add({
      type: 'image',
      image: { src, alt },
      label: alt || 'ছবি',
      x: spot.x,
      y: spot.y,
      w: 480,
      h: 320,
    });
    this.selection = [obj.id];
    this.emit();
    return obj;
  }

  /**
   * Fill a shape with a local picture (ADR-115): the picture is clipped to the outline, so a labelled diagram
   * can hold a real photo. Same rules as any image — a local PNG/JPEG/WebP data URL, never a remote URL.
   */
  fillShape(id: string, src: string, alt = 'ছবি'): boolean {
    // a local SVG is allowed once anything active has been taken out of it; a raster picture must be base64
    const clean = /^data:image\/svg\+xml/i.test(src) ? svgFillSrc(src) : rasterFillSrc(src) ? src : null;
    if (!clean) {
      this.note(
        /^data:image\/svg\+xml/i.test(src)
          ? 'এই SVG-তে স্ক্রিপ্ট বা বাইরের লিংক আছে · this SVG carries a script or an outside link'
          : 'ছবি হিসেবে PNG, JPEG, WebP বা SVG দিন · image must be a local PNG, JPEG, WebP or SVG',
        'error',
      );
      return false;
    }
    if (clean.length > 3_000_000) {
      this.note('ছবিটি খুব বড় · image is too large (max about 2 MB)', 'error');
      return false;
    }
    const object = this.board.live().find((candidate) => candidate.id === id);
    if (!object || object.type !== 'shape') {
      this.note('আকৃতি বাছো · select a shape to fill', 'error');
      return false;
    }
    this.board.update(id, { fill: { src: clean, alt } });
    this.note('আকৃতিতে ছবি বসেছে · the picture fills the shape');
    this.emit();
    return true;
  }

  /** Copy and paste are the same gesture with different offsets, so the pasted copy keeps moving. */
  private pasteCount = 0;

  copySelected(): string | null {
    const [id] = this.selection;
    if (!id) return null;
    this.pasteCount = 0;
    return id;
  }

  paste(clipboard: string | null): string | null {
    if (!clipboard) return null;
    this.pasteCount += 1;
    return this.duplicateObject(clipboard, 24 * this.pasteCount, 24 * this.pasteCount);
  }

  /** Ink for the selected object; a colour that is not a plain hex value is refused. */
  setInk(id: string, ink: string): boolean {
    if (!/^#[0-9a-f]{6}$/i.test(ink)) return false;
    const changed = this.board.ink(id, ink);
    if (changed) this.emit();
    return Boolean(changed);
  }

  /** Highlight behind text, or null to remove it. */
  setHighlight(id: string, colour: string | null): boolean {
    if (colour !== null && !/^#[0-9a-f]{6}$/i.test(colour)) return false;
    const changed = this.board.highlight(id, colour);
    if (changed) this.emit();
    return Boolean(changed);
  }

  /** Resize one object from a corner drag. Returns false when nothing changed. */
  resizeObject(id: string, w: number, h: number): boolean {
    const resized = this.board.resize(id, w, h);
    if (resized) this.emit();
    return Boolean(resized);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getRevision(): number {
    return this.revisionCounter;
  }

  private emit() {
    this.revisionCounter += 1;
    for (const fn of this.listeners) fn();
  }

  /* ------------------------------------------------------------------ snapshot */

  snapshot(): ClassroomSnapshot {
    return {
      schema: 1,
      lang: this.lang,
      objects: this.board.objects.map((o) => ({ ...o, geometry: { ...o.geometry }, style: { ...o.style } })),
      avatar: { ...this.avatar },
      writing: this.writing.snapshot(),
      zCounter: this.board.zCounter,
      idCounter: this.board.idCounter,
      updatedAt: Date.now(),
      problem: this.problem,
      scroll: this.board.scroll,
      zoom: this.board.zoom,
      panX: this.board.panX,
      dictation: this.dictationMode,
      boardTheme: this.boardTheme,
      wallpaper: this.wallpaper,
      snapShapes: this.snapShapes,
      annotations: this.annotations,
      pageBreaks: [...this.pageBreaks],
      look: this.look,
      title: this.title,
      subject: this.subject,
      ...(this.photo ? { photo: this.photo } : {}),
      ...(this.teacherHidden ? { teacherHidden: true } : {}),
      ...(this.presenting ? { presenting: true } : {}),
      ...(this.spotlight ? { spotlight: this.spotlight } : {}),
      ...(this.curtain ? { curtain: true } : {}),
    };
  }

  load(s: ClassroomSnapshot) {
    // a class saved before themes were ink-aware carries the old dark default; drop it so the board
    // supplies its own chalk colour instead of printing navy on a blackboard
    const objects = s.objects.map((o) =>
      o.style?.ink === '#12263a' || o.style?.ink === '#f7f7ef' ? { ...o, style: { ...o.style, ink: '' } } : o,
    );
    this.board.load({ objects, zCounter: s.zCounter, idCounter: s.idCounter, scroll: s.scroll, zoom: s.zoom, panX: s.panX });
    this.lang = s.lang;
    this.avatar = { ...s.avatar };
    this.writing.load(s.writing);
    this.problem = s.problem ?? null;
    this.dictationMode = s.dictation ?? true;
    this.photo = typeof s.photo === 'string' && isPhotoDataUrl(s.photo) ? s.photo : '';
    this.teacherHidden = s.teacherHidden === true;
    this.presenting = s.presenting === true;
    this.spotlight = s.spotlight && Number.isFinite(s.spotlight.x) && Number.isFinite(s.spotlight.y) && Number.isFinite(s.spotlight.r)
      ? { x: Math.max(0, Math.min(1280, s.spotlight.x)), y: Math.max(0, Math.min(720, s.spotlight.y)), r: Math.max(40, Math.min(600, s.spotlight.r)) }
      : null;
    this.curtain = s.curtain === true;
    this.title = typeof s.title === 'string' ? s.title.slice(0, 60) : '';
    this.subject = typeof s.subject === 'string' ? s.subject.slice(0, 40) : '';
    this.boardTheme = Classroom.THEMES.includes(s.boardTheme as BoardTheme) ? (s.boardTheme as BoardTheme) : 'black';
    this.wallpaper = Classroom.WALLPAPERS.includes(s.wallpaper as BoardWallpaper) ? (s.wallpaper as BoardWallpaper) : 'grid';
    this.pageBreaks = cleanBreaks(s.pageBreaks);
    this.snapShapes = s.snapShapes !== false;
    this.annotations = parseAnnotations(s.annotations);
    this.look = lookById(s.look).id;
    this.pending = null;
    this.emit();
  }

  /* ------------------------------------------------------------------ selection */

  select(ids: string[]) {
    this.selection = ids.length === 1 ? this.membersOf(ids[0]) : ids;
    this.emit();
  }

  /** A grouped object is selected with its whole group, so one click means the diagram. */
  /** A nested group is chosen from the outside in, so a click means the whole diagram. */
  private topGroupOf(group: string): string {
    return group.includes('/') ? group.slice(0, group.indexOf('/')) : group;
  }

  private membersOf(id: string): string[] {
    const obj = this.board.live().find((o) => o.id === id);
    if (!obj?.group) return [id];
    return this.board.groupMembers(this.topGroupOf(obj.group)).map((o) => o.id);
  }

  /** A rotate-handle drag: the first frame records history, the rest ride on it. */
  private rotating = false;
  /** A pointer move drag: same idea, so one drag is one undo step. */
  private moving = false;

  beginRotate() {
    this.rotating = false;
  }

  setRotation(degrees: number): number {
    const rotation = ((Math.round(degrees) % 360) + 360) % 360;
    const changed = this.board.updateMany(
      this.selection,
      (obj) => ({ geometry: { ...obj.geometry, rotation } }),
      'rotate',
      !this.rotating,
    );
    if (changed.length) {
      this.rotating = true;
      this.emit();
    }
    return changed.length;
  }

  /**
   * A group turn: every chosen object keeps its own angle and moves by `degrees`, so a line already
   * tilted inside a block stays tilted the same way. One drag is one undo step.
   */
  rotateSelectionBy(degrees: number): number {
    if (!Number.isFinite(degrees) || degrees === 0) return 0;
    const changed = this.board.updateMany(
      this.selection,
      (obj) => ({
        geometry: {
          ...obj.geometry,
          rotation: ((Math.round(obj.geometry.rotation + degrees) % 360) + 360) % 360,
        },
      }),
      'rotate',
      !this.rotating,
    );
    if (changed.length) {
      this.rotating = true;
      this.emit();
    }
    return changed.length;
  }

  endRotate() {
    this.rotating = false;
  }

  /**
   * A drag on one painted line of a prose block detaches that line and selects it, so a single line
   * can be moved without carrying the whole paragraph.
   */
  selectLine(id: string, lineIndex: number): string | null {
    if (!this.board.canSplitLine(id, lineIndex)) return null;
    // detach and the drag that follows are one gesture, so one undo returns the paragraph
    this.board.checkpoint('move line');
    const line = this.board.splitLine(id, lineIndex, false);
    if (!line) return null;
    this.selection = [line.id];
    this.moving = true;
    this.emit();
    return line.id;
  }

  /** Split every selected prose block into one object per line, in one undo step. */
  splitSelectionIntoLines(): number {
    let record = true;
    const made: string[] = [];
    for (const id of this.selection) {
      const created = this.board.splitText(id, record);
      if (created.length === 0) continue;
      record = false;
      made.push(...created.map((o) => o.id));
    }
    if (made.length === 0) return 0;
    this.selection = made;
    this.emit();
    return made.length;
  }

  /** True when the selection holds a prose block with more than one line to split. */
  get selectionHasMultilineText(): boolean {
    const chosen = new Set(this.selection);
    return this.board
      .live()
      .some((o) => chosen.has(o.id) && o.type === 'text' && !o.style.note && !o.locked && o.text.includes('\n'));
  }

  /**
   * Rubber band: select everything the rectangle touched. A band that touches only part of a prose
   * paragraph first splits it into lines (one undo step), so a teacher can pick a few lines out of a
   * long block; a band that covers the whole block keeps it as one object.
   */
  /**
   * A rubber band. `additive` keeps whatever was already chosen, so a teacher can take three lines and
   * then a fourth without losing the first three; without it the band replaces the selection, which is
   * what a plain drag across the board should do.
   */
  selectInRect(rect: { x: number; y: number; w: number; h: number }, additive = false): number {
    const before = additive ? [...this.selection] : [];
    const all = this.board.objectsInRect(rect);
    let record = true;
    for (const obj of all) {
      if (obj.type !== 'text' || obj.style.note || obj.locked || !obj.text.includes('\n')) continue;
      const covers =
        rect.x <= obj.geometry.x &&
        rect.y <= obj.geometry.y &&
        rect.x + rect.w >= obj.geometry.x + obj.geometry.w &&
        rect.y + rect.h >= obj.geometry.y + obj.geometry.h;
      if (covers) continue;
      if (this.board.splitText(obj.id, record).length) record = false;
    }
    const hits = this.board.objectsInRect(rect).map((obj) => obj.id);
    this.selection = [...new Set([...before, ...hits])];
    this.emit();
    return this.selection.length;
  }

  /** Shift-click: add an object (and its group) to the selection, or take them out again. */
  toggleSelection(id: string) {
    const members = this.membersOf(id);
    const all = members.every((m) => this.selection.includes(m));
    this.selection = all
      ? this.selection.filter((other) => !members.includes(other))
      : [...new Set([...this.selection, ...members])];
    this.emit();
  }

  /** Ink every selected object in one undo step. Returns how many changed. */
  inkSelection(ink: string): number {
    if (!HEX.test(ink)) return 0;
    const changed = this.board.updateMany(this.selection, () => ({ style: { ink } }), 'ink');
    if (changed.length) this.emit();
    return changed.length;
  }

  highlightSelection(colour: string | null): number {
    if (colour !== null && !HEX.test(colour)) return 0;
    const changed = this.board.updateMany(this.selection, () => ({ style: { highlight: colour } }), 'highlight');
    if (changed.length) this.emit();
    return changed.length;
  }

  rotateSelection(degrees: number): number {
    const changed = this.board.updateMany(
      this.selection,
      (obj) => ({ geometry: { ...obj.geometry, rotation: ((Math.round(obj.geometry.rotation + degrees) % 360) + 360) % 360 } }),
      'rotate',
    );
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Grow (or shrink) the text of every selected object, in one undo step. */
  sizeSelection(delta: number): number {
    const changed = this.board.updateMany(
      this.selection,
      (obj) => ({ style: { fontSize: Math.max(14, Math.min(96, obj.style.fontSize + delta)) } }),
      'size',
    );
    if (changed.length) this.emit();
    return changed.length;
  }
  /**
   * Fit the written page into one visible board (ADR-075): the lines keep their reading order and land
   * on a page of up to four columns at the largest font that still fits, so a class that has spoken
   * 50–100 lines reads every line and every word without scrolling. Sticky notes, chalk and figures
   * are the teacher's own marks and keep their place. One undo step. Returns how many pages were born.
   */
  fitBoard(): number {
    const written = this.board
      .live()
      .filter((obj) => obj.type === 'text' && !obj.style.note)
      .sort((a, b) => a.geometry.y - b.geometry.y || a.geometry.x - b.geometry.x);
    if (written.length === 0) return 0;
    const lines = written.flatMap((obj) => obj.text.split('\n'));
    const layout = pageLayout(lines.length);
    const step = layout.font * LINE_FACTOR;
    const blocks: { text: string; x: number; y: number; w: number; h: number; fontSize: number }[] = [];
    for (let column = 0; column < lines.length; column += layout.rows) {
      const chunk = lines.slice(column, column + layout.rows);
      blocks.push({
        text: chunk.join('\n'),
        x: columnX(blocks.length, layout),
        y: BOARD_MARGIN,
        w: layout.columnWidth,
        h: chunk.length * step,
        fontSize: layout.font,
      });
    }
    const created = this.board.reflowText(blocks);
    if (created.length) {
      // the fitted page is laid out for the whole board, so show all of it
      this.board.resetView();
      this.emit();
    }
    return created.length;
  }

  /** Line up the selection on one edge or centre, in one undo step. Returns how many moved. */
  alignSelection(mode: AlignMode): number {
    const changed = this.board.align(this.selection, mode);
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Even gaps across the selection (three or more objects), in one undo step. */
  distributeSelection(axis: DistributeAxis): number {
    const changed = this.board.distribute(this.selection, axis);
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Bind the selection (two or more) into one group; one undo takes it back. */
  groupSelection(): number {
    const changed = this.board.group(this.selection);
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Break the selection's groups; each object can move on its own again. */
  ungroupSelection(): number {
    const changed = this.board.ungroup(this.selection);
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Paint the selection above everything else, in one undo step. */
  bringSelectionToFront(): number {
    const changed = this.board.raise(this.selection);
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Paint the selection under everything else, in one undo step. */
  sendSelectionToBack(): number {
    const changed = this.board.lower(this.selection);
    if (changed.length) this.emit();
    return changed.length;
  }

  /** Lock or unlock the selection against pointer moves, resizes and turns. */
  toggleLockSelection(): number {
    const changed = this.board.updateMany(this.selection, (o) => ({ locked: !o.locked }), 'lock');
    if (changed.length) this.emit();
    return changed.length;
  }

  get selected(): string[] {
    return this.selection;
  }

  /* ------------------------------------------------------------------ speech */

  /** UI switch for the same thing the teacher can say out loud. */
  setDictationMode(on: boolean) {
    this.dictationMode = on;
    this.emit();
  }

  get pendingConfirmation(): Action | null {
    return this.pending;
  }

  /** Entry point for one teacher utterance. Returns the parse result and what actually happened. */
  say(raw: string): { parse: ParseResult; results: ActionResult[] } {
    if (this.pending) {
      const waiting = this.pending;
      if (isConfirm(raw)) {
        this.pending = null;
        const result = this.apply(waiting, raw);
        this.emit();
        return { parse: confirmedParse(waiting, 'teacher confirmed'), results: [result] };
      }
      if (isCancel(raw)) {
        this.pending = null;
        this.log.push({ at: Date.now(), kind: 'confirm', message: 'cancelled; nothing changed', transcript: raw });
        this.emit();
        return {
          parse: { actions: [], confidence: 1, needsConfirmation: false, reason: 'teacher cancelled', speech: 'action' },
          results: [{ ok: false, action: waiting, message: 'cancelled — nothing was erased' }],
        };
      }
      this.pending = null;
    }

    // The teacher's own commands are explicit, so they win over the built-in phrase rules. A tie is
    // never resolved by guessing: the teacher is asked which one they meant.
    const custom = matchCommands(raw, this.commands);
    if (custom.kind === 'ambiguous') {
      const names = custom.candidates
        .map((command) => (this.lang === 'en' ? command.name_en : command.name_bn))
        .join(' / ');
      const question =
        this.lang === 'en' ? `which one — ${names}?` : `কোনটা করব — ${names}?`;
      this.log.push({ at: Date.now(), kind: 'confirm', message: `ambiguous command: ${names}`, transcript: raw });
      this.emit();
      return {
        parse: {
          actions: [],
          confidence: custom.score,
          needsConfirmation: true,
          reason: 'ambiguous custom command',
          speech: 'action',
          question,
        },
        results: [{ ok: false, action: { kind: 'UNKNOWN', text: raw }, message: question, needsConfirmation: true }],
      };
    }
    if (custom.kind === 'match') {
      const action = commandToAction(custom.command.action);
      const reason = `custom command ${custom.command.command_id}`;
      if (custom.command.destructive || custom.command.needs_confirmation) {
        const name = this.lang === 'en' ? custom.command.name_en : custom.command.name_bn;
        const question = this.lang === 'en' ? `${name} — shall I? yes / no` : `${name} — করব? হ্যাঁ / না`;
        this.pending = action;
        this.log.push({ at: Date.now(), kind: 'confirm', message: `needs confirmation: ${reason}`, transcript: raw });
        this.emit();
        return {
          parse: { actions: [action], confidence: custom.score, needsConfirmation: true, reason, speech: 'action', question },
          results: [{ ok: false, action, message: question, needsConfirmation: true }],
        };
      }
      const result = this.apply(action, raw);
      this.log[this.log.length - 1] = { ...this.log[this.log.length - 1], kind: result.ok ? 'action' : 'error', message: `${result.message} · ${reason}` };
      this.emit();
      return {
        parse: { actions: [action], confidence: custom.score, needsConfirmation: false, reason, speech: 'action' },
        results: [result],
      };
    }

    // A teacher who speaks an equation means it to be written. Waiting for "লিখছি" first is a step
    // nobody knows about, and the classroom used to answer a perfectly clear equation with "not
    // understood" — the exact complaint that voice commands did nothing.
    if (!this.writing.isActive() && this.dictationMode && looksLikeBoardContent(raw)) {
      this.writing.start();
      this.log.push({ at: Date.now(), kind: 'info', message: 'writing started by the spoken line', transcript: raw });
    }

    const lastEq = this.lastEquationSource();
    const parse = parseUtterance(raw, {
      writingState: this.writing.state,
      lang: this.lang,
      hasBoardContent: this.board.live().length > 0,
      lastEquation: lastEq,
      hasSelection: this.selection.length > 0,
      dictation: this.dictationMode,
    });

    if (parse.needsConfirmation) {
      this.pending = parse.actions[0] ?? null;
      const question = parse.question ?? parse.reason;
      this.log.push({ at: Date.now(), kind: 'confirm', message: `needs confirmation: ${parse.reason}`, transcript: raw });
      this.emit();
      return { parse, results: [{ ok: false, action: parse.actions[0], message: question, needsConfirmation: true }] };
    }

    const results = parse.actions.map((a) => this.apply(a, raw));
    this.emit();
    return { parse, results };
  }

  /** A teacher-facing note in the activity list (relay refusals, recovered state, and the like). */
  note(message: string, kind: 'info' | 'error' = 'info'): void {
    this.log.push({ at: Date.now(), kind, message });
    this.emit();
  }

  /** The teacher's book, loaded once at start-up and after every edit. */
  setCommands(commands: CustomCommand[]): void {
    this.commands = commands;
    this.emit();
  }

  getCommands(): CustomCommand[] {
    return this.commands;
  }

  apply(action: Action, transcript?: string): ActionResult {
    const result = this.applyInner(action);
    this.log.push({
      at: Date.now(),
      kind: result.ok ? 'action' : 'error',
      message: result.message,
      transcript,
      action,
    });
    if (this.log.length > 200) this.log.shift();
    return result;
  }

  private applyInner(action: Action): ActionResult {
    switch (action.kind) {
      case 'WRITING_START': {
        const t = this.writing.start();
        return { ok: true, action, message: t.message };
      }
      case 'WRITING_CONTINUE': {
        const t = this.writing.continueWriting();
        return { ok: t.effect !== 'noop', action, message: t.message };
      }
      case 'WRITING_PAUSE': {
        const t = this.writing.pause();
        return { ok: t.effect === 'pause', action, message: t.message };
      }
      case 'WRITING_RESUME': {
        const t = this.writing.resume();
        if (t.effect === 'noop') return { ok: false, action, message: t.message };
        this.writing.confirmResume();
        return { ok: true, action, message: t.message };
      }
      case 'WRITING_STOP': {
        const t = this.writing.stop();
        return { ok: t.effect === 'complete', action, message: t.message };
      }
      case 'DICTATE': {
        // an explicit "বোর্ডে লেখো …" while paused opens the task again instead of being dropped
        if (!this.writing.isActive()) this.writing.start();
        const obj = this.dictate(action.text);
        if (!obj) return { ok: false, action, message: 'dictation ignored: no active writing task' };
        // the activity list shows the line the teacher said, never LaTeX source
        return { ok: true, action, message: `written: ${obj.text}`, createdObjectId: obj.id };
      }
      case 'ERASE_LAST_LINE': {
        const target = this.board.lastLine();
        if (!target) return { ok: false, action, message: 'nothing on the board to erase' };
        this.board.eraseIds([target.id]);
        this.writing.setCursor(null);
        return { ok: true, action, message: `erased ${target.id}` };
      }
      case 'ERASE_REFERENCED': {
        if (!action.query && this.selection.length > 0) {
          const erased = this.board.eraseIds(this.selection);
          this.select([]);
          return { ok: true, action, message: `erased ${erased.length} selected object(s)` };
        }
        const { matches, ambiguous } = this.board.findByLabel(action.query);
        if (matches.length === 0) return { ok: false, action, message: `could not find "${action.query}" on the board`, needsConfirmation: true };
        if (ambiguous) {
          this.select(matches.map((m) => m.id));
          return {
            ok: false,
            action,
            message: `"${action.query}" matches ${matches.length} objects; they are highlighted — say the object ID or erase again to remove them all`,
            needsConfirmation: true,
          };
        }
        this.board.eraseIds([matches[0].id]);
        return { ok: true, action, message: `erased ${matches[0].id}` };
      }
      case 'CORRECT_LAST': {
        const target = this.board.lastLine();
        if (!target) return { ok: false, action, message: 'nothing to correct' };
        this.board.eraseIds([target.id]);
        this.writing.start();
        this.writing.setCursor(null);
        return { ok: true, action, message: `last line removed and writing reopened for correction` };
      }
      case 'UNDO': {
        const ok = this.board.undo();
        if (ok) {
          this.followSeams('undo');
          this.emit();
        }
        return { ok, action, message: ok ? 'undo' : 'nothing to undo' };
      }
      case 'REDO': {
        const ok = this.board.redo();
        if (ok) {
          this.followSeams('redo');
          this.emit();
        }
        return { ok, action, message: ok ? 'redo' : 'nothing to redo' };
      }
      case 'MOVE': {
        this.moveAvatar(action.direction);
        return { ok: true, action, message: `avatar moved: ${action.direction}` };
      }
      case 'ROTATE': {
        this.avatar = { ...this.avatar, rotation: this.avatar.rotation + (action.direction === 'left' ? -15 : 15) };
        this.setPose('walk', 400);
        return { ok: true, action, message: `rotated ${action.direction}` };
      }
      case 'DRAW': {
        const full = this.budgetRefusal();
        if (full) return { ok: false, action, message: full };
        const obj = this.drawShape(action.shape, action.label);
        return { ok: true, action, message: `drew a ${action.shape} (${obj.id})`, createdObjectId: obj.id };
      }
      case 'DRAW_TABLE': {
        const full = this.budgetRefusal();
        if (full) return { ok: false, action, message: full };
        const obj = this.addTable(action.rows, action.cols);
        return { ok: true, action, message: `table ${action.rows}×${action.cols} (${obj.id})`, createdObjectId: obj.id };
      }
      case 'PLOT': {
        const result = plotFunction(action.input);
        if (!result.ok) return { ok: false, action, message: `cannot plot "${action.input}": ${result.error}` };
        const full = this.budgetRefusal();
        if (full) return { ok: false, action, message: full };
        const drawn = this.board.live().filter((o) => o.type === 'plot').length;
        const spot = this.board.activeBook()
          ? this.board.writingSpot(460)
          : { x: 120 + (drawn % 2) * 40, y: 90 + drawn * 30 };
        const obj = this.board.add({
          type: 'plot',
          plot: result.plot,
          text: result.plot.expression,
          latex: result.plot.latex,
          label: `${this.lang === 'en' ? 'graph' : 'গ্রাফ'} ${result.plot.expression}`,
          x: spot.x,
          y: spot.y,
          w: 460,
          h: 340,
        });
        this.avatar = { ...this.avatar, facing: 'board' };
        this.setPose('write', 900);
        return { ok: true, action, message: `plotted ${result.plot.pretty}`, createdObjectId: obj.id };
      }
      case 'POINT': {
        const targets = action.query ? this.board.findByLabel(action.query).matches : this.board.live().slice(-1);
        if (targets.length === 0) return { ok: false, action, message: `nothing on the board matches "${action.query}"`, needsConfirmation: true };
        const target = targets[targets.length - 1];
        const beside = Math.max(40, Math.min(BOARD_WIDTH - 200, target.geometry.x - 60));
        this.avatar = {
          ...this.avatar,
          x: beside,
          y: BOARD_HEIGHT,
          facing: 'board',
          gesture: { x: target.geometry.x + target.geometry.w / 2, y: target.geometry.y + target.geometry.h / 2 },
        };
        this.setPose('point', 2600);
        return { ok: true, action, message: `pointing at ${target.id}` };
      }
      case 'MATH':
        return this.runMathAction(action.op, action.input);
      case 'SCIENCE':
        return this.runScienceAction(action.op, action.input);
      case 'SET_LANG': {
        this.lang = action.lang;
        return { ok: true, action, message: `language: ${action.lang}` };
      }
      case 'TEACH': {
        this.avatar = { ...this.avatar, facing: 'students' };
        this.setPose('talk', 2600);
        return { ok: true, action, message: 'explanation to the class — nothing written' };
      }
      case 'STEP_MODE': {
        this.stepwise = action.on;
        if (!action.on) {
          const n = this.pendingLines.length;
          for (const line of this.pendingLines) this.board.add(line);
          this.pendingLines = [];
          this.emit();
          return { ok: true, action, message: `${n} line(s) written` };
        }
        return { ok: true, action, message: 'step-by-step on — say next line' };
      }
      case 'SET_BOARD_THEME': {
        this.setBoardTheme(action.theme);
        return { ok: true, action, message: `board: ${action.theme}` };
      }
      case 'CYCLE_BOARD_THEME': {
        const next = this.cycleBoardTheme();
        return { ok: true, action, message: `board: ${next}` };
      }
      case 'SET_WALLPAPER': {
        this.setWallpaper(action.wallpaper);
        return { ok: true, action, message: `wallpaper: ${action.wallpaper}` };
      }
      case 'CYCLE_WALLPAPER': {
        const next = this.cycleWallpaper();
        return { ok: true, action, message: `wallpaper: ${next}` };
      }
      case 'FIT_BOARD': {
        const changed = this.fitBoard();
        return {
          ok: true,
          action,
          message: changed ? `fitted ${changed} line(s) onto one page` : 'nothing written to fit',
        };
      }
      case 'SET_LOOK': {
        this.setLook(action.look);
        return { ok: true, action, message: `teacher look: ${lookById(action.look).en}` };
      }
      case 'CYCLE_LOOK': {
        const look = this.cycleLook();
        return { ok: true, action, message: `teacher look: ${look.en}` };
      }
      case 'NOTE': {
        const note = this.placeNote(action.x, action.y, action.text);
        return { ok: true, action, message: 'side note placed', createdObjectId: note.id };
      }
      case 'DISCUSSION': {
        const t = this.writing.pause();
        this.dictationMode = false;
        this.emit();
        return {
          ok: true,
          action,
          message:
            t.effect === 'pause'
              ? 'discussion: writing stopped, nothing you say is written'
              : 'discussion: dictation off, nothing you say is written',
        };
      }
      case 'WRITE_MODE': {
        this.dictationMode = true;
        const t = this.writing.state === 'PAUSED' ? this.writing.resume() : this.writing.start();
        if (t.effect === 'resume') this.writing.confirmResume();
        this.emit();
        return { ok: true, action, message: 'write mode: what you say goes on the board' };
      }
      case 'CLEAR_BOARD': {
        const n = this.clearBoard();
        return { ok: true, action, message: n ? `board cleared: ${n} object(s)` : 'the board was already empty' };
      }
      case 'SET_TOOL': {
        this.setTool(action.tool);
        return {
          ok: true,
          action,
          message:
            action.tool === 'duster'
              ? 'duster: drag over the board to rub out'
              : action.tool === 'chalk'
                ? 'chalk: drag on the board to write free-hand'
                : action.tool === 'highlighter'
                  ? 'highlighter: drag over the line to mark it'
                  : action.tool === 'laser'
                    ? 'laser: point at the board; nothing is saved'
                    : action.tool === 'pan'
                      ? 'pan: drag the board to move the zoomed view'
                      : 'select: drag to move, tap to pick',
        };
      }
      case 'CHALK': {
        const obj = this.chalk(action.points);
        return obj ? { ok: true, action, message: 'chalk line', createdObjectId: obj.id } : { ok: false, action, message: 'too short to be a line' };
      }
      case 'DUSTER': {
        const n = this.duster(action.rect);
        return { ok: true, action, message: n ? `duster: ${n} object(s) wiped` : 'duster: nothing there' };
      }
      case 'DRAW_FIGURE': {
        const result = this.drawFigure(action.figureKind, action.sizes, action.unit);
        if (result instanceof Error) return { ok: false, action, message: `${result.message}; nothing drawn` };
        this.emit();
        return { ok: true, action, message: `figure: ${result.label}`, createdObjectId: result.id };
      }
      case 'NEXT_LINE': {
        const line = this.pendingLines.shift();
        if (!line) return { ok: true, action, message: 'no more lines' };
        this.board.add(line);
        this.emit();
        return {
          ok: true,
          action,
          message: this.pendingLines.length ? `${this.pendingLines.length} more` : 'solution complete',
        };
      }
      case 'SET_DICTATION': {
        this.dictationMode = action.on;
        return {
          ok: true,
          action,
          message: action.on ? 'dictation on: what you say is written' : 'dictation off: explaining only, say "বোর্ডে লেখো" to write',
        };
      }
      case 'UNKNOWN':
      default:
        return { ok: false, action, message: 'not understood; nothing changed' };
    }
  }

  /* ------------------------------------------------------------------ dictation */

  /** Keep the chosen write point below the block that was just written. */
  private advanceWriteCursor(obj: BoardObject): void {
    if (!this.writeCursor) return;
    this.writeCursor = { x: this.writeCursor.x, y: Math.round(obj.geometry.y + obj.geometry.h + 12) };
  }

  private dictate(raw: string): BoardObject | null {
    if (!this.writing.isActive()) return null;

    const equation = this.toEquation(raw);
    if (equation) {
      if ((raw.match(/=/g) ?? []).length === 1) this.problem = raw.trim();
      const full = this.budgetRefusal();
      if (full) {
        this.log.push({ at: Date.now(), kind: 'confirm', message: full, transcript: raw });
        return null;
      }
      const obj = this.board.add({
        type: 'equation',
        text: raw.trim(),
        latex: equation,
        label: raw.trim().slice(0, 40),
        ...(this.writeCursor ? { x: this.writeCursor.x, y: this.writeCursor.y } : {}),
      });
      this.writing.setCursor(obj.id);
      this.advanceWriteCursor(obj);
      this.setPose('write', 1200);
      return obj;
    }

    const cursor = this.writing.cursorObjectId ? this.board.live().find((o) => o.id === this.writing.cursorObjectId) : null;
    if (cursor && cursor.type === 'text') {
      const updated = this.board.update(cursor.id, { text: `${cursor.text}\n${raw.trim()}` })!;
      this.advanceWriteCursor(updated);
      this.setPose('write', 1200);
      return updated;
    }
    const full = this.budgetRefusal();
    if (full) {
      this.log.push({ at: Date.now(), kind: 'confirm', message: full, transcript: raw });
      return null;
    }
    const obj = this.board.add({
      type: 'text',
      text: raw.trim(),
      ...(this.writeCursor ? { x: this.writeCursor.x, y: this.writeCursor.y } : {}),
    });
    this.writing.setCursor(obj.id);
    this.advanceWriteCursor(obj);
    this.setPose('write', 1200);
    return obj;
  }

  private problem: string | null = null;

  /** The statement the teacher is working through, or null. Read-only: speech and typing set it. */
  get currentProblem(): string | null {
    return this.problem;
  }

  /** The optional local AI service. Absent means the classroom runs on its own engine alone. */
  private remoteMath: RemoteMath | null = null;
  private remoteIntent: RemoteIntent | null = null;
  private mathEngineUsed: 'local' | 'sympy' = 'local';

  setAiService(ai: { math?: RemoteMath; intent?: RemoteIntent } | null): void {
    this.remoteMath = ai?.math ?? null;
    this.remoteIntent = ai?.intent ?? null;
  }

  /** Which engine produced the last result — shown to the teacher, never guessed. */
  getMathEngine(): 'local' | 'sympy' {
    return this.mathEngineUsed;
  }

  private toEquation(raw: string): string | null {
    const trimmed = raw.trim();
    // "a = 2, 3" is a list of roots, not a product: keep it as a written line
    if (/,\s*\S/.test(trimmed)) return null;
    const generic = (): string | null => spokenMathToLatex(trimmed);
    if (!looksMathematical(trimmed)) {
      // a teacher may dictate a continuation line that starts with "="
      if (/^=/.test(trimmed) || (trimmed.includes('=') && /[0-9]/.test(trimmed))) return generic();
      return null;
    }
    try {
      if (trimmed.includes('=')) {
        const { lhs, rhs, v } = parseEquationWithVar(trimmed);
        return `${polyToLatex(lhs, v)} = ${polyToLatex(rhs, v)}`;
      }
      const parsed = parseExpressionWithVar(trimmed);
      return polyToLatex(parsed.poly, parsed.v);
    } catch {
      // two-letter equations keep their compact form (2x+3y), fractions and products use the generic renderer
      const letters = new Set(trimmed.toLowerCase().match(/[a-z]/g) ?? []);
      if (letters.size > 1) {
        const two = twoVarLatex(trimmed);
        if (two) return two;
      }
      const line = generic();
      if (line) return line;
      // a line with two unknowns is not a polynomial in one variable, but it still belongs on the board
      return twoVarLatex(trimmed);
    }
  }

  /* ------------------------------------------------------------------ maths */

  /**
   * The mathematics path used by the panel and by an escalated sentence. The local engine answers
   * first (instant, offline, exact for what it knows); only a refusal — or an operation the local
   * engine does not have, like calculus — goes to the local AI service, and its answer is written
   * through the same board path. With no service running this behaves like `runMathAction`.
   */
  async runMathActionWithAi(op: string, input: string | null): Promise<ActionResult> {
    const action = { kind: 'MATH', op, input } as Action;
    const local = LOCAL_MATH_OPS.has(op)
      ? this.runMathAction(op as Extract<Action, { kind: 'MATH' }>['op'], input)
      : ({ ok: false, action, message: `maths engine: ${op} is not in the offline engine` } as ActionResult);
    this.mathEngineUsed = 'local';
    if (local.ok || !this.remoteMath) return local;
    const source = input ?? this.lastEquationSource();
    if (!source) return local;
    const outcome = await this.remoteMath(op, source);
    if (!outcome) return local;
    this.mathEngineUsed = 'sympy';
    return this.writeOutcome(outcome, action);
  }

  /**
   * One tab, several rooms. The class in front of the teacher is saved under its own room, the target room's
   * class is loaded if this browser has one, and an untouched room starts on an empty board. The relay room is
   * the caller's business (`saveRelayConfig`), because the engine never talks to the network.
   */
  switchRoom(room: string): boolean {
    const name = room.trim();
    if (!name || name === this.room) return false;
    saveRoom(this.room, this.snapshot());
    this.room = name;
    const saved = readRoom(name);
    if (saved) {
      this.load(saved as ClassroomSnapshot);
    } else {
      this.board.load({ objects: [], zCounter: 0, idCounter: 0, scroll: 0, zoom: 1, panX: 0 });
      this.annotations = [];
      this.selection = [];
      this.pendingLines = [];
      this.problem = null;
      this.title = '';
      this.subject = '';
      this.log = [];
      this.emit();
    }
    return true;
  }

  /**
   * Put a classroom manipulative on the board — dice, a spinner, a fraction bar, a clock (ADR-113). The pieces
   * are ordinary objects, added in one history entry, so one undo takes the whole thing away.
   */
  addManipulative(kind: Manipulative, options: ManipulativeOptions = {}): BoardObject[] {
    const top = Math.max(this.board.scroll + 40, this.board.nextBottom(36));
    const built = buildManipulative(kind, 60, top, options);
    if (built.length === 0) return [];
    const made = this.board.addMany(built.map(({ rotationHint, ...input }) => input));
    const turns = rotationsOf(built);
    made.forEach((object, index) => {
      if (turns[index]) object.geometry = { ...object.geometry, rotation: turns[index] };
    });
    this.selection = [];
    this.emit();
    return made;
  }

  /**
   * Join two selected objects with an arrow that follows them (ADR-112). Needs exactly two: anything else is
   * refused out loud rather than guessed.
   */
  connectSelection(route: ConnectorRoute = 'straight'): { ok: boolean; message: string } {
    if (this.selection.length !== 2) {
      return { ok: false, message: 'দুটি বস্তু বাছো · select exactly two objects' };
    }
    const arrow = this.board.connectObjects(this.selection[0], this.selection[1], 'সংযোগ', route);
    if (!arrow) return { ok: false, message: 'সংযোগ করা গেল না · could not connect' };
    this.selection = [arrow.id];
    this.emit();
    return { ok: true, message: route === 'elbow' ? 'কোণা সংযোগ হয়েছে · joined with an elbow' : 'সংযোগ হয়েছে · connected' };
  }

  /** Turn a connector's line between straight and an L. One undo step, like any other edit. */
  setConnectorRoute(id: string, route: ConnectorRoute): boolean {
    const changed = this.board.setConnectorRoute(id, route);
    if (!changed) return false;
    this.emit();
    return true;
  }

  /** Put a caption on a connector's line ('' removes it). */
  setConnectorCaption(id: string, caption: string): boolean {
    const changed = this.board.setConnectorCaption(id, caption);
    if (!changed) return false;
    this.emit();
    return true;
  }

  /** The pages the current board has, for the sorter. */
  pages(): BoardPage[] {
    return pagesOf(this.board.live(), this.pageBreaks, this.pagesBottom());
  }

  /** The end of the written pages: the writing, or a seam the teacher cut ahead of the writing. */
  private pagesBottom(): number {
    const seam = this.pageBreaks.reduce((max, line) => Math.max(max, line + 1), 0);
    return Math.max(this.board.nextBottom(0), seam);
  }

  /** Which page the teacher is looking at. */
  currentPage(): number {
    const pages = this.pages();
    const top = this.board.scroll;
    const hit = pages.find((page) => top >= page.from && top < page.to);
    return hit ? hit.index : pages.length - 1;
  }

  /**
   * Cut the page here — at the end of the writing unless a y is given — so the next block starts page two.
   */
  addPageBreak(y?: number): number {
    const line = Math.round(y ?? this.board.nextBottom(12));
    if (line <= 0) return 0;
    const before = this.pageBreaks.length;
    this.pageBreaks = addBreak(this.pageBreaks, line);
    if (this.pageBreaks.length === before) return 0;
    this.emit();
    return line;
  }

  removePageBreak(index: number): boolean {
    const before = this.pageBreaks.length;
    this.pageBreaks = removeBreak(this.pageBreaks, index);
    if (this.pageBreaks.length === before) return false;
    this.emit();
    return true;
  }

  /**
   * Move a page to another slot. Dragging page four onto the first row is the same as three swaps, but it is
   * one gesture and one undo step: every object of every page moves by the distance between its old and its
   * new top, and the seams keep their order.
   */
  movePage(from: number, to: number): boolean {
    const plan = movePagePlan(this.pageBreaks, from, to, this.pagesBottom());
    if (!plan) return false;
    const seams = [...this.pageBreaks];
    const moved = this.board.updateMany(
      this.board.live().map((object) => object.id),
      (object) => {
        const dy = plan.shift(object.geometry.y);
        return dy === 0 ? {} : { geometry: { ...object.geometry, y: Math.max(0, Math.round(object.geometry.y + dy)) } };
      },
      'move page',
    );
    if (moved.length === 0) return false;
    this.pageBreaks = plan.breaks;
    this.recordSeams(seams);
    this.board.refreshConnectors();
    this.board.scrollTo(plan.breaks[to - 1] ?? 0);
    this.selection = [];
    this.emit();
    return true;
  }

  /**
   * Put page `index + 1` above page `index`. Every object of both pages moves as one undo step, and the break
   * between them stays where the seam lands.
   */
  movePageUp(index: number): boolean {
    return this.movePage(index, index + 1);
  }

  /**
   * Throw a page away: its blocks are erased, its two seams are dropped and the pages below rise by its height,
   * all in **one** undo step, so a page deleted by mistake comes back with one tap. The only page on the board
   * is refused — that is "clear the board", a different, louder action.
   */
  deletePage(index: number): boolean {
    const pages = this.pages();
    const page = pages.find((entry) => entry.index === index);
    if (!page || pages.length < 2) return false;
    const height = page.to - page.from;
    if (height <= 0) return false;
    const seams = [...this.pageBreaks];

    this.board.checkpoint('delete page');
    this.board.updateMany(
      this.board.live().map((object) => object.id),
      (object) => {
        const y = object.geometry.y;
        if (y >= page.from && y < page.to) return { deleted: true };
        if (y >= page.to) return { geometry: { ...object.geometry, y: Math.max(0, Math.round(y - height)) } };
        return {};
      },
      'delete page',
      false,
    );
    this.pageBreaks = cleanBreaks(this.pageBreaks)
      .filter((seam) => seam !== page.from && seam !== page.to)
      .map((seam) => (seam > page.to ? seam - height : seam));
    this.recordSeams(seams);
    this.board.refreshConnectors();
    this.board.scrollTo(this.pageBreaks[Math.max(0, index - 1)] ?? 0);
    this.selection = [];
    this.emit();
    return true;
  }

  /** Remember a seam change beside the board history entry it belongs to, so undo can take it back too. */
  private recordSeams(before: number[]): void {
    this.seamSteps = this.seamSteps
      .filter((step) => step.depth <= this.board.historyDepth)
      .concat({ depth: this.board.historyDepth, before, after: [...this.pageBreaks] })
      .slice(-100);
  }

  /** Follow the board a step in either direction and restore the seams that step carried. */
  private followSeams(direction: 'undo' | 'redo'): void {
    const depth = this.board.historyDepth;
    if (direction === 'undo') {
      const undone = this.seamSteps.filter((step) => step.depth > depth);
      if (undone.length === 0) return;
      this.pageBreaks = [...undone[0].before];
      return;
    }
    const redone = this.seamSteps.find((step) => step.depth === depth);
    if (redone) this.pageBreaks = [...redone.after];
  }

  /** Bring a page into view. */
  goToPage(index: number): number {
    const page = this.pages().find((entry) => entry.index === index);
    if (!page) return this.board.scroll;
    return this.board.scrollTo(page.from);
  }

  /**
   * A prepared sheet — a question paper, an essay scaffold — written below the written page as one text
   * block in **one** undo step, so a paper the teacher did not want is one tap away from gone.
   */
  writeSheet(lines: string[]): BoardObject[] {
    const clean = lines.filter((line, index) => index < 400 && typeof line === 'string');
    if (clean.length === 0) return [];
    if (this.budgetRefusal()) return [];
    const made = this.board.addMany([
      {
        type: 'text',
        text: clean.join('\n'),
        label: clean[0].slice(0, 24),
        style: { ink: this.inkColour(), fontSize: 22 },
      },
    ]);
    if (made.length) {
      this.selection = [];
      this.emit();
    }
    return made;
  }

  /**
   * The teacher's Send path: local first, and only a sentence that stalled — not understood, or
   * mathematics the local engine refused — is offered to the AI service. Whatever comes back is
   * validated here: the service proposes, the classroom decides.
   *
   * The first pass logs "not understood" like any other sentence; when the service then succeeds
   * that entry is withdrawn, so the activity list never shows a failure for an action that happened.
   */
  async sayWithAi(text: string): Promise<{ results: ActionResult[]; parse: ParseResult; escalated: boolean }> {
    const mark = this.log.length;
    const local = this.say(text);
    // a sentence the parser did not understand, or a maths action the local engine refused
    const stalled = local.results.find((r) => !r.ok && (r.action.kind === 'UNKNOWN' || r.action.kind === 'MATH'));
    if (!stalled || !this.remoteIntent) return { ...local, escalated: false };

    const proposal = validateRemoteAction(await this.remoteIntent(text));
    if (!proposal) return { ...local, escalated: true };

    this.log.length = mark;
    const result = await this.runMathActionWithAi(proposal.op, proposal.input);
    this.log.push({
      at: Date.now(),
      kind: result.ok ? 'action' : 'error',
      message: result.message,
      transcript: text,
    });
    if (this.log.length > 200) this.log.shift();
    this.emit();
    return { results: [result], parse: local.parse, escalated: true };
  }

  /**
   * Deterministic Class 9 science. Physics and chemistry reuse `writeOutcome`, so a formula or a
   * balanced equation lands on the board exactly like a maths solution. A definition is prose, so it
   * is written as a text object. Nothing is invented: an unknown word or an ambiguous formula refuses.
   */
  runScienceAction(op: ScienceOp, input: string): ActionResult {
    const action: Action = { kind: 'SCIENCE', op, input };
    if (op === 'define') {
      const entry = lookupDefinition(input);
      if (!entry) {
        return {
          ok: false,
          action,
          message: `glossary: "${input}" is not in the offline glossary — no guessing`,
          needsConfirmation: true,
        };
      }
      const full = this.budgetRefusal();
      if (full) return { ok: false, action, message: full };
      const body = this.lang === 'en' ? entry.en : entry.bn;
      const spot = this.board.writingSpot(1000);
      const obj = this.board.add({ type: 'text', text: `${entry.key}: ${body}`, label: entry.key, x: spot.x, y: spot.y, w: 1000, h: 96 });
      this.selection = [obj.id];
      this.writing.setCursor(obj.id);
      this.setPose('write', 1200);
      this.emit();
      return { ok: true, action, message: `definition: ${entry.key}`, createdObjectId: obj.id };
    }
    if (op === 'balance') {
      const result = balanceEquation(input);
      if (!result.ok) return { ok: false, action, message: `chemistry: ${result.error}` };
      return this.writeOutcome(result.outcome, action);
    }
    if (op === 'molar') {
      const result = molarMass(input);
      if (!result.ok) return { ok: false, action, message: `chemistry: ${result.error}` };
      return this.writeOutcome(result.outcome, action);
    }
    if (op === 'higher') {
      const result = higherMath(input);
      if (!result.ok) return { ok: false, action, message: `higher maths: ${result.error}` };
      return this.writeOutcome(result.outcome, action);
    }
    if (op === 'chem') {
      const result = chemNumeric(input);
      if (!result.ok) return { ok: false, action, message: `chemistry: ${result.error}`, needsConfirmation: result.needsConfirmation };
      return this.writeOutcome(result.outcome, action);
    }
    const result = solvePhysics(input);
    if (!result.ok) return { ok: false, action, message: `physics: ${result.error}`, needsConfirmation: result.needsConfirmation };
    return this.writeOutcome(result.outcome, action);
  }

  runMathAction(op: Extract<Action, { kind: 'MATH' }>['op'], input: string | null): ActionResult {
    const action: Action = { kind: 'MATH', op, input };
    try {
      return this.runMathActionUnsafe(op, action, input);
    } catch (error) {
      // an engine that throws must ask a question, never break the teacher's window: a system with a `z` used to
      // escape `say()` as an exception (ADR-155)
      return { ok: false, action, message: `maths engine: ${(error as Error).message}` };
    }
  }

  private runMathActionUnsafe(
    op: Extract<Action, { kind: 'MATH' }>['op'],
    action: Action,
    input: string | null,
  ): ActionResult {
    const three = op === 'solve' && input ? splitThree(input) : null;
    if (three) return this.writeOutcome(solveThree(three[0], three[1], three[2]), action);
    const pair = input ? splitPair(input) : op === 'solve' ? this.lastEquationPair() : null;
    if (pair && op === 'solve') return this.writeOutcome(solvePair(pair[0], pair[1]), action);

    const source = this.mathSource(op, input);
    if (!source) return { ok: false, action, message: 'no expression to work with — dictate an equation first' };

    const result = runMath(op, source);
    if (!result.ok) return { ok: false, action, message: `maths engine: ${result.error}` };
    return this.writeOutcome(result.outcome, action);
  }

  /**
   * Both-sides operations name an operand ("2 | x+3=7") because the equation may be the last one on
   * the board. The classroom supplies that equation; it never guesses which line the teacher meant.
   */
  private mathSource(op: MathOp, input: string | null): string | null {
    if (!BOTH_SIDES_OPS.has(op)) {
      if (input && (input.match(/=/g) ?? []).length === 1) this.problem = input;
      return input ?? this.lastEquationSource();
    }
    if (input?.includes('|')) return input;
    if (input && (input.match(/=/g) ?? []).length === 1) {
      this.problem = input;
      return op === 'square' ? input : `1 | ${input}`;
    }
    const last = this.lastEquationSource();
    if (!last) return null;
    return op === 'square' ? last : `${input?.trim() || '1'} | ${last}`;
  }

  /** Writes the steps of a finished outcome to the board, skipping lines the class already sees. */
  writeOutcome(outcome: MathOutcome, action: Action): ActionResult {
    const full = this.budgetRefusal();
    if (full) return { ok: false, action, message: full };
    const onBoard = new Set(
      this.board
        .live()
        .map((o) => o.latex)
        .filter((l): l is string => Boolean(l)),
    );
    const bn = this.lang !== 'en';
    const rhsof = (line: string): string => {
      const i = line.indexOf('=');
      return i === -1 ? line : line.slice(i + 1).trim();
    };
    const resultLine = `= ${rhsof(outcome.resultLatex)}`;
    if (onBoard.has(outcome.resultLatex) || onBoard.has(resultLine)) {
      return { ok: true, action, message: 'the board already shows this solution — nothing rewritten' };
    }
    if (this.pendingLines.length > 0) {
      return { ok: true, action, message: 'the rest of this solution is waiting — say next line' };
    }
    const queued: NewObjectInput[] = [];
    let started = false;
    const add = (line: NewObjectInput): BoardObject | null => {
      if (this.stepwise && started) {
        queued.push(line);
        return null;
      }
      started = true;
      return this.board.add(line);
    };
    const factor = outcome.op === 'factor';
    add({
      type: 'text',
      text: factor ? (bn ? 'দেওয়া আছে' : 'Given') : `${bn ? 'প্রশ্ন' : 'Question'}: ${outcome.title}`,
      label: factor ? (bn ? 'দেওয়া আছে' : 'Given') : bn ? 'প্রশ্ন' : 'Question',
      style: { ink: this.inkColour(), fontSize: 22 },
    });
    if (this.board.full) {
      return { ok: false, action, message: this.budgetRefusal() ?? 'board full; solution stopped part-way' };
    }
    let lastId: string | undefined;
    // NCTB answer-script style: "আমরা জানি," then the formula, then "=" lines down to the answer.
    const prefixNotes = new Set(['given values', 'substitution', 'substitute', 'product', 'value']);
    const derivation =
      factor ||
      outcome.steps.some((s) => s.note === 'formula' || s.note === 'molar mass') ||
      (outcome.steps[0]?.note === 'expression' && outcome.steps.some((s) => s.latex.startsWith('=')));
    if (derivation) {
      if (!factor) {
        const known = add({
          type: 'equation',
          text: bn ? 'আমরা জানি,' : 'We know,',
          latex: bn ? '\\text{আমরা জানি,}' : '\\text{We know,}',
          label: bn ? 'আমরা জানি,' : 'We know,',
          style: { ink: this.inkColour(), fontSize: 26 },
        });
        if (known) lastId = known.id;
        if (this.board.full) {
          return { ok: false, action, message: this.budgetRefusal() ?? 'board full; solution stopped part-way' };
        }
      }
      const noteLabel = (note: string): string =>
        note === 'middle term rule' ? (bn ? 'মধ্যপদ ভাগের নিয়ম' : 'middle-term rule') : note;
      for (const step of outcome.steps) {
        let latex = step.latex;
        if (prefixNotes.has(step.note) && latex.includes('=')) latex = `= ${rhsof(latex)}`;
        if ((latex === outcome.resultLatex && !factor) || onBoard.has(latex)) continue;
        onBoard.add(latex);
        const obj = add({
          type: 'equation',
          text: noteLabel(step.note),
          latex,
          label: noteLabel(step.note),
          style: { ink: this.inkColour(), fontSize: 28 },
        });
        if (obj) lastId = obj.id;
        if (this.board.full) break;
      }
      if (this.board.full) {
        return { ok: false, action, message: this.budgetRefusal() ?? 'board full; solution stopped part-way' };
      }
      if (!factor && !onBoard.has(resultLine)) {
        onBoard.add(resultLine);
        // `text` is the line the activity list and a student's plain view show, so it is the words, not the LaTeX
        // source: an answer of `x = \frac{7}{3}` used to reach them as `x = \frac{7}{3}` (ADR-160)
        const answer = add({
          type: 'equation',
          text: plainFromLatex(outcome.resultLatex),
          latex: resultLine,
          label: `${bn ? 'উত্তর' : 'Answer'}: ${plainFromLatex(outcome.resultLatex)}`,
          style: { ink: '#0b6b3a', fontSize: 32, underline: true },
        });
        if (answer) lastId = answer.id;
      }
      if (factor) {
        const rootsStep = outcome.steps.find((s) => s.note === 'roots');
        if (rootsStep && !this.board.full) {
          const parts = rootsStep.latex.split(',');
          const variable = parts[0].split('=')[0].trim();
          const values = parts
            .map((p) => (p.split('=')[1] ?? '').replace(/\\;/g, '').trim())
            .filter(Boolean)
            .join(', ');
          add({
            type: 'equation',
            text: bn ? `উত্তর ${variable} এর নির্ণেয় মান ${values}` : `Answer: ${variable} = ${values}`,
            latex: bn
              ? `\\text{উত্তর } ${variable} \\text{ এর নির্ণেয় মান } ${values}`
              : `\\text{Answer: } ${variable} = ${values}`,
            label: bn ? 'উত্তর' : 'Answer',
            style: { ink: '#0b6b3a', fontSize: 26 },
          });
        }
      } else {
        // The sentence a student writes last: "f-এর মান 1.2 cm".
        const eq = outcome.resultLatex.indexOf('=');
        if (eq > 0 && !this.board.full) {
          // the statement stays LaTeX (it is typeset), but the words a list shows do not
          const target = outcome.resultLatex.slice(0, eq).trim();
          const value = outcome.resultLatex.slice(eq + 1).trim();
          const plainTarget = plainFromLatex(target);
          const plainValue = plainFromLatex(value);
          const statement = bn
            ? `${target}\\text{-এর মান } ${value}`
            : `\\text{the value of } ${target}\\text{ is } ${value}`;
          add({
            type: 'equation',
            text: bn ? `${plainTarget}-এর মান ${plainValue}` : `the value of ${plainTarget} is ${plainValue}`,
            latex: statement,
            label: bn ? 'উত্তর' : 'Answer',
            style: { ink: '#0b6b3a', fontSize: 26 },
          });
        }
      }
    } else {
      const stepLabel = (note: string): string => {
        if (note === 'result' || note === 'roots') return bn ? 'উত্তর' : 'Answer';
        if (note === 'rearranged') return bn ? 'পুনর্বিন্যাস' : 'Rearranged';
        if (note === 'take g') return bn ? 'g = 9.8 ধরি' : 'Take g = 9.8';
        return note;
      };
      for (const step of outcome.steps) {
        // never re-write a line the board already shows (the dictated equation, or the answer object below)
        if (step.latex === outcome.resultLatex || onBoard.has(step.latex)) continue;
        onBoard.add(step.latex);
        const obj = add({
          type: 'equation',
          text: stepLabel(step.note),
          latex: step.latex,
          label: stepLabel(step.note),
          style: { ink: step.note === 'result' || step.note === 'roots' ? this.resultInk() : this.inkColour(), fontSize: 28 },
        });
        if (obj) lastId = obj.id;
        if (this.board.full) break;
      }
      if (this.board.full) {
        return { ok: false, action, message: this.budgetRefusal() ?? 'board full; solution stopped part-way' };
      }
      const answer = add({
        type: 'equation',
        text: plainFromLatex(outcome.resultLatex),
        latex: outcome.resultLatex,
        label: `${bn ? 'উত্তর' : 'Answer'}: ${plainFromLatex(outcome.resultLatex)}`,
        style: { ink: '#0b6b3a', fontSize: 32, underline: true },
      });
      if (answer) lastId = answer.id;
    }
    this.pendingLines = queued;
    if (lastId) this.writing.setCursor(lastId);
    this.setPose('write', 1500);
    // writeOutcome is also called straight from the maths panel, bypassing apply(): without this
    // notify the new lines would never reach autosave or the students' screens
    this.emit();
    return { ok: true, action, message: `${outcome.title}: ${plainFromLatex(outcome.resultLatex)}`, createdObjectId: lastId };
  }

  /**
   * The last two linear equations on the board that carry both x and y, oldest first. Both rendered
   * equations and plain dictated lines count — a teacher may have written the pair as text.
   */
  lastEquationPair(): [string, string] | null {
    const usable: string[] = [];
    for (const obj of this.board.live()) {
      if (obj.type !== 'equation' && obj.type !== 'text') continue;
      for (const line of obj.text.split(/\n|;|,/u)) {
        const candidate = line.trim();
        if (!candidate || (candidate.match(/=/g) ?? []).length !== 1 || !/[xy]/u.test(candidate)) continue;
        try {
          parseTwoVar(candidate);
          usable.push(candidate);
        } catch {
          // a one-unknown line, or prose; neither belongs in a pair
        }
      }
    }
    return usable.length >= 2 ? [usable[usable.length - 2], usable[usable.length - 1]] : null;
  }

  lastEquationSource(): string | null {
    if (this.problem) return this.problem;
    const solvable = this.board
      .live()
      .filter((o) => o.type === 'equation' && (o.text.match(/=/g) ?? []).length === 1);
    return solvable.length ? solvable[solvable.length - 1].text : null;
  }

  /* ------------------------------------------------------------------ avatar */

  moveAvatar(direction: Extract<Action, { kind: 'MOVE' }>['direction']) {
    const step = 90;
    const a = { ...this.avatar };
    switch (direction) {
      case 'left':
        a.x -= step;
        break;
      case 'right':
        a.x += step;
        break;
      case 'up':
        a.y -= step * 0.5;
        break;
      case 'down':
        a.y += step * 0.5;
        break;
      case 'front':
        a.y += 24;
        a.depth = Math.min(1, a.depth + 0.2);
        break;
      case 'back':
        a.y -= 24;
        a.depth = Math.max(-1, a.depth - 0.2);
        break;
      case 'center':
        a.x = BOARD_WIDTH / 2 - 90;
        break;
      case 'board':
        a.facing = 'board';
        a.x = BOARD_WIDTH / 2 - 320;
        break;
      case 'students':
        a.facing = 'students';
        break;
      case 'reset':
        Object.assign(a, AVATAR_DEFAULT);
        break;
    }
    a.x = Math.min(BOARD_WIDTH - 120, Math.max(60, a.x));
    a.y = Math.min(BOARD_HEIGHT, Math.max(280, a.y));
    this.avatar = a;
    this.setPose('walk', 900);
    this.emit();
  }

  /** Pointer drag from the teacher view. Clamped so the avatar cannot leave the classroom. */
  dragAvatarTo(x: number, y: number) {
    this.setAvatarPosition(x, y);
  }

  setAvatarPosition(x: number, y: number) {
    this.avatar = {
      ...this.avatar,
      x: Math.min(BOARD_WIDTH - 120, Math.max(60, x)),
      y: Math.min(BOARD_HEIGHT, Math.max(280, y)),
    };
    this.setPose('walk', 300);
    this.emit();
  }

  setAvatarRotation(deg: number) {
    this.avatar = { ...this.avatar, rotation: deg };
    this.emit();
  }

  private setPose(pose: AvatarPose, ms: number) {
    this.pose = pose;
    this.poseUntil = Date.now() + ms;
  }

  avatarView(now = Date.now()): AvatarView {
    const pose: AvatarPose = now < this.poseUntil ? this.pose : this.writing.isActive() ? 'write' : 'idle';
    let gesture = this.avatar.gesture ?? null;
    if (pose === 'write' || pose === 'erase') {
      const line = this.board.lastLine() ?? this.board.live().at(-1) ?? null;
      gesture = line ? { x: line.geometry.x + 4, y: line.geometry.y + Math.min(40, Math.max(20, line.geometry.h)) / 2 } : null;
    }
    if (pose !== 'write' && pose !== 'erase' && pose !== 'point') gesture = null;
    return { ...this.avatar, pose, gesture, scale: 1 + this.avatar.depth * 0.12 };
  }
}

/**
 * Whether an utterance is board content rather than talk. Spoken mathematics is the reliable signal:
 * "দুই এক্স যোগ পাঁচ সমান সাত" converts to notation, "আজকের পাঠ শুরু করি" does not.
 */
function looksLikeBoardContent(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  if (/(বোর্ডে|board|লিখো|লেখো|লিখে\s+(?:দাও|রাখো)|write)/iu.test(text)) return true;
  const written = spokenMath(text);
  const line = written.text.trim();
  // "ইইকস যোগ ৫ সমান ৭" converts to "+5=7" and "এক্স যোগ ভাগ সমান ৭" to "x+/7": a line with a
  // missing side or two operators in a row is a mis-hearing, not a lesson, and must not be written
  // "এই রাশিটির সমাকলন করো x^2 + 1" carries an operation: it is a command with maths inside it and
  // must reach the command parser, not the board
  if (COMMAND_VERB.test(text)) return false;
  const pure = /^[0-9a-zA-Z+\-*/^=().,\s]+$/.test(line);
  return (
    written.converted &&
    pure &&
    !/^[+*/=×÷]/.test(line) &&
    !/[+\-*/×÷]{2,}/.test(line) &&
    !/[+\-*/×÷]=/.test(line)
  );
}

/** Words that turn a sentence into an operation on the mathematics rather than the line itself. */
const COMMAND_VERB =
  /(সমাধান|সমাকলন|অন্তরীকরণ|অবকলন|সরল|বিস্তার|উৎপাদক|মান\s*নির্ণয়|লেখচিত্র|গ্রাফ|solve|integrate|differentiate|simplify|expand|factor|evaluate|plot|explain|ব্যাখ্যা)/iu;
