import type { PlotSpec } from './math/plot';
import { nounOf } from './nouns';
import { recognizeStroke } from './shape-recognize';
import { connectorPlan, type ConnectorRoute, type Rect } from './connectors';
import { BOARD_HEIGHT, BOARD_WIDTH, type BoardObject, type BoardStyle, type BoardObjectType, type BookSpec, type FigureSpec, type Geometry, type ShapeKind, type StrokeSpec, type TableSpec } from './types';

/** Which edge or centre of the selection's bounding box the chosen objects line up on. */
export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';

export interface NewObjectInput {
  type: BoardObjectType;
  plot?: PlotSpec | null;
  image?: { src: string; alt: string } | null;
  stroke?: StrokeSpec | null;
  figure?: FigureSpec | null;
  table?: TableSpec | null;
  book?: BookSpec | null;
  text?: string;
  latex?: string | null;
  shape?: ShapeKind | null;
  label?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  style?: Partial<BoardStyle>;
  group?: string | null;
}

/** A size below this is unreadable across a room; above it, one word fills the board. */
export const MIN_FONT = 14;
export const MAX_FONT = 96;

/** A side note is one narrow card, so a long sentence wraps at word boundaries instead of overflowing. */
const NOTE_WIDTH = 300;
const NOTE_CHARS = 22;
/**
 * The renderer gives every other line a hair less height, so a long paragraph does not set like a
 * book. A split has to land on the line the teacher touched, so both sides call these helpers.
 */
export function lineStep(index: number, fontSize: number): number {
  return fontSize * (1.42 + (index % 2) * 0.03);
}

/** Cumulative top offset of painted line `index` (0-based) from the block's own top. */
export function lineOffset(index: number, fontSize: number): number {
  let offset = 0;
  for (let n = 1; n <= index; n += 1) offset += lineStep(n, fontSize);
  return offset;
}

/**
 * The box a prose block paints into: every line plus the descender of the last one. A multiline
 * block whose `h` stayed at one line could not be rubber-banded or clamped as a whole.
 */
export function textBoxHeight(text: string, fontSize: number): number {
  const rows = Math.max(1, text.split('\n').length);
  return Math.max(46, Math.round(fontSize + lineOffset(rows - 1, fontSize) + fontSize * 0.35));
}

function wrapNote(text: string, width: number): string {
  return text
    .split('\n')
    .flatMap((line) => {
      const out: string[] = [];
      let current = '';
      for (const word of line.split(/\s+/).filter(Boolean)) {
        if (current && current.length + word.length + 1 > width) {
          out.push(current);
          current = word;
        } else {
          current = current ? `${current} ${word}` : word;
        }
      }
      if (current) out.push(current);
      return out.length ? out : [''];
    })
    .join('\n');
}

const DEFAULT_STYLE: BoardStyle = {
  // empty means "the board's own ink": dark on the whiteboard, chalk on the blackboard
  ink: '',
  width: 3,
  fontSize: 30,
  highlight: null,
  underline: false,
};

/**
 * Pointer movement in screen pixels, turned into board units. The board is drawn in a scaled viewBox,
 * so a 100 px drag on a 640 px-wide stage is a 200-unit move on a 1280-unit board.
 */
export function boardDelta(rectWidth: number, rectHeight: number, clientDx: number, clientDy: number): { dx: number; dy: number } {
  const scaleX = rectWidth > 0 ? BOARD_WIDTH / rectWidth : 1;
  const scaleY = rectHeight > 0 ? BOARD_HEIGHT / rectHeight : 1;
  return { dx: Math.round(clientDx * scaleX), dy: Math.round(clientDy * scaleY) };
}

/** Client pixels to board units, so a rubber band drawn on screen means the same on the board. */
export function boardPoint(
  box: { width: number; height: number },
  clientX: number,
  clientY: number,
  originX: number,
  originY: number,
  scroll = 0,
): { x: number; y: number } {
  const scaleX = box.width > 0 ? BOARD_WIDTH / box.width : 1;
  const scaleY = box.height > 0 ? BOARD_HEIGHT / box.height : 1;
  return {
    x: Math.round((clientX - originX) * scaleX),
    y: Math.round((clientY - originY) * scaleY + scroll),
  };
}

/** Degrees from a centre to a point, 0 = up, clockwise — what a rotate handle needs. */
export function angleTo(center: { x: number; y: number }, point: { x: number; y: number }): number {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  if (dx === 0 && dy === 0) return 0;
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return ((Math.round(deg) % 360) + 360) % 360;
}

/** A drag can start at any corner, so the rectangle is built from whichever ends it actually got. */
export function normaliseRect(
  from: { x: number; y: number },
  to: { x: number; y: number },
): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    w: Math.abs(to.x - from.x),
    h: Math.abs(to.y - from.y),
  };
}

/** Touch counts as chosen: a teacher rubber-banding a block expects the edge lines to come with it. */
export function rectsTouch(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}

/**
 * The objects a window can actually see. A full board scrolls, so painting the lines far above the
 * visible window costs frames on a weak machine and shows nothing (ADR-029). `margin` keeps objects
 * that are only just off-screen, so a line never pops in at its edge.
 */
export function visibleObjects(objects: BoardObject[], scroll = 0, height = BOARD_HEIGHT, margin = 120): BoardObject[] {
  return objectsInView(objects, { x: 0, y: scroll, w: BOARD_WIDTH, h: height, zoom: 1 }, margin);
}

/** The board rectangle currently on screen, in board units. */
export interface BoardView {
  x: number;
  y: number;
  w: number;
  h: number;
  zoom: number;
}

