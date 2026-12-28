import { describe, expect, it } from 'vitest';
import { timelineDuration, visemeAt, visemeTimeline } from '../src/engine/visemes';

describe('visemeTimeline', () => {
  it('opens the mouth on Bengali vowels and closes between words', () => {
    const timeline = visemeTimeline('আমি লিখছি', 'bn');
    expect(timeline.length).toBeGreaterThan(4);
    expect(timeline.some((item) => item.mouth === 'wide')).toBe(true);
    expect(timeline.some((item) => item.mouth === 'mid')).toBe(true);
    expect(timeline.some((item) => item.mouth === 'closed')).toBe(true);
    expect(timeline[0].at).toBe(0);
    for (let i = 1; i < timeline.length; i++) {
      expect(timeline[i].at).toBeGreaterThanOrEqual(timeline[i - 1].at);
      expect(timeline[i].duration).toBeGreaterThan(0);
    }
  });

  it('uses an English vowel/consonant estimate and a closing tail', () => {
    const timeline = visemeTimeline('open the book', 'en');
    expect(timeline.length).toBeGreaterThan(3);
    expect(timeline.some((item) => item.mouth === 'wide')).toBe(true);
    expect(timeline.at(-1)).toMatchObject({ mouth: 'closed', openness: 0 });
    expect(timelineDuration(timeline)).toBeGreaterThan(0);
  });

  it('returns nothing for text with no mouth shapes', () => {
    expect(visemeTimeline('   ', 'bn')).toEqual([]);
    expect(visemeTimeline('', 'bn')).toEqual([]);
  });

  it('honours the unit cap and never reports a mouth outside the timeline', () => {
    const timeline = visemeTimeline('ক'.repeat(200), 'bn', { maxUnits: 4 });
    expect(timeline.filter((item) => item.mouth !== 'closed')).toHaveLength(4);
    expect(visemeAt(timeline, -1)).toBe(0);
    expect(visemeAt(timeline, timelineDuration(timeline) + 1000)).toBe(0);
    expect(visemeAt(timeline, 10)).toBeGreaterThan(0);
  });
});
