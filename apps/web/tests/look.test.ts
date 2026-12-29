import { describe, expect, it } from 'vitest';
import { LOOKS, lookById, nextLook } from '../src/engine/look';
import { Classroom } from '../src/engine/classroom';
import { parseUtterance } from '../src/engine/intent';

const ctx = { writingState: 'IDLE' as const, dictation: true, hasBoardContent: false, hasSelection: false, lang: 'bn' as const, lastEquation: null };

describe('the teacher look book', () => {
  it('every preset is complete: an id, two labels and a colour for each painted part', () => {
    expect(LOOKS.length).toBeGreaterThanOrEqual(4);
    for (const look of LOOKS) {
      expect(look.id).toMatch(/^[a-z]+$/);
      expect(look.bn.length).toBeGreaterThan(0);
      expect(look.en.length).toBeGreaterThan(0);
      for (const colour of [look.skin, look.skinShade, look.hair, look.coat, look.coatShade, look.shirt, look.tie, look.trousers, look.shoes]) {
        expect(colour).toMatch(/^#[0-9a-f]{6}$/i);
      }
      expect(['short', 'long', 'bun']).toContain(look.hairStyle);
    }
  });

  it('ids are unique, so a saved class cannot resolve to two looks', () => {
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
  });

  it('an unknown or missing id falls back to the first preset instead of throwing', () => {
    expect(lookById('nope').id).toBe(LOOKS[0].id);
    expect(lookById(undefined).id).toBe(LOOKS[0].id);
    expect(lookById(null).id).toBe(LOOKS[0].id);
  });

  it('nextLook walks the book and wraps at the end', () => {
    expect(nextLook(LOOKS[0].id).id).toBe(LOOKS[1].id);
    expect(nextLook(LOOKS[LOOKS.length - 1].id).id).toBe(LOOKS[0].id);
    // an id that is not in the book restarts at the first preset
    expect(nextLook('missing').id).toBe(LOOKS[0].id);
  });
});

describe('the classroom keeps the look', () => {
  it('starts on the first preset and cycles through the whole book back to the start', () => {
    const c = new Classroom();
    expect(c.teacherLook().id).toBe(LOOKS[0].id);
    const seen = [c.teacherLook().id];
    for (let i = 1; i < LOOKS.length; i += 1) seen.push(c.cycleLook().id);
    expect(new Set(seen).size).toBe(LOOKS.length);
    expect(c.cycleLook().id).toBe(LOOKS[0].id);
  });

  it('accepts a known id, ignores an unknown one, and survives a save/load round trip', () => {
    const c = new Classroom();
    c.setLook('navy');
    expect(c.teacherLook().id).toBe('navy');
    c.setLook('not-a-look');
    expect(c.teacherLook().id).toBe('navy');

    const snap = c.snapshot();
    expect(snap.look).toBe('navy');

    const other = new Classroom();
    other.load(snap);
    expect(other.teacherLook().id).toBe('navy');

    const stale = new Classroom();
    stale.load({ ...snap, look: 'deleted-preset' });
    expect(stale.teacherLook().id).toBe(LOOKS[0].id);
  });

  it('the CYCLE_LOOK action changes the look and reports the new one', () => {
    const c = new Classroom();
    const result = c.apply({ kind: 'CYCLE_LOOK' });
    expect(result.ok).toBe(true);
    expect(result.message).toContain(LOOKS[1].en);
    expect(c.teacherLook().id).toBe(LOOKS[1].id);
  });
});

describe('speaking a look change', () => {
  it('understands Bengali and English phrasing', () => {
    for (const text of ['শিক্ষকের রূপ বদলাও', 'শিক্ষকের পোশাক পরিবর্তন করো', 'teacher look change', 'change the teacher outfit']) {
      const action = parseUtterance(text, ctx).actions[0];
      expect(action?.kind).toBe('CYCLE_LOOK');
    }
  });

  it('does not steal an ordinary sentence about the teacher', () => {
    const result = parseUtterance('শিক্ষক আজ ক্লাসে আসেননি', ctx);
    expect(result.actions.every((a) => a.kind !== 'CYCLE_LOOK')).toBe(true);
  });
});

describe('ink reads on the surface it is written on', () => {
  it('maths written on the blackboard is chalk, not navy', () => {
    const c = new Classroom();
    c.say('2x + 3 = 11 সমাধান করো');
    const written = c.board.live().filter((o) => o.type === 'equation' || o.type === 'text');
    expect(written.length).toBeGreaterThan(0);
    for (const obj of written) {
      expect(obj.style.ink?.toLowerCase()).not.toBe('#12263a');
    }
  });

  it('maths written on the whiteboard stays navy', () => {
    const c = new Classroom();
    c.setBoardTheme('white');
    c.say('2x + 3 = 11 সমাধান করো');
    const first = c.board.live().find((o) => o.type === 'text' || o.type === 'equation');
    expect(first?.style.ink?.toLowerCase()).toBe('#12263a');
  });
});