export function boardView(scroll = 0, zoom = 1, panX = 0): BoardView {
  const safeZoom = Math.max(0.5, Math.min(4, zoom));
  return { x: panX, y: scroll, w: BOARD_WIDTH / safeZoom, h: BOARD_HEIGHT / safeZoom, zoom: safeZoom };
}

/** Client pixels to board units for any zoom/pan. A zoomed view must not move a line twice. */
export function viewPoint(
  box: { width: number; height: number },
  clientX: number,
  clientY: number,
  originX: number,
  originY: number,
  view: BoardView,
): { x: number; y: number } {
  const scaleX = box.width > 0 ? view.w / box.width : 1;
  const scaleY = box.height > 0 ? view.h / box.height : 1;
  return {
    x: view.x + (clientX - originX) * scaleX,
    y: view.y + (clientY - originY) * scaleY,
  };
}

/** A screen drag in board units, using the zoomed viewport rather than the full 1280×720 board. */
export function viewDelta(box: { width: number; height: number }, clientDx: number, clientDy: number, view: BoardView): { dx: number; dy: number } {
  return {
    dx: clientDx * (box.width > 0 ? view.w / box.width : 1),
    dy: clientDy * (box.height > 0 ? view.h / box.height : 1),
  };
}

export function objectsInView(objects: BoardObject[], view: BoardView, margin = 120): BoardObject[] {
  const top = view.y - margin;
  const bottom = view.y + view.h + margin;
  return objects.filter((obj) => {
    const { y, h } = obj.geometry;
    return y + h >= top && y <= bottom;
  });
}

interface HistoryEntry {
  objects: BoardObject[];
  zCounter: number;
  label: string;
}

/**
 * Object-based board. History is stored as object snapshots (shallow copies) because a classroom
 * board is small and snapshot-undo is impossible to get wrong, unlike inverse-operation stacks.
 */
export class Board {
  objects: BoardObject[] = [];
  zCounter = 0;
  idCounter = 0;
  groupCounter = 0;

  /**
   * Groups nest by id: `g3` holds `g3/g7`, which in turn may hold `g3/g7/g9`. Nothing else has to change —
   * move, clamp, rotate and undo already work per object — so a nested group is only ever a string prefix.
   */
  static topGroup(group: string): string {
    const cut = group.indexOf('/');
    return cut === -1 ? group : group.slice(0, cut);
  }

  /**
   * Every object inside `group`, at any depth. A group id is unique on the board, so matching it as one
   * segment of the path finds both the outer group (`g2` in `g2/g1`) and the inner one (`g1`).
   */
  groupMembers(group: string): BoardObject[] {
    return this.live().filter((o) => (o.group ?? '').split('/').includes(group));
  }

  /** The id of a fresh group that cannot collide with a nested one already on the board. */
  nextGroupId(): string {
    let highest = this.groupCounter;
    for (const obj of this.live()) {
      for (const part of (obj.group ?? '').split('/')) {
        const number = Number(part.replace(/^g/, ''));
        if (Number.isFinite(number) && number > highest) highest = number;
      }
    }
    this.groupCounter = highest + 1;
    return `g${this.groupCounter}`;
  }
  /** Vertical slide of the writing surface: content moves up when the bottom of the board fills. */
  scroll = 0;
  /** 1 = the whole 1280×720 board; 2 = twice as close. Clamped by `clampView`. */
  zoom = 1;
  /** Left edge of the zoomed window in board units; 0 at 100 %. */
  panX = 0;
  /** How many live objects this machine was judged able to render; null means no limit known. */
  limit: number | null = null;

  get viewWidth(): number {
    return BOARD_WIDTH / this.zoom;
  }

  get viewHeight(): number {
    return BOARD_HEIGHT / this.zoom;
  }

  get view(): BoardView {
    return boardView(this.scroll, this.zoom, this.panX);
  }

  /** Lowest painted edge, including the 40-unit air a new line needs below it. */
  contentBottom(): number {
    return this.live().reduce((max, obj) => Math.max(max, obj.geometry.y + obj.geometry.h), BOARD_HEIGHT);
  }

  /** Zoom is kept where a line is readable and the surface still covers the stage. */
  clampView(): void {
    this.zoom = Math.max(0.5, Math.min(4, Math.round(this.zoom * 100) / 100));
    const width = this.viewWidth;
    const minX = Math.min(0, BOARD_WIDTH - width);
    const maxX = Math.max(0, BOARD_WIDTH - width);
    this.panX = Math.max(minX, Math.min(maxX, this.panX));
    this.scroll = Math.max(0, Math.min(this.maxScroll(), this.scroll));
  }

  /**
   * Zoom around a point given as a fraction of the stage (0..1). The board point under the teacher's
   * pointer stays under it, so ctrl+wheel feels like a map rather than a jump.
   */
  zoomAt(nextZoom: number, fractionX = 0.5, fractionY = 0.5): number {
    const view = this.view;
    const boardX = view.x + fractionX * view.w;
    const boardY = view.y + fractionY * view.h;
    this.zoom = nextZoom;
    this.clampView();
    const next = this.view;
    this.panX = boardX - fractionX * next.w;
    this.scroll = boardY - fractionY * next.h;
    this.clampView();
    return this.zoom;
  }

  zoomBy(factor: number, fractionX = 0.5, fractionY = 0.5): number {
    return this.zoomAt(this.zoom * factor, fractionX, fractionY);
  }

  resetView(): void {
    this.zoom = 1;
    this.panX = 0;
    this.scroll = Math.min(this.scroll, this.maxScroll());
  }

