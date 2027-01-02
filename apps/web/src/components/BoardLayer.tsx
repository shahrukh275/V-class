import katex from 'katex';
import { FigureBody } from './FigureBody';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import 'katex/dist/katex.min.css';
import { angleTo, boardView, lineOffset, lineStep, normaliseRect, objectsInView, viewDelta, viewPoint, type BoardView } from '../engine/board';
import { formatTick, ticks, type PlotSpec } from '../engine/math/plot';
import { PALETTES, resolveInk } from '../engine/board-palette';
import type { BoardObject, BoardTheme, BoardTool, BoardWallpaper, Lang } from '../engine/types';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/types';
import { loadBookBoxes } from '../engine/book-text';
import type { PageBoxes } from '../pdf-import';

interface Props {
  objects: BoardObject[];
  /** vertical slide of the writing surface, so a full board scrolls instead of overwriting */
  scroll?: number;
  /** zoomed viewport; when absent the full 1280×720 board at the current scroll is used */
  view?: BoardView;
  selected: string[];
  interactive: boolean;
  /** board theme: white, black, green or navy */
  theme?: BoardTheme;
  /** what is printed on the surface: grid, ruled lines, dots, or nothing */
  wallpaper?: BoardWallpaper;
  /** what a pointer drag means: pick, rub out, chalk, or drop a note */
  tool?: BoardTool;
  /** the selection is waiting for its new place: the next tap moves it instead of drawing */
  placing?: boolean;
  /** y lines that cut the written page into pages, drawn as a labelled seam (ADR-110) */
  pageBreaks?: number[];
  /** the teacher's chosen writing point, drawn as a caret until the next block starts */
  writeCursor?: { x: number; y: number } | null;
  /** a click on empty board with the note tool: where the note goes, in board units */
  onBoardClick?: (point: { x: number; y: number }) => void;
  /** the duster passed over this rectangle */
  onErase?: (rect: { x: number; y: number; w: number; h: number }) => void;
  /** a free-hand chalk or highlighter line finished */
  onStroke?: (points: { x: number; y: number }[], kind?: 'chalk' | 'highlighter') => void;
  /** axis labels follow the language the teacher writes in */
  lang?: Lang;
  onSelect?: (id: string | null, additive?: boolean) => void;
  /** a pointer drag with the pan tool: dx/dy are already in board units */
  onPan?: (dx: number, dy: number) => void;
  /** a pointer drag on an object: dx/dy are already in board units */
  onMoveObject?: (id: string, dx: number, dy: number) => void;
  /** a move drag began/ended, so the whole gesture is one undo step */
  onMoveStart?: () => void;
  onMoveEnd?: () => void;
  /** a drag began on one line of a prose block: detach that line and return the new object's id */
  onSelectLine?: (id: string, lineIndex: number) => string | null;
  /** a corner drag on the selection: the new width and height, in board units */
  onResizeObject?: (id: string, w: number, h: number) => void;
  /**
   * A rubber band was released: the caller decides what the rectangle means. `additive` is true when
   * Shift was held as the band started, which means "add these to what is already chosen".
   */
  onSelectRect?: (rect: { x: number; y: number; w: number; h: number }, additive?: boolean) => void;
  /** A rotate-handle drag: begin once, then absolute degrees, then end. */
  onRotateStart?: () => void;
  /** A group turn is a delta: every chosen object keeps its own angle and moves by this much. */
  onRotateBy?: (degrees: number) => void;
  onRotate?: (degrees: number) => void;
  onRotateEnd?: () => void;
}

function renderLatex(latex: string, fontSize: number): string {
  return katex.renderToString(latex, {
    throwOnError: false,
    // display mode gives book-style fractions, the look a school textbook prints
    displayMode: true,
    output: 'html',
    strict: false,
    trust: false,
    errorColor: '#b00020',
  }).replace('<span class="katex"', `<span style="font-size:${fontSize}px" class="katex"`);
}

/** Board content only. The avatar is a separate layer (see AvatarLayer) so it can never touch content. */
/**
 * Board typography. The Bengali face is bundled (offline rule), and the line spacing grows a hair
 * per line so a long explanation does not set like a paragraph from a book — chalk drifts down.
 */
const CHALK_FONT = '"VClass Bengali", "Noto Sans Bengali", "Hind Siliguri", Inter, system-ui, sans-serif';

/** How long a gesture may stay silent before a new press may take the board back. */
const STALE_GESTURE_MS = 3000;

const pointerIdOf = (e: { pointerId?: number }) => (typeof e.pointerId === 'number' ? e.pointerId : 0);

/**
 * Pointer capture keeps a stroke alive when the finger leaves the board's box. It is an optimisation,
 * not a requirement: a browser that refuses it (or has no pointer state, as in a test) must still draw.
 */
function capture(element: Element, id: number) {
  try {
    (element as Element & { setPointerCapture?: (pointerId: number) => void }).setPointerCapture?.(id);
  } catch {
    /* the stroke still follows pointermove on the surface */
  }
}


/** Which painted line of a multi-line prose block the pointer is on, or null for any other object. */
function lineUnder(
  obj: BoardObject,
  clientX: number,
  clientY: number,
  svg: SVGSVGElement | null,
  view: BoardView,
): { id: string; index: number } | null {
  if (obj.type !== 'text' || obj.style.note || !obj.text.includes('\n') || !svg) return null;
  const box = svg.getBoundingClientRect();
  const at = viewPoint(box, clientX, clientY, box.left, box.top, view);
  const lines = obj.text.split('\n').length;
  const local = at.y - obj.geometry.y;
  let index = 0;
  while (index + 1 < lines && lineOffset(index + 1, obj.style.fontSize) <= local) index += 1;
  return { id: obj.id, index };
}

