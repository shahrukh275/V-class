import { describe, expect, it } from 'vitest';
import { latexToSvg, layout } from '../src/engine/latex-svg';

describe('LaTeX to plain SVG, for the PNG export', () => {
  it('draws a fraction as two texts and a rule', () => {
    const out = layout('\\frac{1}{f}', 30);
    const rules = out.parts.filter((p) => p.kind === 'rule');
    const texts = out.parts.filter((p) => p.kind === 'text');
    expect(rules).toHaveLength(1);
    expect(texts.map((t) => (t as { text: string }).text)).toEqual(['1', 'f']);
    expect(out.width).toBeGreaterThan(0);
    expect(out.ascent).toBeGreaterThan(20);
  });

  it('keeps the numerator above the denominator', () => {
    const out = layout('\\frac{1}{f}', 30);
    const texts = out.parts.filter((p) => p.kind === 'text') as { text: string; y: number }[];
    const one = texts.find((t) => t.text === '1')!;
    const f = texts.find((t) => t.text === 'f')!;
    expect(one.y).toBeLessThan(f.y);
  });

  it('reads the whole lens line without losing a symbol', () => {
    const out = layout('\\frac{1}{f} = \\frac{1}{v} + \\frac{1}{c}', 30);
    const text = out.parts
      .filter((p) => p.kind === 'text')
      .map((p) => (p as { text: string }).text)
      .join('');
    expect(text).toBe('1f = 1v + 1c');
    expect(out.parts.filter((p) => p.kind === 'rule')).toHaveLength(3);
  });

  it('turns \\cdot into a dot and letters into italics', () => {
    const svg = latexToSvg('v \\cdot c', 0, 40, 30, '#ffffff');
    expect(svg).toContain('·');
    expect(svg).toContain('font-style="italic"');
    expect(svg).not.toContain('foreignObject');
    expect(svg).toContain('<text');
  });

  it('a raised exponent sits above the baseline', () => {
    const out = layout('x^{2}', 30);
    const two = out.parts.find((p) => p.kind === 'text' && p.text === '2') as { y: number };
    expect(two.y).toBeLessThan(0);
  });
});