  panBy(dx: number, dy: number): void {
    this.panX += dx;
    this.scroll += dy;
    this.clampView();
  }
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  /** True when the board may not grow: the profile's budget is spent. */
  get full(): boolean {
    return this.limit !== null && this.live().length >= this.limit;
  }

  setLimit(limit: number | null) {
    this.limit = limit ?? null;
  }

  add(input: NewObjectInput, record = true): BoardObject {
    if (record) this.pushHistory('add');
    const w = input.w ?? 360;
    const h =
      input.h ??
      (input.type === 'equation'
        ? 84
        : input.type === 'figure'
          ? 420
          : input.type === 'table'
            ? 260
            : input.type === 'book'
              ? 640
              : input.type === 'text'
                ? textBoxHeight(input.text ?? '', input.style?.fontSize ?? DEFAULT_STYLE.fontSize)
                : 46);
    const spot = this.writingSpot(w);
    const obj: BoardObject = {
      id: this.nextId(),
      type: input.type,
      text: input.text ?? '',
      latex: input.latex ?? null,
      shape: input.shape ?? null,
      plot: input.plot ?? null,
      image: input.image ?? null,
      stroke: input.stroke ?? null,
      figure: input.figure ?? null,
      table: input.table ?? null,
      book: input.book ?? null,
      label: input.label ?? (input.text ? deriveLabel(input.text) : input.image?.alt ?? ''),
      geometry: {
        x: input.x ?? spot.x,
        y: input.y ?? spot.y,
        w,
        // a display-mode fraction is taller than a line of prose; 84 still clears the tallest
        // fraction while letting seven lines of a solution sit on one board (ADR-068)
        h,
        rotation: 0,
        scale: 1,
      },
      style: { ...DEFAULT_STYLE, ...input.style },
      z: ++this.zCounter,
      group: input.group ?? null,
      locked: false,
      version: 1,
      createdAt: Date.now(),
      deleted: false,
    };
    this.objects.push(obj);
    this.reveal(obj);
    return obj;
  }

  /** Keeps the newest line visible: the surface slides up instead of writing over the top lines. */
  private reveal(obj: BoardObject) {
    const bottom = obj.geometry.y + obj.geometry.h + 40;
    if (bottom > this.scroll + this.viewHeight) this.scroll = bottom - this.viewHeight;
  }

  /** Insert several objects as one undo step; a template must not take six undos to remove. */
  addMany(inputs: NewObjectInput[]): BoardObject[] {
    if (inputs.length === 0) return [];
    this.pushHistory('add many');
    return inputs.map((input) => this.add(input, false));
  }

  update(id: string, patch: Partial<Omit<BoardObject, 'id' | 'createdAt' | 'style'>> & { style?: Partial<BoardStyle> }, record = true): BoardObject | null {
    const obj = this.live().find((o) => o.id === id);
    if (!obj) return null;
    if (record) this.pushHistory('update');
    Object.assign(obj, patch, { version: obj.version + 1 });
    if (patch.geometry) obj.geometry = { ...obj.geometry, ...patch.geometry };
    if (patch.style) obj.style = { ...obj.style, ...patch.style };
    if (obj.type === 'text' && !obj.style.note && (patch.text !== undefined || patch.style?.fontSize !== undefined)) {
      if (patch.geometry?.h === undefined) {
        obj.geometry = { ...obj.geometry, h: textBoxHeight(obj.text, obj.style.fontSize) };
      }
      this.reveal(obj);
    }
    return obj;
  }

  /**
   * Move a set of objects by a delta. The set is clamped by its bounding box, so a member touching an
   * edge stops the whole block instead of tearing it apart; a locked member refuses the move.
   * `record` is false for every frame after the first, so one drag is one undo step.
   */
  moveMany(ids: string[], dx: number, dy: number, record = true): BoardObject[] {
    const wanted = new Set(ids);
    const targets = this.live().filter((o) => wanted.has(o.id));
    if (targets.length === 0 || targets.some((o) => o.locked)) return [];
    const left = Math.min(...targets.map((o) => o.geometry.x));
    const right = Math.max(...targets.map((o) => o.geometry.x + o.geometry.w));
    const top = Math.min(...targets.map((o) => o.geometry.y));
    const bottom = Math.max(...targets.map((o) => o.geometry.y + o.geometry.h));
    const ax = clamp(dx, -left, BOARD_WIDTH - right);
    // the page may be taller than one screen; a block can move into the space below the window
    const ay = clamp(dy, -top, this.pageBottom() - bottom);
    if (ax === 0 && ay === 0) return [];
    const moved = this.updateMany(
      targets.map((o) => o.id),
      (o) => ({ geometry: { ...o.geometry, x: o.geometry.x + ax, y: o.geometry.y + ay } as Geometry }),
      'move',
      record,
    );
    this.refreshConnectors();
    return moved;
  }

  /**
   * Move one object, or its whole group, by a delta. Returns the dragged object's new state, or null
   * when nothing moved.
   */
  moveBy(id: string, dx: number, dy: number, record = true): BoardObject | null {
    const obj = this.live().find((o) => o.id === id);
    if (!obj || obj.locked) return null;
    const members = obj.group ? this.groupMembers(Board.topGroup(obj.group)) : [obj];
    const changed = this.moveMany(members.map((o) => o.id), dx, dy, record);
    return changed.find((o) => o.id === id) ?? null;
  }

