import type { WritingState } from './types';

export type WritingEffect = 'begin' | 'continue' | 'pause' | 'resume' | 'complete' | 'noop';

export interface WritingTransition {
  from: WritingState;
  to: WritingState;
  effect: WritingEffect;
  message: string;
}

/**
 * Writing task state machine: IDLE → WRITING ⇄ PAUSED → COMPLETED.
 * PAUSED keeps the cursor (object + line) so a resume never repeats or loses content.
 */
export class WritingMachine {
  state: WritingState = 'IDLE';
  cursorObjectId: string | null = null;
  lineIndex = 0;

  start(): WritingTransition {
    const from = this.state;
    if (from === 'WRITING' || from === 'RESUMING') {
      return { from, to: from, effect: 'continue', message: 'already writing; continuing the same task' };
    }
    this.state = 'WRITING';
    return { from, to: 'WRITING', effect: 'begin', message: 'writing started' };
  }

  continueWriting(): WritingTransition {
    const from = this.state;
    if (from === 'PAUSED') {
      return { from, to: from, effect: 'noop', message: 'writing is paused; say resume first' };
    }
    if (from === 'IDLE' || from === 'COMPLETED') {
      this.state = 'WRITING';
      return { from, to: 'WRITING', effect: 'begin', message: 'writing started' };
    }
    return { from, to: from, effect: 'continue', message: 'continuing the current task' };
  }

  pause(): WritingTransition {
    const from = this.state;
    if (from !== 'WRITING' && from !== 'RESUMING') {
      return { from, to: from, effect: 'noop', message: 'nothing is being written' };
    }
    this.state = 'PAUSED';
    return { from, to: 'PAUSED', effect: 'pause', message: 'writing paused; board content preserved' };
  }

  /** Two-phase so the RESUMING state is real and observable, not decorative. */
  resume(): WritingTransition {
    const from = this.state;
    if (from !== 'PAUSED') {
      if (from === 'IDLE' || from === 'COMPLETED') {
        this.state = 'RESUMING';
        return { from, to: 'RESUMING', effect: 'resume', message: 'starting fresh from the last cursor' };
      }
      return { from, to: from, effect: 'noop', message: 'already writing' };
    }
    this.state = 'RESUMING';
    return { from, to: 'RESUMING', effect: 'resume', message: 'resuming from where writing stopped' };
  }

  /** Completes the RESUMING phase. */
  confirmResume(): WritingTransition {
    const from = this.state;
    if (from !== 'RESUMING') {
      return { from, to: from, effect: 'noop', message: 'not resuming' };
    }
    this.state = 'WRITING';
    return { from, to: 'WRITING', effect: 'continue', message: 'writing resumed' };
  }

  stop(): WritingTransition {
    const from = this.state;
    if (from === 'IDLE') return { from, to: from, effect: 'noop', message: 'no writing task to finish' };
    this.state = 'COMPLETED';
    return { from, to: 'COMPLETED', effect: 'complete', message: 'writing task completed; board saved' };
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
}
