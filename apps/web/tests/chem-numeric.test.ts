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
    expect(valueOf(outcome('gas:P=101325Pa,V=0.0249m3,n=1').resultLatex)).toBeCloseTo(303.46, 1);
  });

  it('P = nRT/V', () => {
    expect(valueOf(outcome('gas:V=0.0249m3,n=1,T=300K').resultLatex)).toBeCloseTo(100168.67, 0);
  });

  it('a Bengali keyword reaches the same solver', () => {
    expect(first('গ্যাস সমীকরণ P=101325Pa V=0.0249m3 n=1')).toMatchObject({ kind: 'SCIENCE', op: 'chem' });
  });

  it('a value with no unit is refused, not assumed to be SI', () => {
    // 1 used to become 1 Pa, 2 became 2 m³ and 27 became 27 K, which answered 0.0089 mol for 0.0812 mol
    expect(chemNumeric('gas:P=1,V=2,T=27').ok).toBe(false);
    expect(chemNumeric('gas:P=1atm,V=2L,T=27').ok).toBe(false);
  });

  it('two values are not enough', () => {
    expect(chemNumeric('gas:P=101325Pa,V=0.0249m3').ok).toBe(false);
  });

  it('four values leave nothing to find', () => {
    expect(chemNumeric('gas:P=101325Pa,V=0.0249m3,n=1,T=300K').ok).toBe(false);
  });
});

describe('gas law units', () => {
  it('atm and L are converted to SI', () => {
    const latex = outcome('gas:P=1atm,V=24.9L,n=1').resultLatex;
    expect(valueOf(latex)).toBeCloseTo(303.46, 1);
    expect(latex).toContain('30.31');
  });

  it('°C is converted to K and the answer also shows atm', () => {
    const latex = outcome('gas:V=24.9L,n=1,T=27C').resultLatex;
    expect(valueOf(latex)).toBeCloseTo(100218.76, 0);
    expect(latex).toContain('atm');
  });

  it('a mixed-unit problem solves for moles', () => {
    expect(valueOf(outcome('gas:P=1atm,V=24.9L,T=300K').resultLatex)).toBeCloseTo(1.0116, 3);
  });

  it('an unknown unit is refused', () => {
    expect(chemNumeric('gas:P=1psi,V=1L,n=1').ok).toBe(false);
  });

  it('the spoken sentence keeps its units', () => {
    expect(first('gas law P=1 atm V=24.9 L n=1')).toMatchObject({
      kind: 'SCIENCE',
      op: 'chem',
      input: 'gas:P=1atm,V=24.9l,n=1',
    });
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