  /**
   * A copy of an object, offset so the teacher can see it: the id is new, the content is the same.
   * Copy and paste both come through here, which is why the offset is a parameter.
   */
  duplicate(id: string, dx = 24, dy = 24): BoardObject | null {
    const obj = this.live().find((o) => o.id === id);
    if (!obj) return null;
    return this.add({
      type: obj.type,
      text: obj.text,
      latex: obj.latex,
      shape: obj.shape,
      plot: obj.plot,
      image: obj.image,
      stroke: obj.stroke,
      figure: obj.figure,
      table: obj.table ? { ...obj.table, cells: [...obj.table.cells] } : null,
      book: obj.book ? { ...obj.book, pages: [...obj.book.pages] } : null,
      label: obj.label,
      x: clamp(obj.geometry.x + dx, 0, BOARD_WIDTH - obj.geometry.w),
      y: clamp(obj.geometry.y + dy, 0, BOARD_HEIGHT - obj.geometry.h),
      w: obj.geometry.w,
      h: obj.geometry.h,
      style: { ...obj.style },
    });
  }

  /** Open one undo step for a gesture that will make several object changes, like detach + drag. */
  checkpoint(label = 'change') {
    this.pushHistory(label);
  }

  /** Whether `splitLine` can pull this painted line out of its paragraph. */
  canSplitLine(id: string, lineIndex: number): boolean {
    const obj = this.live().find((o) => o.id === id);
    if (!obj || obj.locked || obj.type !== 'text' || obj.style.note) return false;
    const lines = obj.text.split('\n');
    return lines.length > 1 && lineIndex >= 0 && lineIndex < lines.length;
  }

  /**
   * One prose block is many lines. Split it into one text object per line so a teacher can pick a
   * single line or a part of the block and move it. Positions are kept exactly as they were painted;
   * the whole split is one undo step.
   */
  splitText(id: string, record = true): BoardObject[] {
    const obj = this.live().find((o) => o.id === id);
    if (!obj || obj.locked || obj.type !== 'text' || obj.style.note) return [];
    const lines = obj.text.split('\n');
    if (lines.length < 2) return [];
    if (record) this.pushHistory('split');
    const scroll = this.scroll;
    const created = lines.map((line, i) =>
      this.add(
        {
          type: 'text',
          text: line,
          label: deriveLabel(line),
          x: obj.geometry.x,
          y: Math.round(obj.geometry.y + lineOffset(i, obj.style.fontSize)),
          w: obj.geometry.w,
          h: 46,
          style: { ...obj.style },
        },
        false,
      ),
    );
    obj.deleted = true;
    obj.version += 1;
    this.scroll = scroll;
    return created;
  }

  /**
   * Pull one line out of a prose block and return its new object. The lines above and below stay as
   * their own blocks at the same y, so nothing visually moves until the teacher drags the line.
   */
  splitLine(id: string, lineIndex: number, record = true): BoardObject | null {
    if (!this.canSplitLine(id, lineIndex)) return null;
    const obj = this.live().find((o) => o.id === id)!;
    const lines = obj.text.split('\n');
    if (record) this.pushHistory('split line');
    const scroll = this.scroll;
    const block = (text: string, at: number) => {
      return this.add(
        {
          type: 'text',
          text,
          label: deriveLabel(text),
          x: obj.geometry.x,
          y: Math.round(at),
          w: obj.geometry.w,
          h: textBoxHeight(text, obj.style.fontSize),
          style: { ...obj.style },
        },
        false,
      );
    };
    if (lineIndex > 0) block(lines.slice(0, lineIndex).join('\n'), obj.geometry.y);
    const target = block(lines[lineIndex], obj.geometry.y + lineOffset(lineIndex, obj.style.fontSize));
    if (lineIndex < lines.length - 1) block(lines.slice(lineIndex + 1).join('\n'), obj.geometry.y + lineOffset(lineIndex + 1, obj.style.fontSize));
    obj.deleted = true;
    obj.version += 1;
    this.scroll = scroll;
    return target;
  }

  /**
   * A side note: a sticky card the teacher drops anywhere. It is a text object with `note: true`, so
   * move, erase, undo, save, replay and export already work on it without a second code path.
   */
  addNote(x: number, y: number, text: string, label?: string): BoardObject {
    const fontSize = 22;
    const w = NOTE_WIDTH;
    const wrapped = wrapNote(text, NOTE_CHARS);
    const h = Math.max(1, wrapped.split('\n').length) * fontSize * 1.45 + 12;
    return this.add({
      type: 'text',
      text: wrapped,
      label: label ?? text.slice(0, 24),
      x: clamp(x, 0, BOARD_WIDTH - w),
      y: clamp(y, 0, BOARD_HEIGHT - h),
      w,
      h,
      style: { fontSize, note: true },
    });
  }

  /** Turn an object. The angle is kept in 0–359 so a long session cannot produce 7200 degrees. */
  rotate(id: string, degrees: number): BoardObject | null {
    const obj = this.live().find((o) => o.id === id);
    if (!obj || obj.locked) return null;
    const next = ((Math.round(obj.geometry.rotation + degrees) % 360) + 360) % 360;
    return this.update(id, { geometry: { ...obj.geometry, rotation: next } as Geometry });
  }