export function BoardLayer({ objects, scroll = 0, view: propView, selected, interactive, theme = 'white', wallpaper = 'grid', tool = 'select', placing = false, pageBreaks = [], writeCursor = null, lang = 'bn', onBoardClick, onSelect, onPan, onMoveObject, onMoveStart, onMoveEnd, onSelectLine, onResizeObject, onSelectRect, onErase, onStroke, onRotateStart, onRotate, onRotateBy, onRotateEnd }: Props) {
  const view = propView ?? boardView(scroll);
  /** Where the pointer started, in screen pixels, and what is being dragged. */
  const drag = useRef<{ id: string; x: number; y: number; w: number; h: number; mode: 'move' | 'resize' } | null>(null);
  /** A hand-tool drag in screen pixels; the board itself is panned in board units. */
  const panning = useRef<{ x: number; y: number } | null>(null);
  /** A prose block painted several lines; a drag on one line detaches it on the first movement. */
  const pendingLine = useRef<{ id: string; index: number } | null>(null);

  // A rubber band only exists while the pointer is down on empty board, never on an object. It is state,
  // not a ref, because the dashed rectangle has to follow the pointer on screen.
  const [band, setBand] = useState<{ from: { x: number; y: number }; to: { x: number; y: number } } | null>(null);
  // A rotation drag needs the object's centre, captured when the handle is grabbed.
  const turning = useRef<{ center: { x: number; y: number }; last: number; relative: boolean } | null>(null);
  // Shift was held when the band started, so the band adds to the selection instead of replacing it.
  const bandAdditive = useRef(false);
  // Duster and chalk drags: a ref for the gesture, state only for what the screen must redraw.
  const erasing = useRef<{ x: number; y: number } | null>(null);
  const chalking = useRef<{ x: number; y: number }[] | null>(null);
  const lasering = useRef(false);
  const laserTimer = useRef<number | null>(null);
  const [chalkLine, setChalkLine] = useState<{ x: number; y: number }[] | null>(null);
  const [dusterAt, setDusterAt] = useState<{ x: number; y: number } | null>(null);
  const [laserAt, setLaserAt] = useState<{ x: number; y: number } | null>(null);
  /**
   * The pointer that owns the current gesture. A phone puts a palm down with the stylus, and a second
   * pointer must not start a second stroke; the owner is also what lets `pointerleave` be ignored.
   */
  const owner = useRef<number | null>(null);
  const ownerAt = useRef(0);
  const lastPenAt = useRef(0);
  /** When a touch pointer was last seen, so the touch-event fallback can stay silent. */
  const pointerSawTouch = useRef(0);
  /** The svg itself: a drag must be captured here, because the object under the finger is re-rendered. */
  const root = useRef<SVGSVGElement | null>(null);
  /** The pointer or touch a rescue took over, so the window listeners can carry it to its end. */
  const rescue = useRef<{ id: number; byTouch: boolean } | null>(null);

  const beginObjectDrag = (
    obj: BoardObject,
    clientX: number,
    clientY: number,
    pointerId: number,
    mode: 'move' | 'resize',
    element: Element,
  ) => {
    if (!interactive) return false;
    if (placing && root.current) {
      finish();
      const box = root.current.getBoundingClientRect();
      onBoardClick?.(viewPoint(box, clientX, clientY, box.left, box.top, view));
      return true;
    }
    if (!claimPointer(pointerId, element)) return false;
    if (mode === 'move') onMoveStart?.();
    // Dragging an unselected paragraph pulls one painted line out; a selected block moves whole.
    pendingLine.current =
      mode === 'move' && !selected.includes(obj.id)
        ? lineUnder(obj, clientX, clientY, root.current, view)
        : null;
    drag.current = { id: obj.id, x: clientX, y: clientY, w: obj.geometry.w, h: obj.geometry.h, mode };
    return true;
  };

  const startDrag = (e: ReactPointerEvent, obj: BoardObject, mode: 'move' | 'resize') => {
    e.stopPropagation();
    beginObjectDrag(obj, e.clientX, e.clientY, pointerIdOf(e), mode, e.currentTarget as Element);
  };

  const moveTo = (x: number, y: number, box: DOMRect) => {
    if (lasering.current) {
      setLaserAt(viewPoint(box, x, y, box.left, box.top, view));
      return;
    }
    if (erasing.current || chalking.current) {
      const at = viewPoint(box, x, y, box.left, box.top, view);
      if (erasing.current) {
        erasing.current = at;
        setDusterAt(at);
        onErase?.({ x: at.x - 26, y: at.y - 26, w: 52, h: 52 });
      } else if (chalking.current) {
        chalking.current = [...chalking.current, at];
        setChalkLine(chalking.current);
      }
      return;
    }
    if (panning.current) {
      const { dx, dy } = viewDelta(box, x - panning.current.x, y - panning.current.y, view);
      panning.current = { x, y };
      onPan?.(dx, dy);
      return;
    }
    if (turning.current) {
      const at = viewPoint(box, x, y, box.left, box.top, view);
      const turn = turning.current;
      const angle = angleTo(turn.center, at);
      if (turn.relative) {
        // a group keeps each object's own angle and turns by the difference; the 0/360 seam must not
        // turn the block backwards
        const delta = ((angle - turn.last + 540) % 360) - 180;
        turn.last = angle;
        onRotateBy?.(delta);
      } else {
        onRotate?.(angle);
      }
      return;
    }
    if (band) {
      const to = viewPoint(box, x, y, box.left, box.top, view);
      setBand({ from: band.from, to });
      return;
    }
    const session = drag.current;
    if (!session) return;
    const { dx, dy } = viewDelta(box, x - session.x, y - session.y, view);
    if (dx === 0 && dy === 0) return;
    session.x = x;
    session.y = y;
    if (session.mode === 'move') {
      const line = pendingLine.current;
      if (line) {
        pendingLine.current = null;
        const detached = onSelectLine?.(line.id, line.index);
        if (detached) session.id = detached;
      }
      onMoveObject?.(session.id, dx, dy);
      return;
    }
    session.w += dx;
    session.h += dy;
    onResizeObject?.(session.id, session.w, session.h);
  };

  /** True while the gesture belongs to this pointer id, or nobody holds it and it is free to take. */
  const claimPointer = (id: number, element: Element) => {
    if (owner.current !== null) {
      // a gesture that ended without pointerup (a notification, an app switch) must not lock the board
      if (Date.now() - ownerAt.current < STALE_GESTURE_MS) return false;
    }
    owner.current = id;
    ownerAt.current = Date.now();
    capture(root.current ?? element, id);
    return true;
  };

  const finish = () => {
    owner.current = null;
    if (panning.current) {
      panning.current = null;
      return;
    }
    if (erasing.current) {
      erasing.current = null;
      setDusterAt(null);
      return;
    }
    if (lasering.current) {
      lasering.current = false;
      if (laserTimer.current !== null) window.clearTimeout(laserTimer.current);
      laserTimer.current = window.setTimeout(() => setLaserAt(null), 700);
      return;
    }
    if (chalking.current) {
      const points = chalking.current;
      chalking.current = null;
      setChalkLine(null);
      if (points.length > 1) onStroke?.(points, tool === 'highlighter' ? 'highlighter' : 'chalk');
      return;
    }
    if (turning.current) {
      turning.current = null;
      onRotateEnd?.();
    }
    const session = drag.current;
    drag.current = null;
    pendingLine.current = null;
    if (session?.mode === 'move') onMoveEnd?.();
    const finished = band;
    setBand(null);
    if (!finished) return;
    const rect = normaliseRect(finished.from, finished.to);
    const additive = bandAdditive.current;
    bandAdditive.current = false;
    // a click, not a drag: nothing was being chosen
    if (rect.w < 6 && rect.h < 6) return;
    onSelectRect?.(rect, additive);
  };

  const startAt = (x: number, y: number, id: number, target: Element, svg: SVGSVGElement) => {
    if (!interactive) return;
    const painting = tool === 'chalk' || tool === 'highlighter' || tool === 'duster' || tool === 'laser';
    const onSurface = target === svg || target.getAttribute?.('data-board-surface') === '1';
    if (!painting && !onSurface) return;
    if (!claimPointer(id, svg)) return;
    const box = svg.getBoundingClientRect();
    const at = viewPoint(box, x, y, box.left, box.top, view);
    if (placing) {
      finish();
      onBoardClick?.(at);
      return;
    }
    onSelect?.(null);
    if (tool === 'pan') {
      panning.current = { x, y };
      return;
    }
    if (tool === 'duster') {
      erasing.current = at;
      setDusterAt(at);
      onErase?.({ x: at.x - 26, y: at.y - 26, w: 52, h: 52 });
      return;
    }
    if (tool === 'chalk' || tool === 'highlighter') {
      chalking.current = [at];
      setChalkLine([at]);
      return;
    }
    if (tool === 'laser') {
      lasering.current = true;
      if (laserTimer.current !== null) window.clearTimeout(laserTimer.current);
      setLaserAt(at);
      return;
    }
    if (tool === 'note') {
      finish();
      onBoardClick?.(at);
      return;
    }
    setBand({ from: at, to: at });
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    // A right click or a hover pen is not a stroke; a touch and a pen are.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch') pointerSawTouch.current = Date.now();
    // a palm that lands after the stylus must not draw its own line
    if (e.pointerType === 'pen') lastPenAt.current = Date.now();
    if (e.pointerType === 'touch' && Date.now() - lastPenAt.current < 1500) return;
    bandAdditive.current = e.shiftKey;
    startAt(e.clientX, e.clientY, pointerIdOf(e), e.target as Element, e.currentTarget);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') pointerSawTouch.current = Date.now();
    if (owner.current !== null && pointerIdOf(e) !== owner.current) return;
    if (owner.current === null) return;
    ownerAt.current = Date.now();
    moveTo(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
  };

  const endDrag = (e?: ReactPointerEvent<SVGSVGElement>) => {
    // A touch drag fires pointerleave while the finger is still down; ending there threw the stroke
    // away and is why a finger or a pen could not write on a touch screen. Only up/cancel end it.
    if (e && owner.current !== null && pointerIdOf(e) !== owner.current) return;
    finish();
  };

  /**
   * Some Android WebViews deliver touch but no usable pointer events. The finger handlers below are a
   * fallback, silenced whenever a real touch pointer was seen in the last second, so a browser with
   * working pointer events never draws a stroke twice.
   */
  useEffect(() => {
    const svg = root.current;
    if (!svg || !interactive) return;
    const untouched = () => Date.now() - pointerSawTouch.current > 1000;
    const begin = (e: TouchEvent) => {
      if (!untouched()) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      e.preventDefault();
      const target = e.target as Element;
      const group = target.closest?.('g.board-object');
      const id = group?.getAttribute('data-object-id');
      const obj = id ? objects.find((o) => o.id === id) : undefined;
      if (group && obj) {
        if (!placing && !selected.includes(obj.id)) onSelect?.(obj.id, false);
        beginObjectDrag(obj, touch.clientX, touch.clientY, touch.identifier, 'move', group);
        return;
      }
      bandAdditive.current = false;
      startAt(touch.clientX, touch.clientY, touch.identifier, target, svg);
    };
    const moving = (e: TouchEvent) => {
      if (!untouched() || owner.current === null) return;
      const touch = [...Array.from(e.changedTouches)].find((t) => t.identifier === owner.current);
      if (!touch) return;
      e.preventDefault();
      ownerAt.current = Date.now();
      moveTo(touch.clientX, touch.clientY, svg.getBoundingClientRect());
    };
    const ended = (e: TouchEvent) => {
      if (owner.current === null) return;
      const touch = [...Array.from(e.changedTouches)].find((t) => t.identifier === owner.current);
      if (!touch) return;
      e.preventDefault();
      finish();
    };
    svg.addEventListener('touchstart', begin, { passive: false });
    svg.addEventListener('touchmove', moving, { passive: false });
    svg.addEventListener('touchend', ended, { passive: false });
    svg.addEventListener('touchcancel', ended, { passive: false });
    return () => {
      svg.removeEventListener('touchstart', begin);
      svg.removeEventListener('touchmove', moving);
      svg.removeEventListener('touchend', ended);
      svg.removeEventListener('touchcancel', ended);
    };
    // startAt/moveTo/finish close over the current props on every render, and the listeners are cheap
  });

  /**
   * The last line of defence: a stroke that starts even when the board never receives the event.
   *
   * A phone that reports touch but delivers nothing to the SVG, or an element lying over it, left the
   * teacher drawing on a board that silently ignored the finger. These listeners sit on `window` in the
   * capture phase and act only if the ordinary path did not claim the pointer within 60 ms, so a browser
   * that works normally never draws twice. Buttons, inputs and floating panels are left alone.
   *
   * A rescued gesture is carried by touch events, because the browser cancels the pointer of a touch it
   * decides is a scroll (the overlay case) and a pointer-only rescue would end at the first move.
   */
  useEffect(() => {
    if (!interactive || (tool !== 'chalk' && tool !== 'highlighter' && tool !== 'duster')) return;
    let pending: { x: number; y: number; id: number } | null = null;
    const control = (target: Element | null) =>
      Boolean(target?.closest?.('button, input, select, textarea, a, [role="dialog"], .toolbar, .seg, .popover, .menu, .panel'));
    const begin = (x: number, y: number, id: number, target: Element | null, byTouch: boolean) => {
      if (control(target)) return;
      pending = { x, y, id };
      const start = pending;
      window.setTimeout(() => {
        if (pending !== start) return;
        pending = null;
        const svg = root.current;
        if (!svg || owner.current !== null) return;
        const box = svg.getBoundingClientRect();
        if (start.x < box.left || start.x > box.right || start.y < box.top || start.y > box.bottom) return;
        bandAdditive.current = false;
        startAt(start.x, start.y, start.id, svg, svg);
        if (owner.current === start.id) rescue.current = { id: start.id, byTouch };
      }, 60);
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      begin(e.clientX, e.clientY, e.pointerId, e.target as Element | null, false);
    };
    const touchStart = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (t) begin(t.clientX, t.clientY, t.identifier, e.target as Element | null, true);
    };
    const touchAt = (e: TouchEvent, id: number) => Array.from(e.changedTouches).find((t) => t.identifier === id);
    const touchMove = (e: TouchEvent) => {
      const taken = rescue.current;
      const svg = root.current;
      if (!taken?.byTouch || !svg) return;
      const t = touchAt(e, taken.id);
      if (!t) return;
      e.preventDefault();
      ownerAt.current = Date.now();
      moveTo(t.clientX, t.clientY, svg.getBoundingClientRect());
    };
    const touchEnd = (e: TouchEvent) => {
      const taken = rescue.current;
      if (!taken?.byTouch || !touchAt(e, taken.id)) return;
      rescue.current = null;
      finish();
    };
    const pointerMove = (e: PointerEvent) => {
      const taken = rescue.current;
      const svg = root.current;
      if (!taken || taken.byTouch || e.pointerId !== taken.id || !svg) return;
      ownerAt.current = Date.now();
      moveTo(e.clientX, e.clientY, svg.getBoundingClientRect());
    };
    const pointerEnd = (e: PointerEvent) => {
      const taken = rescue.current;
      if (!taken || taken.byTouch || e.pointerId !== taken.id) return;
      rescue.current = null;
      finish();
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', pointerMove, true);
    window.addEventListener('pointerup', pointerEnd, true);
    window.addEventListener('pointercancel', pointerEnd, true);
    window.addEventListener('touchstart', touchStart, { capture: true, passive: true });
    window.addEventListener('touchmove', touchMove, { capture: true, passive: false });
    window.addEventListener('touchend', touchEnd, { capture: true, passive: true });
    window.addEventListener('touchcancel', touchEnd, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', pointerMove, true);
      window.removeEventListener('pointerup', pointerEnd, true);
      window.removeEventListener('pointercancel', pointerEnd, true);
      window.removeEventListener('touchstart', touchStart, true);
      window.removeEventListener('touchmove', touchMove, true);
      window.removeEventListener('touchend', touchEnd, true);
      window.removeEventListener('touchcancel', touchEnd, true);
    };
    // no dependency list on purpose: the listeners are cheap, and re-registering each render keeps
    // them closing over the current tool, scroll and callbacks (the touch fallback does the same)
  });

  // A gesture that never got its pointerup (an app switch, a pulled notification) must not lock the board.
  useEffect(() => {
    const release = () => {
      if (owner.current !== null && Date.now() - ownerAt.current > STALE_GESTURE_MS) finish();
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') {
        owner.current = null;
        chalking.current = null;
        erasing.current = null;
        setChalkLine(null);
        setDusterAt(null);
      }
    };
    const timer = window.setInterval(release, 2000);
    window.addEventListener('blur', onHidden);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('blur', onHidden);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);

  const palette = PALETTES[theme];
  const { ink, grid, surface, frame } = palette;
  const inkFor = (value?: string) => resolveInk(theme, value);

  return (
    <svg
      ref={root}
      className="board-svg"
      // inline as well as in the stylesheet: a stale or overridden CSS bundle must not turn a finger
      // stroke into a page scroll on a phone
      style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMin meet"
      role="img"
      aria-label={palette.label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <defs>
        <pattern id="board-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke={grid} strokeWidth="1" />
        </pattern>
        <pattern id="board-ruled" width="40" height="36" patternUnits="userSpaceOnUse">
          <path d="M 0 36 L 40 36" fill="none" stroke={grid} strokeWidth="1" />
        </pattern>
        <pattern id="board-dots" width="40" height="40" patternUnits="userSpaceOnUse">
          <circle cx="20" cy="20" r="1.6" fill={grid} />
        </pattern>
        <radialGradient id="board-dust" cx="50%" cy="45%" r="70%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.05)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
        {/* chalk: a faint grain displacement makes the glyph edges rough, the way chalk breaks up on
            a slate, and a soft halo stands in for the dust that comes off the stick (ADR-068) */}
        <filter id="board-chalk" x="-6%" y="-12%" width="112%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="grain" />
          <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.1" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="board-chalk-dust" x="-8%" y="-14%" width="116%" height="134%">
          <feGaussianBlur stdDeviation="0.85" />
        </filter>
      </defs>
      {/* keyed by look, so changing the theme or wallpaper replays a short wipe instead of a flash */}
      <g key={`${theme}-${wallpaper}`} className="board-surface">
        <rect data-board-surface="1" x={view.x} y={view.y} width={view.w} height={view.h} fill={surface} style={{ transition: 'fill 480ms ease' }} />
        {wallpaper !== 'plain' && (
          <rect data-board-surface="1" x={view.x} y={view.y} width={view.w} height={view.h} fill={`url(#board-${wallpaper})`} />
        )}
      </g>
      {palette.dust && <rect data-board-surface="1" x={view.x} y={view.y} width={view.w} height={view.h} fill="url(#board-dust)" />}
      {pageBreaks.map((line: number, index: number) => (
        <g key={`page-break-${line}-${index}`} className="board-page-break" data-page-break={line}>
          <line
            x1={view.x}
            y1={line}
            x2={view.x + view.w}
            y2={line}
            stroke={ink}
            strokeOpacity={0.45}
            strokeWidth={2}
            strokeDasharray="14 10"
          />
          <text
            x={view.x + 18}
            y={line - 8}
            fontSize={20}
            fill={ink}
            fillOpacity={0.6}
            fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'
          >
            {`পাতা ${index + 2} · page ${index + 2}`}
          </text>
        </g>
      ))}
      <rect
        x={7}
        y={7}
        width={BOARD_WIDTH - 14}
        height={BOARD_HEIGHT - 14}
        fill="none"
        stroke={frame}
        strokeWidth={14}
        rx={6}
        pointerEvents="none"
      />

      {(() => {
        if (!interactive || selected.length === 0) return null;
        const chosen = objectsInView(objects, view).filter((o) => selected.includes(o.id));
        if (chosen.length === 0) return null;
        // one object turns to the pointer's angle; a block turns by the difference, so a line already
        // tilted 20° stays tilted 20° inside the turned block
        const left = Math.min(...chosen.map((o) => o.geometry.x));
        const top = Math.min(...chosen.map((o) => o.geometry.y));
        const right = Math.max(...chosen.map((o) => o.geometry.x + o.geometry.w));
        const bottom = Math.max(...chosen.map((o) => o.geometry.y + o.geometry.h));
        const single = chosen.length === 1 ? chosen[0] : null;
        const x = single ? single.geometry.x : left;
        const y = single ? single.geometry.y : top;
        const w = single ? single.geometry.w : right - left;
        const h = single ? single.geometry.h : bottom - top;
        const knob = { x: x + w / 2, y: y - 34 };
        const centre = { x: x + w / 2, y: y + h / 2 };
        return (
          <g className="rotate-handle">
            {!single && (
              <rect x={left - 4} y={top - 4} width={right - left + 8} height={bottom - top + 8} fill="none" stroke="#1d7dfa" strokeWidth={1.5} strokeDasharray="6 4" pointerEvents="none" />
            )}
            <line x1={x + w / 2} y1={y} x2={knob.x} y2={knob.y + 10} stroke="#1d7dfa" strokeWidth={2} strokeDasharray="4 3" />
            <circle
              cx={knob.x}
              cy={knob.y}
              r={13}
              fill="#ffffff"
              stroke="#1d7dfa"
              strokeWidth={2}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                const id = typeof e.pointerId === 'number' ? e.pointerId : 0;
                if (owner.current !== null) return;
                owner.current = id;
                capture(root.current ?? (e.currentTarget as Element), id);
                const box = root.current?.getBoundingClientRect();
                const grab = box ? angleTo(centre, viewPoint(box, e.clientX, e.clientY, box.left, box.top, view)) : 0;
                turning.current = { center: centre, last: grab, relative: !single };
                onRotateStart?.();
              }}
            />
            <path
              d={`M ${knob.x - 6} ${knob.y + 2} a 6 6 0 1 1 3 5`}
              fill="none"
              stroke="#1d7dfa"
              strokeWidth={1.6}
              strokeLinecap="round"
              pointerEvents="none"
            />
          </g>
        );
      })()}

      {dusterAt && (
        <g pointerEvents="none">
          <rect x={dusterAt.x - 26} y={dusterAt.y - 26} width={52} height={52} rx={6} fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.55)" strokeWidth={2} strokeDasharray="5 4" />
        </g>
      )}

      {chalkLine && chalkLine.length > 1 && (
        <polyline
          points={chalkLine.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke={tool === 'highlighter' ? 'rgba(250, 204, 21, 0.42)' : ink}
          strokeWidth={tool === 'highlighter' ? 22 : 6}
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}

      {laserAt && (
        <g data-laser pointerEvents="none">
          <circle cx={laserAt.x} cy={laserAt.y} r={22} fill="rgba(239, 68, 68, 0.18)" />
          <circle cx={laserAt.x} cy={laserAt.y} r={7} fill="rgba(239, 68, 68, 0.55)" />
          <circle cx={laserAt.x} cy={laserAt.y} r={3} fill="#ef4444" />
        </g>
      )}

      {band && (() => {
        const rect = normaliseRect(band.from, band.to);
        return (
          <rect
            className="board-band"
            x={rect.x}
            y={rect.y}
            width={rect.w}
            height={rect.h}
            fill="rgba(29,125,250,0.10)"
            stroke="#1d7dfa"
            strokeWidth={2}
            strokeDasharray="6 4"
            pointerEvents="none"
          />
        );
      })()}

      {/* only what the window can see: on a long board this is a few dozen objects, not hundreds */}
      <g data-drawn={objectsInView(objects, view).length}>
      {writeCursor && (
        <g data-write-cursor pointerEvents="none">
          <line x1={writeCursor.x} y1={writeCursor.y - 10} x2={writeCursor.x} y2={writeCursor.y + 38} stroke="#1d7dfa" strokeWidth={3} strokeDasharray="5 4" />
          <circle cx={writeCursor.x} cy={writeCursor.y + 40} r={4} fill="#1d7dfa" />
          <text x={writeCursor.x + 10} y={writeCursor.y + 34} fill="#1d7dfa" fontSize={18}>
            এখানে লিখব · write here
          </text>
        </g>
      )}
      {objectsInView(objects, view).map((obj) => {
        const { x, y, w, h, rotation, scale } = obj.geometry;
        const transform = `rotate(${rotation} ${x + w / 2} ${y + h / 2}) scale(${scale})`;
        const isSelected = interactive && selected.includes(obj.id);

        return (
          <g
            key={obj.id}
            data-object-id={obj.id}
            transform={rotation || scale !== 1 ? transform : undefined}
            onPointerDown={
              // Only the hand tool grabs an object. With chalk or the duster the press belongs to the
              // surface, so a teacher can write across a line or rub it out — swallowing it here was
              // why a finger could not write anywhere near existing writing.
              interactive && (tool === 'select' || tool === 'note')
                ? (e) => {
                    e.stopPropagation();
                    // dragging a member of a multi-selection must keep the block together
                    if (!placing) {
                      if (e.shiftKey) onSelect?.(obj.id, true);
                      else if (!selected.includes(obj.id)) onSelect?.(obj.id, false);
                    }
                    startDrag(e, obj, 'move');
                  }
                : undefined
            }
            style={interactive && (tool === 'select' || tool === 'note') ? { cursor: 'grab' } : undefined}
            className="board-object"
          >
            {/* A press anywhere inside the object's box grabs it. A freehand line is a thin path, so
                without this a teacher had to hit the line itself to move their own writing. */}
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              fill="none"
              pointerEvents={interactive && (tool === 'select' || tool === 'note') ? 'all' : 'none'}
              aria-hidden
            />
            {obj.type === 'image' && obj.image && (
              <g>
                <title>{obj.image.alt}</title>
                <rect x={x} y={y} width={w} height={h} fill="#ffffff" stroke="rgba(18,38,58,0.18)" strokeWidth={1} rx={6} />
                <image
                  href={obj.image.src}
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  preserveAspectRatio="xMidYMid meet"
                  style={{ pointerEvents: 'none' }}
                />
              </g>
            )}

            {obj.type === 'stroke' && obj.stroke && (
              <polyline
                points={obj.stroke.points.map((p) => `${p.x + x},${p.y + y}`).join(' ')}
                fill="none"
                stroke={inkFor(obj.style.ink)}
                strokeWidth={obj.stroke.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ pointerEvents: 'none' }}
              />
            )}

            {obj.type === 'shape' && obj.fill && (
              <g style={{ pointerEvents: 'none' }}>
                <title>{obj.fill.alt}</title>
                <clipPath id={`clip-${obj.id}`}>
                  {obj.shape === 'circle' ? (
                    <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />
                  ) : obj.shape === 'triangle' ? (
                    <polygon points={`${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}`} />
                  ) : (
                    <rect x={x} y={y} width={w} height={h} rx={4} />
                  )}
                </clipPath>
                <image
                  href={obj.fill.src}
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#clip-${obj.id})`}
                />
              </g>
            )}

            {obj.type === 'figure' && obj.figure && (
              <FigureBody figure={obj.figure} x={x} y={y} ink={inkFor(obj.style.ink)} />
            )}

            {obj.type === 'table' && obj.table && (
              <TableBody table={obj.table} x={x} y={y} w={w} h={h} ink={inkFor(obj.style.ink)} />
            )}

            {obj.type === 'book' && obj.book && (
              <BookBody book={obj.book} bookId={obj.id} x={x} y={y} w={w} h={h} />
            )}

            {obj.type === 'shape' && obj.shape && (
              <ShapeBody
                shape={obj.shape}
                x={x}
                y={y}
                w={w}
                h={h}
                ink={inkFor(obj.style.ink)}
                width={obj.style.width}
                lang={lang}
                connector={obj.connector}
              />
            )}

            {obj.type === 'plot' && obj.plot && (
              <PlotBody plot={obj.plot} id={obj.id} x={x} y={y} w={w} h={h} ink={inkFor(obj.style.ink)} lang={lang} />
            )}

            {obj.type === 'text' && (
              <g>
                {obj.style.note && (
                  <g style={{ pointerEvents: 'none' }}>
                    <rect x={x - 12} y={y - 14} width={Math.max(w, 140) + 24} height={h + 28} rx={8} fill="#fdf3b8" stroke="#d9c96a" strokeWidth={1.5} />
                    <circle cx={x + Math.max(w, 140) / 2} cy={y - 14} r={5} fill="#e05a4f" stroke="#a83a31" strokeWidth={1} />
                  </g>
                )}
                {obj.style.highlight && <rect x={x - 6} y={y - 4} width={w} height={h} fill={obj.style.highlight} opacity={0.35} rx={4} />}
                {/* chalk on a board: dust halo, rough edges, and a hand that is not a typewriter */}
                {!obj.style.note && (
                  <text
                    x={x}
                    y={y + obj.style.fontSize}
                    fill={inkFor(obj.style.ink)}
                    fontSize={obj.style.fontSize}
                    fontFamily={CHALK_FONT}
                    opacity={0.28}
                    filter="url(#board-chalk-dust)"
                    aria-hidden
                  >
                    {obj.text.split('\n').map((line, i) => (
                      <tspan key={i} x={x} dy={i === 0 ? 0 : lineStep(i, obj.style.fontSize)}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                )}
                <text
                  x={x}
                  y={y + obj.style.fontSize}
                  fill={obj.style.note ? '#23231a' : inkFor(obj.style.ink)}
                  fontSize={obj.style.fontSize}
                  fontFamily={CHALK_FONT}
                  textDecoration={obj.style.underline ? 'underline' : undefined}
                  filter={obj.style.note ? undefined : 'url(#board-chalk)'}
                  className="board-text"
                >
                  {obj.text.split('\n').map((line, i) => (
                    <tspan
                      key={i}
                      x={x}
                      dy={i === 0 ? 0 : lineStep(i, obj.style.fontSize)}
                      /* every line sits a hair differently, the way a hand writes it */
                      transform={i === 0 ? undefined : `rotate(${((i % 3) - 1) * 0.18} ${x} ${y + lineOffset(i, obj.style.fontSize)})`}
                    >
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            )}

            {obj.type === 'equation' && obj.latex && (
              <foreignObject
                x={x}
                y={y}
                width={Math.max(w, 240)}
                height={Math.max(h, 96)}
                style={{ overflow: 'visible' }}
                data-latex={obj.latex}
                data-size={obj.style.fontSize}
                data-ink={inkFor(obj.style.ink)}
              >
                <div
                  // KaTeX output for engine-produced LaTeX; trust:false keeps it inert.
                  dangerouslySetInnerHTML={{ __html: renderLatex(obj.latex, obj.style.fontSize) }}
                  style={{ color: inkFor(obj.style.ink), width: 'max-content' }}
                />
              </foreignObject>
            )}

            {isSelected && (
              <g className="selection">
                <rect
                  x={x + Math.max(w, 60) + 2}
                  y={y + Math.max(h, 40) + 2}
                  width={14}
                  height={14}
                  rx={3}
                  fill="#1d7dfa"
                  style={{ cursor: 'nwse-resize' }}
                  onPointerDown={(e) => startDrag(e, obj, 'resize')}
                />
                <rect
                  x={x - 8}
                  y={y - 8}
                  width={Math.max(w, 60) + 16}
                  height={Math.max(h, 40) + 16}
                  fill="none"
                  stroke="#1d7dfa"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  rx={6}
                />
                {[
                  [x - 8, y - 8],
                  [x + Math.max(w, 60) + 8, y - 8],
                  [x - 8, y + Math.max(h, 40) + 8],
                  [x + Math.max(w, 60) + 8, y + Math.max(h, 40) + 8],
                ].map(([hx, hy], i) => (
                  <rect key={i} x={hx - 5} y={hy - 5} width={10} height={10} fill="#fff" stroke="#1d7dfa" strokeWidth={2} />
                ))}
              </g>
            )}
          </g>
        );
      })}
      </g>
    </svg>
  );
}

type ConnectorShape = NonNullable<BoardObject['connector']>;

/**
 * An elbow connector is painted from the polyline the engine stored in the object (0..1 inside its box), with the
 * head turned along the last segment, and a caption under the middle of the line. A straight connector is the
 * arrow below it, unchanged.
 */
function ConnectorBody({ connector, x, y, w, h, ink }: { connector: ConnectorShape; x: number; y: number; w: number; h: number; ink: string }) {
  const points = connector.points ?? [];
  if (points.length < 2) return null;
  const absolute = points.map((point) => ({ x: x + point.x * w, y: y + point.y * h }));
  const curved = connector.route === 'curve' && absolute.length >= 3;
  const path = absolute.map((point) => `${point.x},${point.y}`).join(' ');
  const last = absolute[absolute.length - 1];
  const before = absolute[absolute.length - 2];
  // a curve leaves its control point on the tangent, so the head follows the bow instead of the elbow's last segment
  const angle = curved
    ? Math.atan2(last.y - absolute[1].y, last.x - absolute[1].x)
    : Math.atan2(last.y - before.y, last.x - before.x);
  const head = (turn: number, length = 14) => ({
    x: last.x - Math.cos(angle + turn) * length,
    y: last.y - Math.sin(angle + turn) * length,
  });
  const left = head(0.42);
  const right = head(-0.42);
  const middle = curved
    ? { x: (absolute[0].x + 2 * absolute[1].x + last.x) / 4, y: (absolute[0].y + 2 * absolute[1].y + last.y) / 4 }
    : (absolute[Math.floor(absolute.length / 2) - 1] ?? absolute[0]);
  const caption = (connector.caption ?? '').trim();
  return (
    <g>
      {curved ? (
        <path
          className="connector-curve"
          d={`M ${absolute[0].x} ${absolute[0].y} Q ${absolute[1].x} ${absolute[1].y} ${last.x} ${last.y}`}
          fill="none"
          stroke={ink}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      ) : (
        <polyline points={path} fill="none" stroke={ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      )}
      <polyline points={`${left.x},${left.y} ${last.x},${last.y} ${right.x},${right.y}`} fill="none" stroke={ink} strokeWidth={2.5} strokeLinecap="round" />
      {caption && (
        <text x={middle.x} y={middle.y - 10} fill={ink} fontSize={18} textAnchor="middle" className="connector-caption">
          {caption}
        </text>
      )}
    </g>
  );
}

function ShapeBody({
  shape,
  x,
  y,
  w,
  h,
  ink,
  width,
  lang,
  connector,
}: {
  shape: string;
  x: number;
  y: number;
  w: number;
  h: number;
  ink: string;
  width: number;
  lang?: Lang;
  connector?: ConnectorShape | null;
}) {
  if (connector?.points && connector.points.length >= 2) {
    return <ConnectorBody connector={connector} x={x} y={y} w={w} h={h} ink={ink} />;
  }
  const stroke = { stroke: ink, strokeWidth: width, fill: 'none', strokeLinecap: 'round' as const };
  switch (shape) {
    case 'line':
      return <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} {...stroke} />;
    case 'arrow':
      return (
        <g {...stroke}>
          <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} />
          <polyline points={`${x + w - 14},${y + h / 2 - 8} ${x + w},${y + h / 2} ${x + w - 14},${y + h / 2 + 8}`} />
        </g>
      );
    case 'rect':
      return <rect x={x} y={y} width={w} height={h} rx={4} {...stroke} />;
    case 'square': {
      const side = Math.min(w, h);
      return <rect x={x + (w - side) / 2} y={y + (h - side) / 2} width={side} height={side} rx={4} {...stroke} />;
    }
    case 'circle':
      return <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...stroke} />;
    case 'triangle':
      return <polygon points={`${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}`} {...stroke} />;
    case 'ruler': {
      const ticks: JSX.Element[] = [];
      const steps = 20;
      for (let i = 0; i <= steps; i += 1) {
        const tx = x + (i / steps) * w;
        const major = i % 5 === 0;
        const tall = major ? 20 : 11;
        ticks.push(<line key={`rt${i}`} x1={tx} y1={y + h} x2={tx} y2={y + h - tall} stroke={ink} strokeWidth={major ? width : Math.max(1, width - 2)} />);
        if (major) {
          ticks.push(
            <text key={`rl${i}`} x={tx} y={y + h - 26} textAnchor="middle" fontSize={13} fill={ink} stroke="none">
              {i / 2}
            </text>,
          );
        }
      }
      return (
        <g>
          <rect x={x} y={y + h - 46} width={w} height={46} rx={4} {...stroke} />
          {ticks}
          <text x={x + 6} y={y + h - 52} fontSize={12} fill={ink} stroke="none">cm</text>
        </g>
      );
    }
    case 'protractor': {
      const cx = x + w / 2;
      const cy = y + h - 8;
      const r = Math.min(w / 2, h * 0.9);
      const ticks: JSX.Element[] = [];
      for (let deg = 0; deg <= 180; deg += 10) {
        const angle = Math.PI - (deg * Math.PI) / 180;
        const major = deg % 30 === 0;
        const inner = major ? 18 : 10;
        const x1 = cx + r * Math.cos(angle);
        const y1 = cy - r * Math.sin(angle);
        const x2 = cx + (r - inner) * Math.cos(angle);
        const y2 = cy - (r - inner) * Math.sin(angle);
        ticks.push(<line key={`pt${deg}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={major ? width : Math.max(1, width - 2)} />);
        if (major) {
          const lx = cx + (r - 34) * Math.cos(angle);
          const ly = cy - (r - 34) * Math.sin(angle) - 5;
          ticks.push(
            <text key={`pl${deg}`} x={lx} y={ly + 5} textAnchor="middle" fontSize={14} fill={ink} stroke="none">
              {deg}
            </text>,
          );
        }
      }
      return (
        <g>
          <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`} {...stroke} />
          <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} {...stroke} />
          <path d={`M ${cx - r * 0.55} ${cy} A ${r * 0.55} ${r * 0.55} 0 0 1 ${cx + r * 0.55} ${cy}`} fill="none" stroke={ink} strokeWidth={Math.max(1, width - 2)} />
          <circle cx={cx} cy={cy} r={3} fill={ink} />
          {ticks}
        </g>
      );
    }
    case 'numberline': {
      const mid = y + h / 2;
      const ticks: JSX.Element[] = [];
      for (let n = -5; n <= 5; n++) {
        const tx = x + ((n + 5) / 10) * w;
        const tall = n === 0 ? 13 : 7;
        ticks.push(<line key={`t${n}`} x1={tx} y1={mid - tall} x2={tx} y2={mid + tall} stroke={ink} strokeWidth={width} />);
        ticks.push(
          <text key={`n${n}`} x={tx} y={mid + 29} textAnchor="middle" fontSize={16} fill={ink} stroke="none">
            {formatTick(n, lang ?? 'en')}
          </text>,
        );
      }
      return (
        <g>
          <line x1={x} y1={mid} x2={x + w} y2={mid} {...stroke} />
          <polyline points={`${x + w - 12},${mid - 7} ${x + w},${mid} ${x + w - 12},${mid + 7}`} {...stroke} strokeLinejoin="round" />
          {ticks}
        </g>
      );
    }
    default:
      return null;
  }
}

/**
 * Line boxes are read once per book from the local index. They are not board state: a student's page is a
 * picture, and only the teacher's device holds the words (ADR-100).
 */
const boxCache = new Map<string, (PageBoxes | null)[] | null>();

function bookBoxes(bookId: string): (PageBoxes | null)[] | null {
  if (boxCache.has(bookId)) return boxCache.get(bookId) ?? null;
  const boxes = loadBookBoxes(bookId);
  boxCache.set(bookId, boxes);
  return boxes;
}

/**
 * A PDF page. The frame and page turn are here; the document was rendered before it arrived. When the
 * import kept the page's line boxes, the words are painted over the picture as transparent text: a teacher
 * can then select and copy a line of the book, and the selection follows the page at any zoom because the
 * boxes are in page units.
 */
function BookBody({
  book,
  bookId,
  x,
  y,
  w,
  h,
}: {
  book: { kind: 'pdf' | 'pptx' | 'docx'; title: string; pages: string[]; page: number };
  bookId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  const total = Math.max(1, book.pages.length);
  const page = Math.max(0, Math.min(total - 1, Math.round(book.page)));
  const header = 34;
  const footer = 24;
  const boxes = book.kind === 'pdf' ? bookBoxes(bookId)?.[page] ?? null : null;
  const imageW = w - 16;
  const imageH = Math.max(20, h - header - footer - 4);
  // the picture is fitted with `xMidYMid meet`, so the text layer must use the same scale and offsets
  const scale = boxes ? Math.min(imageW / boxes.w, imageH / boxes.h) : 1;
  const originX = x + 8 + (imageW - (boxes?.w ?? 0) * scale) / 2;
  const originY = y + header + 4 + (imageH - (boxes?.h ?? 0) * scale) / 2;
  return (
    <g data-book={`${book.kind}-${page + 1}`} style={{ pointerEvents: 'none' }}>
      <rect x={x} y={y} width={w} height={h} fill="#ffffff" stroke="rgba(18,38,58,0.35)" strokeWidth={2} rx={8} />
      <rect x={x} y={y} width={w} height={header} fill="#12263a" rx={8} />
      <rect x={x} y={y + header - 8} width={w} height={8} fill="#12263a" />
      <text x={x + 14} y={y + 23} fill="#f8fafc" fontSize={16} fontWeight={700} fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'>
        {book.kind.toUpperCase()} · {book.title.slice(0, 48)}
      </text>
      <g key={`${book.kind}-${page}`} className="book-page-turn">
        <image
          href={book.pages[page]}
          x={x + 8}
          y={y + header + 4}
          width={w - 16}
          height={Math.max(20, h - header - footer - 4)}
          preserveAspectRatio="xMidYMid meet"
          style={{ pointerEvents: 'none' }}
        />
      </g>
      {boxes && (
        <g className="book-text-layer" data-book-text={page + 1}>
          {boxes.lines.map((line, index) => (
            <text
              key={index}
              x={originX + line.x * scale}
              y={originY + (line.y + line.h * 0.8) * scale}
              fontSize={Math.max(1, line.h * scale)}
              fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'
              fill="transparent"
              xmlSpace="preserve"
              style={{ userSelect: 'text', WebkitUserSelect: 'text', cursor: 'text' }}
            >
              {line.t}
            </text>
          ))}
        </g>
      )}
      <text x={x + w - 14} y={y + h - 8} textAnchor="end" fill="#5b6b7d" fontSize={13} fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'>
        {page + 1} / {total}
      </text>
    </g>
  );
}

/** A table is one block: the grid and every cell move together, and one undo takes it back. */
function TableBody({
  table,
  x,
  y,
  w,
  h,
  ink,
}: {
  table: { rows: number; cols: number; cells: string[]; header: boolean };
  x: number;
  y: number;
  w: number;
  h: number;
  ink: string;
}) {
  const rows = Math.max(1, table.rows);
  const cols = Math.max(1, table.cols);
  const cw = w / cols;
  const rh = h / rows;
  const fontSize = Math.max(12, Math.min(22, rh * 0.38, cw * 0.18));
  return (
    <g data-table={`${rows}x${cols}`} style={{ pointerEvents: 'none' }}>
      <rect x={x} y={y} width={w} height={h} fill={ink} fillOpacity={0.06} stroke={ink} strokeWidth={2} rx={4} />
      {table.header && <rect x={x} y={y} width={w} height={rh} fill={ink} fillOpacity={0.1} />}
      {Array.from({ length: rows - 1 }, (_, i) => (
        <line key={`r${i}`} x1={x} y1={y + rh * (i + 1)} x2={x + w} y2={y + rh * (i + 1)} stroke={ink} strokeWidth={1.2} opacity={0.55} />
      ))}
      {Array.from({ length: cols - 1 }, (_, i) => (
        <line key={`c${i}`} x1={x + cw * (i + 1)} y1={y} x2={x + cw * (i + 1)} y2={y + h} stroke={ink} strokeWidth={1.2} opacity={0.55} />
      ))}
      {Array.from({ length: rows * cols }, (_, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const text = table.cells[i] ?? '';
        return (
          <text
            key={`t${i}`}
            x={x + cw * c + cw / 2}
            y={y + rh * r + rh / 2}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={ink}
            fontSize={fontSize}
            fontWeight={table.header && r === 0 ? 700 : 400}
            fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'
          >
            {text}
          </text>
        );
      })}
    </g>
  );
}

/**
 * A graph drawn from the numbers the engine sampled. Nothing is evaluated here: the curve arrives as
 * points, so a restored lesson and a student window draw exactly what the teacher saw.
 */
function PlotBody({
  plot,
  id,
  x,
  y,
  w,
  h,
  ink,
  lang,
}: {
  plot: PlotSpec;
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  ink: string;
  lang: Lang;
}) {
  const { xMin, xMax, yMin, yMax, points, pretty } = plot;
  const sx = (mx: number) => x + ((mx - xMin) / (xMax - xMin)) * w;
  const sy = (my: number) => y + ((yMax - my) / (yMax - yMin)) * h;
  const clipId = `plot-clip-${id}`;
  const faint = 'rgba(18,38,58,0.16)';
  const fontSize = Math.max(11, Math.min(16, w / 34));

  const xTicks = ticks(xMin, xMax, 6);
  const yTicks = ticks(yMin, yMax, 5);
  const axisY = yMin <= 0 && yMax >= 0 ? sy(0) : yMax < 0 ? y : y + h;
  const axisX = xMin <= 0 && xMax >= 0 ? sx(0) : xMax < 0 ? x + w : x;

  const curve = points.map(([px, py], i) => `${i === 0 ? 'M' : 'L'} ${sx(px).toFixed(2)} ${sy(py).toFixed(2)}`).join(' ');
  const allFinite = points.every(([px, py]) => Number.isFinite(px) && Number.isFinite(py));

  // an inequality keeps a half-plane: the boundary is the same sampled curve, closed back to the window edge, and a
  // strict `<`/`>` boundary is dashed (ADR-144). The renderer still never evaluates mathematics — the points are stored.
  const keepsAbove = plot.inequality === '>' || plot.inequality === '>=';
  const shadePath =
    plot.inequality && allFinite
      ? `${curve} L ${sx(xMax).toFixed(2)} ${sy(keepsAbove ? yMax : yMin).toFixed(2)} L ${sx(xMin).toFixed(2)} ${sy(
          keepsAbove ? yMax : yMin,
        ).toFixed(2)} Z`
      : null;

  return (
    <g className="board-plot" data-plot={plot.expression}>
      <defs>
        <clipPath id={clipId}>
          <rect x={x} y={y} width={w} height={h} />
        </clipPath>
      </defs>
      <rect x={x} y={y} width={w} height={h} fill="#ffffff" fillOpacity={0.55} stroke={faint} strokeWidth={1} rx={4} />

      {xTicks.map((t) => (
        <line key={`gx${t}`} x1={sx(t)} y1={y} x2={sx(t)} y2={y + h} stroke={faint} strokeWidth={1} strokeDasharray="3 5" />
      ))}
      {yTicks.map((t) => (
        <line key={`gy${t}`} x1={x} y1={sy(t)} x2={x + w} y2={sy(t)} stroke={faint} strokeWidth={1} strokeDasharray="3 5" />
      ))}

      <line x1={x} y1={axisY} x2={x + w} y2={axisY} stroke={ink} strokeWidth={1.6} />
      <line x1={axisX} y1={y} x2={axisX} y2={y + h} stroke={ink} strokeWidth={1.6} />

      {xTicks
        .filter((t) => t !== 0)
        .map((t) => (
          <text key={`tx${t}`} x={sx(t)} y={axisY + fontSize + 3} fontSize={fontSize} fill={ink} textAnchor="middle" fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'>
            {formatTick(t, lang)}
          </text>
        ))}
      {yTicks
        .filter((t) => t !== 0)
        .map((t) => (
          <text key={`ty${t}`} x={axisX - 6} y={sy(t) + fontSize / 3} fontSize={fontSize} fill={ink} textAnchor="end" fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'>
            {formatTick(t, lang)}
          </text>
        ))}
      <text x={axisX - 6} y={axisY + fontSize + 3} fontSize={fontSize} fill={ink} textAnchor="end" fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'>
        {formatTick(0, lang)}
      </text>

      <g clipPath={`url(#${clipId})`}>
        {shadePath && (
          <path
            className="plot-region"
            d={shadePath}
            fill="#1d6fb8"
            fillOpacity={0.18}
            stroke="none"
            data-inequality={plot.inequality}
          />
        )}
        {allFinite && (
          <path
            d={curve}
            fill="none"
            stroke="#1d6fb8"
            strokeWidth={2.4}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={plot.inequality === '<' || plot.inequality === '>' ? '9 6' : undefined}
          />
        )}
      </g>

      <text x={x + 8} y={y + fontSize + 4} fontSize={fontSize} fill={ink} fontFamily='"VClass Bengali", "Noto Sans Bengali", Inter, system-ui, sans-serif'>
        {pretty}
      </text>
    </g>
  );
}
