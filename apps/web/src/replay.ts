import type { ClassroomSnapshot } from './engine/types';

/**
 * Lesson replay: a tape of board frames taken as the class runs, so a teacher can walk the class back
 * ("how did we get here?") and a saved lesson can be shown again without rewriting anything.
 *
 * A frame is a full snapshot. Boards are small and a class is a few hundred actions, so the tape is
 * pruned by dropping every other frame rather than trying to store inverse operations.
 */
export interface ReplayFrame {
  at: number;
  reflection: string;
  snapshot: ClassroomSnapshot;
}

export interface Tape {
  record(snapshot: ClassroomSnapshot, reflection?: string): void;
  frames(): ReplayFrame[];
  reset(frames: ReplayFrame[]): void;
  size(): number;
}

/** True when two frames show the same board and the same teacher pose. */
function sameView(a: ClassroomSnapshot, b: ClassroomSnapshot): boolean {
  if (a.objects.length !== b.objects.length) return false;
  if (a.zCounter !== b.zCounter) return false;
  if (a.writing.state !== b.writing.state) return false;
  if (a.lang !== b.lang) return false;
  for (let i = 0; i < a.objects.length; i += 1) {
    const x = a.objects[i];
    const y = b.objects[i];
    if (x.id !== y.id || x.deleted !== y.deleted || x.text !== y.text || x.latex !== y.latex) return false;
  }
  return a.avatar.x === b.avatar.x && a.avatar.y === b.avatar.y && a.avatar.rotation === b.avatar.rotation;
}

export function createTape(max = 300): Tape {
  let frames: ReplayFrame[] = [];

  const prune = () => {
    if (frames.length <= max) return;
    // keep the first frame (the empty board) and the newest; thin the middle evenly
    const first = frames[0];
    const rest = frames.slice(1);
    const kept = rest.filter((_, index) => index % 2 === 0);
    frames = [first, ...kept];
    if (frames.length > max) frames = [first, ...frames.slice(frames.length - (max - 1))];
  };

  return {
    record(snapshot, reflection = '') {
      const previous = frames[frames.length - 1];
      if (previous && sameView(previous.snapshot, snapshot)) return;
      frames.push({ at: Date.now(), reflection, snapshot });
      prune();
    },
    frames: () => frames,
    reset(next) {
      frames = next.slice(-max);
    },
    size: () => frames.length,
  };
}

/**
 * Replay driver: remembers the live board, walks the tape, and puts the live board back on exit.
 * Replay never edits the tape and never leaves the class in a replay frame.
 */
export interface Replayer {
  enter(): void;
  show(index: number): ClassroomSnapshot | null;
  exit(): ClassroomSnapshot | null;
  index(): number;
  active(): boolean;
}

export function createReplayer(
  tape: Tape,
  load: (snapshot: ClassroomSnapshot) => void,
  current: () => ClassroomSnapshot,
): Replayer {
  let live: ClassroomSnapshot | null = null;
  let cursor = -1;

  return {
    enter() {
      if (cursor >= 0) return;
      const frames = tape.frames();
      if (frames.length === 0) return;
      live = current();
      cursor = 0;
      load(frames[0].snapshot);
    },
    show(index) {
      const frames = tape.frames();
      if (cursor < 0 || frames.length === 0) return null;
      const clamped = Math.max(0, Math.min(frames.length - 1, Math.round(index)));
      cursor = clamped;
      load(frames[clamped].snapshot);
      return frames[clamped].snapshot;
    },
    exit() {
      const restore = live;
      cursor = -1;
      live = null;
      if (restore) load(restore);
      return restore;
    },
    index: () => cursor,
    active: () => cursor >= 0,
  };
}