  /**
   * One undo step for a change that touches several objects. Multi-select colour and turning must undo
   * as one gesture, or a teacher needs five presses to take back one.
   */
  updateMany(
    ids: string[],
    patch: (obj: BoardObject) => Partial<Omit<BoardObject, 'id' | 'createdAt' | 'style'>> & { style?: Partial<BoardStyle> },
    label = 'change',
    /** A drag passes `false` after its first frame, so the whole gesture undoes as one. */
    record = true,
  ): BoardObject[] {
    const wanted = new Set(ids);
    const targets = this.live().filter((o) => wanted.has(o.id));
    if (targets.length === 0) return [];
    if (record) this.pushHistory(label);
    const changed: BoardObject[] = [];
    for (const target of targets) {
      const part = patch(target);
      const next: BoardObject = {
        ...target,
        ...part,
        geometry: part.geometry ?? target.geometry,
        style: { ...target.style, ...(part.style ?? {}) },
      };
      const at = this.objects.findIndex((o) => o.id === target.id);
      if (at >= 0) {
        this.objects[at] = next;
        changed.push(next);
      }
    }
    return changed;
  }

  /**
   * A free-hand chalk line. The bounding box is the polyline's own, padded by the pen width, so the
   * eraser, the rubber band and the saved file all treat it like any other object.
   */
  addStroke(points: { x: number; y: number }[], width = 5, ink?: string, snap = false): BoardObject | null {
    if (points.length < 2) return null;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const pad = Math.ceil(width);
    const x = Math.min(...xs) - pad;
    const y = Math.min(...ys) - pad;
    const w = Math.max(...xs) - Math.min(...xs) + pad * 2;
    const h = Math.max(...ys) - Math.min(...ys) + pad * 2;
    const stroke = this.add({
      type: 'stroke',
      stroke: { points: points.map((p) => ({ x: p.x - x, y: p.y - y })), width },
      label: 'chalk',
      x,
      y,
      w: Math.max(w, pad * 2),
      h: Math.max(h, pad * 2),
      ...(ink ? { style: { ink } } : {}),
    });
    if (!snap) return stroke;

    // The chalk stays underneath as its own history entry, so one undo brings the teacher's own hand
    // back. Recognition refuses anything ambiguous, so a wrong guess can only come from a clear stroke.
    const kind = recognizeStroke(points);
    if (!kind) return stroke;
    this.pushHistory('snap');
    const at = this.objects.findIndex((obj) => obj.id === stroke.id);
    if (at >= 0) this.objects[at] = { ...stroke, deleted: true, version: stroke.version + 1 };
    const shape: ShapeKind =
      kind === 'rectangle' ? (Math.abs(w - h) <= Math.max(w, h) * 0.12 ? 'square' : 'rect') : kind;
    const snapped = this.add(
      {
        type: 'shape',
        shape,
        label: kind,
        x,
        y,
        w: Math.max(w, pad * 2),
        h: Math.max(h, pad * 2),
        ...(ink ? { style: { ink } } : {}),
      },
      false,
    );
    return snapped;
  }

  /**
   * Replace the written page with `blocks`, one text object per column, as one undo step (ADR-075).
   * Every old written line is tombstoned and `blocks` is added in the same history entry, so an undo
   * puts the teacher's own arrangement back exactly. Sticky notes, chalk and figures are not touched.
   */
  reflowText(blocks: { text: string; x: number; y: number; w: number; h: number; fontSize: number }[]): BoardObject[] {
    const written = this.live().filter((obj) => obj.type === 'text' && !obj.style.note);
    if (written.length === 0) return [];
    this.pushHistory('fit');
    for (const obj of written) {
      const at = this.objects.findIndex((o) => o.id === obj.id);
      if (at >= 0) this.objects[at] = { ...obj, deleted: true, version: obj.version + 1 };
    }
    const created = blocks.map((block) =>
      this.add(
        {
          type: 'text',
          text: block.text,
          x: block.x,
          y: block.y,
          w: block.w,
          h: block.h,
          style: { fontSize: block.fontSize },
        },
        false,
      ),
    );
    this.scroll = 0;
    return created;
  }


  /**
   * An arrow that stays on two objects (ADR-112). It is a normal `arrow`: its box is the segment between the
   * two boxes' facing edges, and its turn is the segment's angle, so move, erase, undo and export all apply.
   */
  connectObjects(fromId: string, toId: string, label = 'সংযোগ', route: ConnectorRoute = 'straight'): BoardObject | null {
    const from = this.live().find((object) => object.id === fromId);
    const to = this.live().find((object) => object.id === toId);
    if (!from || !to || fromId === toId) return null;
    const plan = connectorPlan(from.geometry as Rect, to.geometry as Rect, route);
    const arrow = this.add({ type: 'shape', shape: 'arrow', label, x: plan.box.x, y: plan.box.y, w: plan.box.w, h: plan.box.h });
    arrow.geometry.rotation = plan.box.rotation;
    arrow.connector = { from: fromId, to: toId, route, points: plan.points, caption: '' };
    return arrow;
  }

  /** Turn a connector's line into a straight run or an L, without touching the two objects it joins. */
  setConnectorRoute(id: string, route: ConnectorRoute): BoardObject | null {
    const arrow = this.live().find((object) => object.id === id);
    if (!arrow || !arrow.connector) return null;
    if ((arrow.connector.route ?? 'straight') === route) return arrow;
    const from = this.live().find((object) => object.id === arrow.connector!.from);
    const to = this.live().find((object) => object.id === arrow.connector!.to);
    if (!from || !to) return null;
    const plan = connectorPlan(from.geometry as Rect, to.geometry as Rect, route);
    const updated = this.update(id, {
      geometry: { ...arrow.geometry, ...plan.box },
      connector: { ...arrow.connector, route, points: plan.points },
    });
    return updated;
  }

  /** A caption printed beside a connector's line ('' clears it). */
  setConnectorCaption(id: string, caption: string): BoardObject | null {
    const arrow = this.live().find((object) => object.id === id);
    if (!arrow || !arrow.connector) return null;
    return this.update(id, { connector: { ...arrow.connector, caption: caption.slice(0, 40) } });
  }

