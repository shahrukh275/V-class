import type { WritingState } from './types';

export type WritingEffect = 'begin' | 'continue' | 'pause' | 'resume' | 'complete' | 'noop';

export interface WritingTransition {
  from: WritingState;
  to: WritingState;
  effect: WritingEffect;
  message: string;
  /** ms since epoch; set by the machine when the transition is recorded */
  at?: number;
}

/**
 * Writing task state machine: IDLE → WRITING ⇄ PAUSED → COMPLETED, with RESUMING as a real
 * two-phase state so "resume" is observable rather than a single flag flip.
 *
 * PAUSED keeps the cursor (object + line) so a resume never repeats or loses content.
 * Every transition, including no-ops, is recorded in `history` for auditing a lesson.
 */
export class WritingMachine {
  state: WritingState = 'IDLE';
  cursorObjectId: string | null = null;
  lineIndex = 0;
  history: WritingTransition[] = [];

  start(): WritingTransition {
    const from = this.state;
    if (from === 'WRITING' || from === 'RESUMING') {
      return this.record({ from, to: from, effect: 'continue', message: 'already writing; continuing the same task' });
    }
    this.state = 'WRITING';
    return this.record({ from, to: 'WRITING', effect: 'begin', message: 'writing started' });
  }

  continueWriting(): WritingTransition {
    const from = this.state;
    if (from === 'PAUSED') {
      return this.record({ from, to: from, effect: 'noop', message: 'writing is paused; say resume first' });
    }
    if (from === 'IDLE' || from === 'COMPLETED') {
      this.state = 'WRITING';
      return this.record({ from, to: 'WRITING', effect: 'begin', message: 'writing started' });
    }
    return this.record({ from, to: from, effect: 'continue', message: 'continuing the current task' });
  }

  pause(): WritingTransition {
    const from = this.state;
    if (from !== 'WRITING' && from !== 'RESUMING') {
      return this.record({ from, to: from, effect: 'noop', message: 'nothing is being written' });
    }
    this.state = 'PAUSED';
    return this.record({ from, to: 'PAUSED', effect: 'pause', message: 'writing paused; board content preserved' });
  }

  /** Two-phase: enter RESUMING, then `confirmResume()` settles into WRITING. */
  resume(): WritingTransition {
    const from = this.state;
    if (from === 'WRITING' || from === 'RESUMING') {
      return this.record({ from, to: from, effect: 'noop', message: 'already writing' });
    }
    this.state = 'RESUMING';
    return this.record({
      from,
      to: 'RESUMING',
      effect: 'resume',
      message: from === 'PAUSED' ? 'resuming from where writing stopped' : 'starting fresh from the last cursor',
    });
  }

  confirmResume(): WritingTransition {
    const from = this.state;
    if (from !== 'RESUMING') {
      return this.record({ from, to: from, effect: 'noop', message: 'not resuming' });
    }
    this.state = 'WRITING';
    return this.record({ from, to: 'WRITING', effect: 'continue', message: 'writing resumed' });
  }

  stop(): WritingTransition {
    const from = this.state;
    if (from === 'IDLE') {
      return this.record({ from, to: from, effect: 'noop', message: 'no writing task to finish' });
    }
    this.state = 'COMPLETED';
    return this.record({ from, to: 'COMPLETED', effect: 'complete', message: 'writing task completed; board saved' });
  }

  isActive(): boolean {
    return this.state === 'WRITING' || this.state === 'RESUMING';
  }

  setCursor(objectId: string | null, lineIndex = 0) {
    this.cursorObjectId = objectId;
    this.lineIndex = lineIndex;
  }

  snapshot() {
    return { state: this.state, cursorObjectId: this.cursorObjectId, lineIndex: this.lineIndex };
  }

  load(s: { state: WritingState; cursorObjectId: string | null; lineIndex: number }) {
    this.state = s.state;
    this.cursorObjectId = s.cursorObjectId;
    this.lineIndex = s.lineIndex;
  }

  private record(t: WritingTransition): WritingTransition {
    const entry: WritingTransition = { ...t, at: Date.now() };
    this.history.push(entry);
    if (this.history.length > 60) this.history.shift();
    return entry;
  }
}
