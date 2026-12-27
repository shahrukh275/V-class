import { describe, expect, it } from 'vitest';
import { WritingMachine } from '../src/engine/writing';

describe('writing state machine', () => {
  it('starts from IDLE and keeps the same task on a repeated start', () => {
    const m = new WritingMachine();
    expect(m.start()).toMatchObject({ from: 'IDLE', to: 'WRITING', effect: 'begin' });
    expect(m.start()).toMatchObject({ effect: 'continue', to: 'WRITING' });
  });

  it('pauses and keeps the cursor', () => {
    const m = new WritingMachine();
    m.start();
    m.setCursor('WB-000001', 2);
    expect(m.pause()).toMatchObject({ to: 'PAUSED', effect: 'pause' });
    expect(m.cursorObjectId).toBe('WB-000001');
    expect(m.lineIndex).toBe(2);
  });

  it('cannot pause when idle', () => {
    const m = new WritingMachine();
    expect(m.pause()).toMatchObject({ effect: 'noop', to: 'IDLE' });
  });

  it('resumes through an explicit RESUMING phase', () => {
    const m = new WritingMachine();
    m.start();
    m.pause();
    expect(m.resume()).toMatchObject({ to: 'RESUMING', effect: 'resume' });
    expect(m.isActive()).toBe(true);
    expect(m.confirmResume()).toMatchObject({ to: 'WRITING', effect: 'continue' });
  });

  it('completes and preserves the cursor for the next task', () => {
    const m = new WritingMachine();
    m.start();
    m.setCursor('WB-000009');
    expect(m.stop()).toMatchObject({ to: 'COMPLETED', effect: 'complete' });
    expect(m.cursorObjectId).toBe('WB-000009');
    expect(m.isActive()).toBe(false);
  });

  it('finishing when idle does nothing', () => {
    const m = new WritingMachine();
    expect(m.stop()).toMatchObject({ effect: 'noop' });
  });
});