  /** Re-aim every connector at the boxes its ends live on now. Never records history: it follows a move. */
  refreshConnectors(): number {
    let aimed = 0;
    for (const object of this.live()) {
      const link = object.connector;
      if (!link) continue;
      const from = this.live().find((candidate) => candidate.id === link.from);
      const to = this.live().find((candidate) => candidate.id === link.to);
      if (!from || !to) {
        // an end was erased: the arrow stays where it was drawn, as a plain arrow
        object.connector = null;
        aimed += 1;
        continue;
      }
      const plan = connectorPlan(from.geometry as Rect, to.geometry as Rect, link.route ?? 'straight');
      object.geometry = { ...object.geometry, ...plan.box };
      object.connector = { ...link, points: plan.points };
      aimed += 1;
    }
    return aimed;
  }

  /** The bottom of everything written, so a new block can start below it instead of on top. */
  nextBottom(gap = 12): number {
    const bottom = this.live().reduce((max, obj) => Math.max(max, obj.geometry.y + obj.geometry.h), 0);
    return Math.round(bottom + gap);
  }

  /** The lowest point a block may reach: the current view plus one screen of room. */
  private pageBottom(): number {
    return Math.max(BOARD_HEIGHT, this.scroll + this.viewHeight, this.maxScroll() + this.viewHeight * 2);
  }

  /** How far the writing surface can slide before the lowest object is at the bottom edge. */
  maxScroll(): number {
    return Math.max(0, Math.round(this.contentBottom() - this.viewHeight));
  }

  /** Move the visible window, clamped to the written page. */
  scrollTo(y: number): number {
    this.scroll = clamp(Math.round(y), 0, this.maxScroll());
    return this.scroll;
  }

  scrollBy(dy: number): number {
    return this.scrollTo(this.scroll + dy);
  }

  /** Wipe the whole board as one undo step, and slide the surface back to the top. */
  eraseAll(): number {
    const ids = this.live().map((o) => o.id);
    if (ids.length === 0) return 0;
    this.scroll = 0;
    return this.eraseIds(ids).length;
  }

  /** The duster: everything whose box the rubber passes over is wiped, as one undo step. */
  eraseRegion(rect: { x: number; y: number; w: number; h: number }): BoardObject[] {
    const hits = this.objectsInRect(rect);
    if (hits.length === 0) return [];
    return this.eraseIds(hits.map((o) => o.id));
  }

  /** Everything a rubber band touched, in paint order. */
  objectsInRect(rect: { x: number; y: number; w: number; h: number }): BoardObject[] {
    return this.live().filter((obj) =>
      rectsTouch(rect, { x: obj.geometry.x, y: obj.geometry.y, w: obj.geometry.w, h: obj.geometry.h }),
    );
  }

  /** Text size, kept in a range a board can actually show. */
  fontSize(id: string, px: number): BoardObject | null {
    const size = Math.max(MIN_FONT, Math.min(MAX_FONT, Math.round(px)));
    return this.update(id, { style: { fontSize: size } });
  }

  /** Ink a teacher picked for the selected objects. */
  ink(id: string, ink: string): BoardObject | null {
    return this.update(id, { style: { ink } });
  }

  /** The marker-pen highlight behind text; null turns it off. */
  highlight(id: string, colour: string | null): BoardObject | null {
    return this.update(id, { style: { highlight: colour } });
  }

  /** Drag a corner or an edge: the object keeps its top-left and grows from there. */
  resize(id: string, w: number, h: number): BoardObject | null {
    const obj = this.live().find((o) => o.id === id);
    if (!obj || obj.locked) return null;
    const nextW = clamp(Math.round(w), 40, BOARD_WIDTH - obj.geometry.x);
    const nextH = clamp(Math.round(h), 24, this.pageBottom() - obj.geometry.y);
    return this.update(id, { geometry: { ...obj.geometry, w: nextW, h: nextH } as Geometry });
  }

  /**
   * Line selected objects up on their own bounding box, so nothing leaves the board and one object is
   * a no-op. Rotated objects align by their unrotated box; turning does not change `x`/`y` here.
   */
  align(ids: string[], mode: AlignMode): BoardObject[] {
    const targets = this.live().filter((o) => ids.includes(o.id));
    if (targets.length < 2) return [];
    const left = Math.min(...targets.map((o) => o.geometry.x));
    const right = Math.max(...targets.map((o) => o.geometry.x + o.geometry.w));
    const top = Math.min(...targets.map((o) => o.geometry.y));
    const bottom = Math.max(...targets.map((o) => o.geometry.y + o.geometry.h));
    const centreX = (left + right) / 2;
    const centreY = (top + bottom) / 2;
    return this.updateMany(
      ids,
      (o) => {
        const g = o.geometry;
        if (mode === 'left') return { geometry: { ...g, x: left } as Geometry };
        if (mode === 'right') return { geometry: { ...g, x: right - g.w } as Geometry };
        if (mode === 'center') return { geometry: { ...g, x: Math.round(centreX - g.w / 2) } as Geometry };
        if (mode === 'top') return { geometry: { ...g, y: top } as Geometry };
        if (mode === 'bottom') return { geometry: { ...g, y: bottom - g.h } as Geometry };
        return { geometry: { ...g, y: Math.round(centreY - g.h / 2) } as Geometry };
      },
      'align',
    );
  }

