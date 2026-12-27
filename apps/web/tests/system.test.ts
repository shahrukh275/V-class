import { readFileSync } from 'node:fs';
import { describe, expect, it, test } from 'vitest';
import { applyProfile, type SystemReport } from '../src/system';
import { parseTwoVar, solvePair } from '../src/engine/math/system';
import { Frac } from '../src/engine/math/fraction';

const plain = (f: Frac) => (f.d === 1n ? `${f.n}` : `${f.n}/${f.d}`);

describe('two-variable equations', () => {
  it('reads coefficients, signs and missing terms', () => {
    const one = parseTwoVar('x + y = 5');
    expect([plain(one.a), plain(one.b), plain(one.c)]).toEqual(['1', '1', '5']);

    const two = parseTwoVar('2x - 3y = -6');
    expect([plain(two.a), plain(two.b), plain(two.c)]).toEqual(['2', '-3', '-6']);

    const three = parseTwoVar('y = 4');
    expect([plain(three.a), plain(three.b), plain(three.c)]).toEqual(['0', '1', '4']);
  });

  it('refuses a non-linear or single-unknown line', () => {
    expect(() => parseTwoVar('xy = 6')).toThrow();
    expect(() => parseTwoVar('x^2 + y = 6')).toThrow();
    expect(() => parseTwoVar('5 = 5')).toThrow();
  });
});

describe('solving a pair', () => {
  it('solves x + y = 5 and x - y = 1 to x = 3, y = 2', () => {
    const out = solvePair('x + y = 5', 'x - y = 1');
    expect(out.resultLatex).toContain('x = 3');
    expect(out.resultLatex).toContain('y = 2');
    expect(out.steps.length).toBeGreaterThan(3);
    expect(out.steps.some((s) => s.note.includes('substituted back'))).toBe(true);
  });

  it('keeps fractions exact instead of rounding', () => {
    const out = solvePair('2x + 3y = 7', '4x - y = 1');
    expect(out.resultLatex).toContain('\\frac{5}{7}');
    expect(out.resultLatex).toContain('\\frac{13}{7}');
  });

  it('says so when the lines are parallel and when they are the same line', () => {
    expect(solvePair('x + y = 2', '2x + 2y = 4').resultLatex).toContain('infinitely many');
    expect(solvePair('x + y = 2', 'x + y = 5').resultLatex).toContain('no solution');
  });
});

describe('the profile reaches the document (ADR-028)', () => {
  const report = (name: 'low' | 'high', avatar3d: boolean): SystemReport =>
    ({
      os: { platform: 'win32', release: '10.0', arch: 'x64' },
      cpu: { model: 'Intel Core i3', cores: 4 },
      ramGB: 8,
      gpu: 'Intel UHD',
      node: '24',
      verdicts: {} as SystemReport['verdicts'],
      profile: { name, bn: name, boardObjects: 200, backgroundTasks: 1, avatar3d, speech: '', llm: '', reasons: [] },
      notes: [],
    }) as SystemReport;

  test('a low-profile machine is marked on the document so the stylesheet can drop the decoration', () => {
    const root = { dataset: {} as Record<string, string> };
    expect(applyProfile(root, report('low', false))).toBe('low');
    expect(root.dataset.profile).toBe('low');
    expect(root.dataset.avatar3d).toBe('false');
  });

  test('without the server nothing is assumed', () => {
    const root = { dataset: {} as Record<string, string> };
    expect(applyProfile(root, null)).toBe('unknown');
    expect(root.dataset.profile).toBe('unknown');
    expect(root.dataset.avatar3d).toBe('true');
  });

  test('the stylesheet really carries the low-profile rules', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
    expect(css).toContain("html[data-profile='low'] .avatar { filter: none;");
    expect(css).toContain("html[data-profile='low'] .stage { box-shadow: none; }");
  });
});
