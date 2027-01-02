import { describe, expect, it } from 'vitest';
import { ANSWER_INK, PALETTES, resolveInk } from '../src/engine/board-palette';
import { CONTRAST_AA, CONTRAST_AAA, contrastRatio, relativeLuminance } from '../src/engine/contrast';
import type { BoardTheme } from '../src/engine/types';

const THEMES: BoardTheme[] = ['white', 'black', 'green', 'navy'];

describe('WCAG contrast maths', () => {
  it('measures the two extremes and the identity', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
  });

  it('follows the WCAG luminance curve, not a naive average', () => {
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#000000')).toBe(0);
    // pure green is far brighter than pure blue at the same channel value
    expect(relativeLuminance('#00ff00')).toBeGreaterThan(relativeLuminance('#0000ff'));
  });

  it('treats a value it cannot read as black instead of crashing on a class file', () => {
    expect(relativeLuminance('not a colour')).toBe(0);
    expect(relativeLuminance('')).toBe(0);
  });
});

describe('every board theme is legible', () => {
  it.each(THEMES)('%s: the chalk reads on the surface at AA or better', (theme) => {
    const { ink, surface } = PALETTES[theme];
    expect(contrastRatio(ink, surface)).toBeGreaterThanOrEqual(CONTRAST_AA);
  });

  it.each(THEMES)('%s: an answer in green reads on the surface at AA or better', (theme) => {
    const { surface } = PALETTES[theme];
    expect(contrastRatio(resolveInk(theme, ANSWER_INK.paper), surface)).toBeGreaterThanOrEqual(CONTRAST_AA);
  });

  it('reaches AAA on the dark boards, where a lesson is read from the back of a room', () => {
    for (const theme of ['black', 'green', 'navy'] as BoardTheme[]) {
      expect(contrastRatio(PALETTES[theme].ink, PALETTES[theme].surface)).toBeGreaterThanOrEqual(CONTRAST_AAA);
    }
  });

  it('keeps two surfaces from being the same picture', () => {
    const surfaces = THEMES.map((theme) => PALETTES[theme].surface);
    expect(new Set(surfaces).size).toBe(THEMES.length);
    for (const theme of THEMES) expect(PALETTES[theme].label.length).toBeGreaterThan(3);
  });
});

describe('the answer green is a role, not a colour', () => {
  it('turns the paper green into chalk on a dark board, and keeps it on the whiteboard', () => {
    expect(resolveInk('white', ANSWER_INK.paper)).toBe(ANSWER_INK.paper);
    expect(resolveInk('black', ANSWER_INK.paper)).toBe(ANSWER_INK.board);
    // a class saved on a dark board and opened on a white one comes back legible too
    expect(resolveInk('white', ANSWER_INK.board)).toBe(ANSWER_INK.paper);
    expect(resolveInk('navy', ANSWER_INK.board)).toBe(ANSWER_INK.board);
  });

  it('passes any other colour through and falls back to the theme ink', () => {
    expect(resolveInk('black', '#ff0000')).toBe('#ff0000');
    expect(resolveInk('black')).toBe(PALETTES.black.ink);
    expect(resolveInk('white', '')).toBe(PALETTES.white.ink);
  });
});