  /**
   * Even gaps between three or more objects along one axis: the outer two keep their edges, the rest
   * are moved so the space between every neighbouring pair is equal. Two objects have nothing to
   * distribute, so they are left alone.
   */
  distribute(ids: string[], axis: DistributeAxis): BoardObject[] {
    const targets = this.live().filter((o) => ids.includes(o.id));
    if (targets.length < 3) return [];
    const horizontal = axis === 'horizontal';
    const extent = (o: BoardObject) => (horizontal ? o.geometry.w : o.geometry.h);
    const start = (o: BoardObject) => (horizontal ? o.geometry.x : o.geometry.y);
    const end = (o: BoardObject) => (horizontal ? o.geometry.x + o.geometry.w : o.geometry.y + o.geometry.h);
    const ordered = [...targets].sort((a, b) => start(a) - start(b));
    const first = Math.min(...targets.map(start));
    const last = Math.max(...targets.map(end));
    const total = ordered.reduce((sum, o) => sum + extent(o), 0);
    const gap = (last - first - total) / (ordered.length - 1);
    const position = new Map<string, number>();
    let cursor = first;
    for (const o of ordered) {
      position.set(o.id, Math.round(cursor));
      cursor += extent(o) + gap;
    }
    return this.updateMany(
      ids,
      (o) =>
        horizontal
          ? { geometry: { ...o.geometry, x: position.get(o.id)! } as Geometry }
          : { geometry: { ...o.geometry, y: position.get(o.id)! } as Geometry },
      'distribute',
    );
  }

  /**
   * Bind two or more objects into one group; one undo takes the grouping back. Selecting objects that are
   * already grouped nests them: the new group becomes their parent and each member keeps its own group id
   * underneath it, so grouping twice gives two levels rather than flattening the first one.
   */
  group(ids: string[]): BoardObject[] {
    const targets = this.live().filter((o) => ids.includes(o.id));
    if (targets.length < 2) return [];
    const parent = this.nextGroupId();
    return this.updateMany(
      ids,
      (obj) => ({ group: obj.group ? `${parent}/${obj.group}` : parent }),
      'group',
    );
  }

  /** Take one level out: `g3/g7` becomes `g7`, and a one-level group becomes free. */
  ungroup(ids: string[]): BoardObject[] {
    return this.updateMany(
      ids,
      (obj) => {
        if (!obj.group) return {};
        const cut = obj.group.indexOf('/');
        return { group: cut === -1 ? null : obj.group.slice(cut + 1) };
      },
      'ungroup',
    );
  }

  /** Paint the selection above everything else, keeping the selection's own order. */
  raise(ids: string[]): BoardObject[] {
    const targets = this.live().filter((o) => ids.includes(o.id)).sort((a, b) => a.z - b.z);
    if (targets.length === 0) return [];
    const order = new Map(targets.map((o) => [o.id, ++this.zCounter]));
    return this.updateMany(ids, (o) => ({ z: order.get(o.id) ?? o.z }), 'front');
  }

  /** Paint the selection under everything else, keeping the selection's own order. */
  lower(ids: string[]): BoardObject[] {
    const targets = this.live().filter((o) => ids.includes(o.id)).sort((a, b) => a.z - b.z);
    if (targets.length === 0) return [];
    const base = Math.min(...this.live().map((o) => o.z)) - 1;
    const order = new Map(targets.map((o, i) => [o.id, base + i]));
    return this.updateMany(ids, (o) => ({ z: order.get(o.id) ?? o.z }), 'back');
  }

  eraseIds(ids: string[]): BoardObject[] {
    const targets = this.live().filter((o) => ids.includes(o.id));
    if (targets.length === 0) return [];
    this.pushHistory('erase');
    for (const t of targets) {
      t.deleted = true;
      t.version += 1;
    }
    this.refreshConnectors();
    return targets;
  }

  /** Resolves a spoken reference ("ABC", "শেষের লাইন") to objects. Ambiguity is reported, not guessed. */
  findByLabel(query: string): { matches: BoardObject[]; ambiguous: boolean } {
    const q = normaliseLabel(query);
    if (!q) return { matches: [], ambiguous: false };
    // a teacher says "3x + 4y = 12" while the board holds "3x+4y=12": spacing is not a difference
    const compact = q.replace(/\s+/g, '');
    const live = this.live();
    const exact = live.filter(
      (o) =>
        // the activity log tells the teacher to say the object id, so the id must resolve
        o.id.toLowerCase() === q ||
        normaliseLabel(o.label) === q ||
        normaliseLabel(o.text) === q ||
        compactValue(o.label) === compact ||
        compactValue(o.text) === compact,
    );
    if (exact.length > 0) return { matches: exact, ambiguous: exact.length > 1 };
    const contains = live.filter((o) => normaliseLabel(o.label).includes(q) || normaliseLabel(o.text).includes(q));
    if (contains.length > 0) return { matches: contains, ambiguous: contains.length > 1 };
    // last resort: the teacher named a kind of object ("গ্রাফটা"), with a suffix the label lacks
    const noun = nounOf(q);
    if (noun) {
      const ofKind = live.filter(noun.matches);
      if (ofKind.length > 0) return { matches: ofKind, ambiguous: ofKind.length > 1 };
    }
    return { matches: [], ambiguous: false };
  }

  lastLine(): BoardObject | null {
    const lines = this.live().filter((o) => o.type === 'text' || o.type === 'equation');
    if (lines.length === 0) return null;
    return lines.reduce((a, b) => (a.z > b.z ? a : b));
  }

  clear(): BoardObject[] {
    const live = this.live();
    if (live.length === 0) return [];
    this.pushHistory('clear');
    for (const o of live) {
      o.deleted = true;
      o.version += 1;
    }
    return live;
  }

