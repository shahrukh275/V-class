import { describe, expect, it } from 'vitest';
import { WritingMachine, type WritingEffect } from '../src/engine/writing';
import type { WritingState } from '../src/engine/types';

type Op = 'start' | 'continue' | 'pause' | 'resume' | 'confirmResume' | 'stop';

const run = (m: WritingMachine, op: Op) => {
  switch (op) {
    case 'start':
      return m.start();
    case 'continue':
      return m.continueWriting();
    case 'pause':
      return m.pause();
    case 'resume':
      return m.resume();
    case 'confirmResume':
      return m.confirmResume();
    case 'stop':
      return m.stop();
  }
};

const to = (state: WritingState): WritingMachine => {
  const m = new WritingMachine();
  switch (state) {
    case 'IDLE':
      break;
    case 'WRITING':
      m.start();
      break;
    case 'PAUSED':
      m.start();
      m.pause();
      break;
    case 'RESUMING':
      m.start();
      m.pause();
      m.resume();
      break;
    case 'COMPLETED':
      m.start();
      m.stop();
      break;
  }
  return m;
};

/** Full transition matrix: spec Part 9 requires every combination to be defined and tested. */
const matrix: Record<WritingState, Record<Op, [WritingState, WritingEffect]>> = {
  IDLE: {
    start: ['WRITING', 'begin'],
    continue: ['WRITING', 'begin'],
    pause: ['IDLE', 'noop'],
    resume: ['RESUMING', 'resume'],
    confirmResume: ['IDLE', 'noop'],
    stop: ['IDLE', 'noop'],
  },
  WRITING: {
    start: ['WRITING', 'continue'],
    continue: ['WRITING', 'continue'],
    pause: ['PAUSED', 'pause'],
    resume: ['WRITING', 'noop'],
    confirmResume: ['WRITING', 'noop'],
    stop: ['COMPLETED', 'complete'],
  },
  PAUSED: {
    start: ['WRITING', 'begin'],
    continue: ['PAUSED', 'noop'],
    pause: ['PAUSED', 'noop'],
    resume: ['RESUMING', 'resume'],
    confirmResume: ['PAUSED', 'noop'],
    stop: ['COMPLETED', 'complete'],
  },
  RESUMING: {
    start: ['RESUMING', 'continue'],
    continue: ['RESUMING', 'continue'],
    pause: ['PAUSED', 'pause'],
    resume: ['RESUMING', 'noop'],
    confirmResume: ['WRITING', 'continue'],
    stop: ['COMPLETED', 'complete'],
  },
  COMPLETED: {
    start: ['WRITING', 'begin'],
    continue: ['WRITING', 'begin'],
    pause: ['COMPLETED', 'noop'],
    resume: ['RESUMING', 'resume'],
    confirmResume: ['COMPLETED', 'noop'],
    stop: ['COMPLETED', 'complete'],
  },
};

describe('writing state machine (spec Part 9)', () => {
  for (const state of Object.keys(matrix) as WritingState[]) {
    for (const op of Object.keys(matrix[state]) as Op[]) {
      const [expectedState, expectedEffect] = matrix[state][op];
      it(`${state} --${op}--> ${expectedState} (${expectedEffect})`, () => {
        const m = to(state);
        const t = run(m, op);
        expect(t.from).toBe(state);
        expect(t.to).toBe(expectedState);
        expect(t.effect).toBe(expectedEffect);
        expect(m.state).toBe(expectedState);
      });
    }
  }

  it('records every transition, including no-ops, with a timestamp', () => {
    const m = to('WRITING');
    const before = m.history.length;
    run(m, 'pause');
    run(m, 'continue');
    run(m, 'resume');
    expect(m.history.length).toBe(before + 3);
    for (const t of m.history) expect(typeof t.at).toBe('number');
    expect(m.history[m.history.length - 1]).toMatchObject({ effect: 'resume', to: 'RESUMING' });
  });

  it('keeps the cursor across pause so a resume writes into the same place', () => {
    const m = to('WRITING');
    m.setCursor('OBJ-7', 3);
    run(m, 'pause');
    expect(m.snapshot()).toEqual({ state: 'PAUSED', cursorObjectId: 'OBJ-7', lineIndex: 3 });
    run(m, 'resume');
    run(m, 'confirmResume');
    expect(m.snapshot()).toEqual({ state: 'WRITING', cursorObjectId: 'OBJ-7', lineIndex: 3 });
  });

  it('treats RESUMING as active work', () => {
    const m = to('RESUMING');
    expect(m.isActive()).toBe(true);
    run(m, 'pause');
    expect(m.isActive()).toBe(false);
  });

  it('caps history so a long lesson cannot grow without bound', () => {
    const m = to('WRITING');
    for (let i = 0; i < 100; i += 1) {
      run(m, 'pause');
      run(m, 'resume');
      run(m, 'confirmResume');
    }
    expect(m.history.length).toBeLessThanOrEqual(60);
  });
});
