import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';

describe('a spoken equation writes itself', () => {
  it('writes without the teacher saying "লিখছি" first', () => {
    const c = new Classroom();
    const { results } = c.say('দুই এক্স যোগ পাঁচ সমান সাত');
    expect(results[0].ok).toBe(true);
    expect(c.board.live()).toHaveLength(1);
    expect(c.board.live()[0].text).toBe('2x+5=7');
  });

  it('accepts the transcript a Bengali recogniser actually produces', () => {
    const c = new Classroom();
    // measured from the local wav2vec2 model, after phonetic repair
    c.say('এক্স যোগ ৫ সমান ৭ জ');
    expect(c.board.live()[0]?.text).toBe('x+5=7');
  });

  it('does not start writing for ordinary class talk', () => {
    const c = new Classroom();
    const { results } = c.say('আজকের পাঠ শুরু করি');
    expect(c.board.live()).toHaveLength(0);
    expect(results[0].ok).toBe(false);
  });

  it('does not write a line that lost its left side', () => {
    const c = new Classroom();
    c.say('যোগ ৫ সমান ৭');
    expect(c.board.live()).toHaveLength(0);
  });

  it('reads the recogniser\'s "ইইকস" as x rather than dropping the variable', () => {
    const c = new Classroom();
    c.say('ইইকস যোগ ৫ সমান ৭ জ');
    expect(c.board.live()[0]?.text).toBe('x+5=7');
  });

  it('refuses a line with two operators in a row', () => {
    const c = new Classroom();
    c.say('এক্স যোগ ভাগ সমান ৭');
    expect(c.board.live()).toHaveLength(0);
  });

  it('still honours an explicit stop of dictation', () => {
    const c = new Classroom();
    c.say('শুধু বুঝিয়ে দাও');
    c.say('দুই এক্স যোগ পাঁচ সমান সাত');
    expect(c.board.live()).toHaveLength(0);
  });
});
