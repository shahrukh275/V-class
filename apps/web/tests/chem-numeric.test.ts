import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import { chemNumeric } from '../src/engine/science';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string) => parseUtterance(text, ctx()).actions[0];

function outcome(spec: string) {
  const result = chemNumeric(spec);
  if (!result.ok) throw new Error(result.error);
  return result.outcome;
}

function valueOf(latex: string): number {
  const m = /=\s*(-?[\d.]+)/.exec(latex);
  return m ? Number(m[1]) : NaN;
}

describe('gas law', () => {
  it('T = PV/nR', () => {
    expect(valueOf(outcome('gas:P=101325,V=0.0249,n=1').resultLatex)).toBeCloseTo(303.46, 1);
  });

  it('P = nRT/V', () => {
    expect(valueOf(outcome('gas:V=0.0249,n=1,T=300').resultLatex)).toBeCloseTo(100168.67, 0);
  });

  it('a Bengali keyword reaches the same solver', () => {
    expect(first('গ্যাস সমীকরণ P=101325 V=0.0249 n=1')).toMatchObject({ kind: 'SCIENCE', op: 'chem' });
  });

  it('two values are not enough', () => {
    expect(chemNumeric('gas:P=101325,V=0.0249').ok).toBe(false);
  });

  it('four values leave nothing to find', () => {
    expect(chemNumeric('gas:P=101325,V=0.0249,n=1,T=300').ok).toBe(false);
  });
});

describe('percentage composition', () => {
  it('H in H2O', () => {
    expect(outcome('percent:H2O:H').resultLatex).toContain('11.19');
  });

  it('O in H2O', () => {
    expect(outcome('percent:H2O:O').resultLatex).toContain('88.81');
  });

  it('English phrasing is detected', () => {
    expect(first('percentage of O in H2O')).toMatchObject({ kind: 'SCIENCE', op: 'chem', input: 'percent:H2O:O' });
  });

  it('Bengali phrasing is detected', () => {
    expect(first('H2O তে H এর শতকরা পরিমাণ')).toMatchObject({
      kind: 'SCIENCE',
      op: 'chem',
      input: 'percent:H2O:H',
    });
  });

  it('an element outside the formula is refused', () => {
    expect(chemNumeric('percent:H2O:Na').ok).toBe(false);
  });
});

describe('the board', () => {
  it('writes the percentage', () => {
    const c = new Classroom();
    const { results } = c.say('H2O তে H এর শতকরা পরিমাণ');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().some((o) => o.latex?.includes('11.19'))).toBe(true);
  });
});