  live(): BoardObject[] {
    return this.objects.filter((o) => !o.deleted).sort((a, b) => a.z - b.z);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /**
   * How many undo steps are held. The page seams live on the classroom rather than on the board, so a page
   * edit records them against this depth and follows undo without guessing which entry was taken back.
   */
  get historyDepth(): number {
    return this.undoStack.length;
  }

  undo(): boolean {
    const entry = this.undoStack.pop();
    if (!entry) return false;
    this.redoStack.push({ objects: this.objects.map(clone), zCounter: this.zCounter, label: entry.label });
    this.objects = entry.objects.map(clone);
    this.zCounter = entry.zCounter;
    return true;
  }

  redo(): boolean {
    const entry = this.redoStack.pop();
    if (!entry) return false;
    this.undoStack.push({ objects: this.objects.map(clone), zCounter: this.zCounter, label: entry.label });
    this.objects = entry.objects.map(clone);
    this.zCounter = entry.zCounter;
    return true;
  }

  toJSON() {
    return {
      objects: this.objects.map(clone),
      zCounter: this.zCounter,
      idCounter: this.idCounter,
      scroll: this.scroll,
    };
  }

  load(state: { objects: BoardObject[]; zCounter: number; idCounter: number; scroll?: number; zoom?: number; panX?: number }) {
    this.objects = state.objects.map(clone);
    // a class saved before a paragraph's box followed its lines still has h = one line; grow it so
    // the paragraph can be rubber-banded and clamped as a whole (never shrink a fitted column)
    for (const obj of this.objects) {
      if (obj.type !== 'text' || obj.style.note) continue;
      const natural = textBoxHeight(obj.text, obj.style.fontSize);
      if (obj.geometry.h < natural) obj.geometry = { ...obj.geometry, h: natural };
    }
    this.zCounter = state.zCounter;
    this.idCounter = state.idCounter;
    this.zoom = Math.max(0.5, Math.min(4, state.zoom ?? 1));
    this.panX = state.panX ?? 0;
    this.scroll = state.scroll ?? 0;
    this.clampView();
    this.undoStack = [];
    this.redoStack = [];
  }

  private pushHistory(label: string) {
    this.undoStack.push({ objects: this.objects.map(clone), zCounter: this.zCounter, label });
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
  }

  private nextId(): string {
    this.idCounter += 1;
    return `WB-${String(this.idCounter).padStart(6, '0')}`;
  }

  /** The book currently on the board, if any: it decides which side stays free for writing. */
  activeBook(): BoardObject | null {
    const books = this.live().filter((o) => o.type === 'book' && o.book);
    return books.length ? books[books.length - 1] : null;
  }

  /**
   * Where a new block should start. With a book on one side, a line stays on the empty side; without
   * one it stacks under the last written line. Width is considered, so a wide definition does not run
   * under the book.
   */
  writingSpot(w = 360): { x: number; y: number } {
    const book = this.activeBook();
    if (!book) return { x: 80, y: this.nextY() };
    const b = book.geometry;
    const dock = book.book?.dock ?? 'free';
    const pad = 24;
    const top = this.scroll + 40;
    const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top', center: 'bottom' } as const;
    let side: 'left' | 'right' | 'top' | 'bottom' = dock === 'free' ? (b.x + b.w / 2 < BOARD_WIDTH / 2 ? 'right' : 'left') : opposite[dock];
    if ((side === 'left' || side === 'right') && (side === 'right' ? BOARD_WIDTH - (b.x + b.w) - 40 : b.x - 40) < w) {
      side = 'bottom';
    }
    if (side === 'right') {
      const x = Math.min(BOARD_WIDTH - w - 40, b.x + b.w + pad);
      return { x: Math.max(40, x), y: this.nextColumnY(Math.max(40, x), top) };
    }
    if (side === 'left') {
      const x = 40;
      return { x, y: this.nextColumnY(x, Math.max(top, b.y)) };
    }
    if (side === 'bottom') return { x: 40, y: Math.max(top, b.y + b.h + pad) };
    return { x: 40, y: this.nextColumnY(40, top) };
  }

  /** The bottom of the writing already in one column, never above the visible top. */
  private nextColumnY(x: number, top: number): number {
    const bottom = this.live()
      .filter((o) => (o.type === 'text' || o.type === 'equation') && Math.abs(o.geometry.x - x) < 160 && o.geometry.y >= top - 80)
      .reduce((max, o) => Math.max(max, o.geometry.y + o.geometry.h), top - 12);
    return Math.round(Math.max(top, bottom + 12));
  }

  private nextY(): number {
    const lines = this.live().filter((o) => o.type === 'text' || o.type === 'equation');
    const last = lines.length ? lines[lines.length - 1].geometry : null;
    // a chalkboard is written densely: the gap is a breath between lines, not a paragraph break
    return last ? last.y + last.h + 12 : 60;
  }
}

function clone(o: BoardObject): BoardObject {
  return {
    ...o,
    geometry: { ...o.geometry },
    style: { ...o.style },
    table: o.table ? { ...o.table, cells: [...o.table.cells] } : null,
    book: o.book ? { ...o.book, pages: [...o.book.pages] } : null,
    // snapshots share nothing with the live board: undo must not mutate a restored curve
    plot: o.plot ? { ...o.plot, points: o.plot.points.map(([x, y]) => [x, y] as [number, number]) } : null,
  };
}

function compactValue(s: string): string {
  return normaliseLabel(s).replace(/\s+/g, '');
}

export function normaliseLabel(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u0964।.,!?"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function deriveLabel(text: string): string {
  return text.trim().slice(0, 48);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
