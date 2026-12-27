import { describe, expect, it } from 'vitest';
import { createTape, createReplayer } from '../src/replay';
import { Classroom } from '../src/engine/classroom';

const tapeOf = () => {
  const classroom = new Classroom();
  const tape = createTape(300);
  return { classroom, tape };
};

describe('the lesson tape', () => {
  it('records a frame per change and skips identical views', () => {
    const { classroom, tape } = tapeOf();
    tape.record(classroom.snapshot());
    tape.record(classroom.snapshot());
    expect(tape.size()).toBe(1);

    classroom.say('লিখছি।');
    tape.record(classroom.snapshot());
    expect(tape.size()).toBe(2);
  });

  it('keeps the first frame and the newest when it has to prune', () => {
    const { classroom } = tapeOf();
    const small = createTape(6);
    classroom.say('লিখছি।');
    small.record(classroom.snapshot(), 'start');
    for (let i = 0; i < 20; i += 1) {
      classroom.say(`লাইন ${i}`);
      small.record(classroom.snapshot());
    }
    const frames = small.frames();
    expect(frames.length).toBeLessThanOrEqual(6);
    expect(frames[0].reflection).toBe('start');
    expect(frames[frames.length - 1].snapshot.objects.length).toBeGreaterThan(frames[0].snapshot.objects.length);
  });

  it('restores a saved tape, as a reopened lesson would', () => {
    const { classroom, tape } = tapeOf();
    classroom.say('লিখছি।');
    classroom.say('x = 4');
    tape.record(classroom.snapshot());
    const saved = JSON.parse(JSON.stringify(tape.frames()));

    const fresh = createTape();
    fresh.reset(saved);
    expect(fresh.size()).toBe(1);
    expect(fresh.frames()[0].snapshot.objects[0].text).toBe('x = 4');
  });
});

describe('replaying a lesson', () => {
  it('walks the board back and puts the live board back on exit', () => {
    const { classroom, tape } = tapeOf();
    classroom.say('লিখছি।');
    classroom.say('x = 1');
    tape.record(classroom.snapshot());
    classroom.say('y = 2');
    tape.record(classroom.snapshot());

    const replayer = createReplayer(tape, (s) => classroom.load(s), () => classroom.snapshot());
    const liveText = classroom.board.live().map((o) => o.text).join(',');

    replayer.enter();
    expect(replayer.active()).toBe(true);
    expect(classroom.board.live().map((o) => o.text).join(',')).toBe('x = 1');

    replayer.show(1);
    expect(classroom.board.live().map((o) => o.text).join(',')).toBe('x = 1,y = 2');

    replayer.show(0);
    expect(classroom.board.live().map((o) => o.text).join(',')).toBe('x = 1');

    replayer.exit();
    expect(replayer.active()).toBe(false);
    expect(classroom.board.live().map((o) => o.text).join(',')).toBe(liveText);
  });

  it('does nothing when the tape is empty', () => {
    const { classroom, tape } = tapeOf();
    const replayer = createReplayer(tape, (s) => classroom.load(s), () => classroom.snapshot());
    replayer.enter();
    expect(replayer.active()).toBe(false);
    expect(replayer.show(3)).toBeNull();
  });
});
