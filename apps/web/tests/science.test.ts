import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { commandToAction, describeAction } from '../src/engine/commands';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import {
  ATOMIC_MASS,
  balanceEquation,
  detectScience,
  lookupDefinition,
  molarMass,
  parseFormula,
  solvePhysics,
} from '../src/engine/science';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string) => parseUtterance(text, ctx()).actions[0];

describe('physics formula solver', () => {
  it('solves v = u + at in Bengali and writes the unit', () => {
    const r = solvePhysics('v বের করো u=0 a=2 t=3');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('v = 6');
      expect(r.outcome.resultLatex).toContain('m/s');
      expect(r.outcome.steps.length).toBeGreaterThan(1);
    }
  });

  it('solves F = ma in mixed Bangla+English', () => {
    const r = solvePhysics('force বের করো m=5 a=2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('F = 10');
  });

  it("solves Ohm's law for resistance", () => {
    const r = solvePhysics('রোধ বের করো V=10 I=2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('R = 5');
  });

  it('uses g = 9.8 for potential energy when g is not given', () => {
    const r = solvePhysics('U বের করো m=2 h=5');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('U = 98');
  });

  it('solves v² = u² + 2as', () => {
    const r = solvePhysics('v বের করো u=3 a=2 s=4');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('v = 5');
  });

  it('solves wave speed v = fλ', () => {
    const r = solvePhysics('তরঙ্গের বেগ বের করো f=50 lambda=2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('v = 100');
  });

  it('asks instead of guessing when two formulas fit', () => {
    const r = solvePhysics('V=10 I=2');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.needsConfirmation).toBe(true);
  });

  it('refuses a formula it does not own', () => {
    const r = solvePhysics('x বের করো y=2');
    expect(r.ok).toBe(false);
  });
});

describe('chemical equation balancer', () => {
  it('balances H2 + O2 = H2O', () => {
    const r = balanceEquation('H2 + O2 = H2O');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('\\rightarrow');
      expect(r.outcome.resultLatex).toContain('2\\mathrm{H_{2}O}');
    }
  });

  it('balances Fe + O2 = Fe2O3', () => {
    const r = balanceEquation('Fe + O2 = Fe2O3');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('4\\mathrm{Fe}');
  });

  it('balances CH4 + O2 = CO2 + H2O', () => {
    const r = balanceEquation('CH4 + O2 = CO2 + H2O');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('2\\mathrm{O_{2}}');
      expect(r.outcome.resultLatex).toContain('2\\mathrm{H_{2}O}');
    }
  });

  it('handles a formula with parentheses and two products', () => {
    const r = balanceEquation('Ca(OH)2 + H3PO4 = Ca3(PO4)2 + H2O');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('3\\mathrm{Ca(OH)_{2}}');
      expect(r.outcome.resultLatex).toContain('6\\mathrm{H_{2}O}');
    }
  });

  it('reads parentheses in a formula', () => {
    const f = parseFormula('Ca(OH)2');
    expect(f?.get('Ca')).toBe(1);
    expect(f?.get('O')).toBe(2);
    expect(f?.get('H')).toBe(2);
  });

  it('refuses text that is not a chemical equation', () => {
    expect(balanceEquation('x + y = z').ok).toBe(false);
  });
});

describe('offline glossary', () => {
  it('looks up a Bangla term with its English definition', () => {
    const e = lookupDefinition('কোষ');
    expect(e).not.toBeNull();
    expect(e?.bn).toContain('কোষ');
    expect(e?.en.length).toBeGreaterThan(10);
  });

  it('looks up an English term', () => {
    const e = lookupDefinition('photosynthesis');
    expect(e?.key).toBe('photosynthesis');
  });

  it('returns null for a word it does not own (never invents)', () => {
    expect(lookupDefinition('unobtainium')).toBeNull();
  });
});

describe('science intent detection in three language modes', () => {
  it('detects a Bangla-only physics command', () => {
    expect(first('বল বের করো m=5 a=2')).toMatchObject({ kind: 'SCIENCE', op: 'physics' });
  });

  it('detects a mixed physics command', () => {
    expect(first('force বের করো m=5 a=2')).toMatchObject({ kind: 'SCIENCE', op: 'physics' });
  });

  it('detects an English-only physics command', () => {
    expect(first('find force m=5 a=2')).toMatchObject({ kind: 'SCIENCE', op: 'physics' });
  });

  it('detects a Bangla chemistry command', () => {
    expect(first('H2 + O2 = H2O সমান করো')).toMatchObject({ kind: 'SCIENCE', op: 'balance' });
  });

  it('detects an English chemistry command', () => {
    expect(first('balance H2 + O2 = H2O')).toMatchObject({ kind: 'SCIENCE', op: 'balance' });
  });

  it('detects a Bangla definition command', () => {
    expect(first('কোষ কী')).toMatchObject({ kind: 'SCIENCE', op: 'define', input: 'কোষ' });
  });

  it('detects an English definition command', () => {
    expect(first('define cell')).toMatchObject({ kind: 'SCIENCE', op: 'define' });
  });

  it('leaves ordinary algebra to the maths engine', () => {
    expect(first('2x + 3 = 7 সমাধান করো')).toMatchObject({ kind: 'MATH', op: 'solve' });
    expect(detectScience('2x + 3 = 7 সমাধান করো')).toBeNull();
  });
});

describe('classroom integration', () => {
  it('writes a physics solution to the board', () => {
    const c = new Classroom();
    const { results } = c.say('v বের করো u=0 a=2 t=3');
    expect(results[0].ok).toBe(true);
    const latex = c.board.live().map((o) => o.latex ?? '');
    expect(latex.some((l) => l.includes('v = 6'))).toBe(true);
  });

  it('writes a balanced equation to the board', () => {
    const c = new Classroom();
    const { results } = c.say('H2 + O2 = H2O সমান করো');
    expect(results[0].ok).toBe(true);
    const latex = c.board.live().map((o) => o.latex ?? '');
    expect(latex.some((l) => l.includes('\\rightarrow') && l.includes('H_{2}O'))).toBe(true);
  });

  it('writes a definition as a text object', () => {
    const c = new Classroom();
    const { results } = c.say('কোষ কী');
    expect(results[0].ok).toBe(true);
    const firstObj = c.board.live()[0];
    expect(firstObj.type).toBe('text');
    expect(firstObj.text).toContain('cell:');
  });

  it('does not write when a physics answer is missing values', () => {
    const c = new Classroom();
    const { results } = c.say('F বের করো');
    expect(results[0].ok).toBe(false);
    expect(c.board.live()).toHaveLength(0);
  });
});

describe('science in the custom command registry', () => {
  it('maps a stored SCIENCE spec to a classroom action', () => {
    expect(commandToAction({ kind: 'SCIENCE', op: 'balance', input: 'H2 + O2 = H2O' })).toEqual({
      kind: 'SCIENCE',
      op: 'balance',
      input: 'H2 + O2 = H2O',
    });
    expect(describeAction({ kind: 'SCIENCE', op: 'physics', input: 'F=m*a' }, 'en')).toContain('physics');
  });
});

describe('molar mass', () => {
  it('computes M(H2O) = 18.015 g/mol and shows each element', () => {
    const r = molarMass('H2O');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.outcome.resultLatex).toContain('M = 18.015');
      expect(r.outcome.steps.length).toBeGreaterThanOrEqual(3);
      expect(r.outcome.steps[0].latex).toContain('H_{2}O');
    }
  });

  it('computes M(CO2) from the atomic table', () => {
    const r = molarMass('CO2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain(`M = ${(ATOMIC_MASS.C + 2 * ATOMIC_MASS.O).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`);
  });

  it('uses the atomic mass table for a compound with parentheses', () => {
    const r = molarMass('Ca(OH)2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('M = ');
  });

  it('refuses an unknown element instead of inventing a mass', () => {
    const r = molarMass('Xx2');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('unknown element');
  });

  it('detects a Bangla molar-mass command', () => {
    expect(first('H2O এর মোলার ভর বের করো')).toMatchObject({ kind: 'SCIENCE', op: 'molar' });
  });

  it('detects an English molar-mass command', () => {
    expect(first('molar mass of CO2')).toMatchObject({ kind: 'SCIENCE', op: 'molar' });
  });

  it('writes the molar mass to the board', () => {
    const c = new Classroom();
    const { results } = c.say('H2O এর মোলার ভর বের করো');
    expect(results[0].ok).toBe(true);
    const latex = c.board.live().map((o) => o.latex ?? '');
    expect(latex.some((l) => l.includes('M = 18.015'))).toBe(true);
  });
});

describe('General and Higher Mathematics formulas', () => {
  it('area of a circle A = πr²', () => {
    const r = solvePhysics('বৃত্তের ক্ষেত্রফল বের করো r=7');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('A = 153.938');
  });

  it('English circle area command', () => {
    const r = solvePhysics('area of a circle r=7');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('A = 153.938');
  });

  it('circumference C = 2πr', () => {
    const r = solvePhysics('পরিধি বের করো r=7');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('C = 43.9823');
  });

  it('area of a rectangle A = lw', () => {
    const r = solvePhysics('আয়তক্ষেত্রের ক্ষেত্রফল বের করো l=5 w=3');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('A = 15');
  });

  it('area of a triangle A = ½bh', () => {
    const r = solvePhysics('ত্রিভুজের ক্ষেত্রফল বের করো b=4 h=3');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('A = 6');
  });

  it('Pythagoras c² = a² + b²', () => {
    const r = solvePhysics('অতিভুজ বের করো a=3 b=4');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('c = 5');
  });

  it('volume of a cylinder V = πr²h', () => {
    const r = solvePhysics('সিলিন্ডারের আয়তন বের করো r=2 h=5');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('V = 62.8319');
  });

  it('volume of a sphere V = 4/3πr³', () => {
    const r = solvePhysics('গোলকের আয়তন বের করো r=3');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('V = 113.0973');
  });

  it('simple interest I = Prt/100', () => {
    const r = solvePhysics('সরল মুনাফা বের করো P=1000 r=5 t=2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('I = 100');
  });

  it('pressure p = F/A', () => {
    const r = solvePhysics('চাপ বের করো F=100 A=2');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.outcome.resultLatex).toContain('p = 50');
  });
});

describe('reference coverage across the Class 9 subjects', () => {
  const cases: [string, string][] = [
    ['pronoun', 'stands in place'],
    ['voice', 'subject'],
    ['সন্ধি', 'সন্ধি'],
    ['blood', 'রক্ত'],
    ['periodic table', 'atomic number'],
    ['গুণোত্তর ধারা', 'গুণোত্তর'],
    ['গড়', 'sum'],
  ];
  for (const [term, needle] of cases) {
    it(`knows ${term}`, () => {
      const entry = lookupDefinition(term);
      expect(entry).not.toBeNull();
      expect(`${entry?.bn} ${entry?.en}`).toContain(needle);
    });
  }

  it('detects an English "what is a ..." definition', () => {
    expect(first('what is a neuron')).toMatchObject({ kind: 'SCIENCE', op: 'define', input: 'neuron' });
  });

  it('detects a Bangla grammar definition', () => {
    expect(first('সমাস কী')).toMatchObject({ kind: 'SCIENCE', op: 'define', input: 'সমাস' });
  });

  it('writes a biology definition to the board', () => {
    const c = new Classroom();
    const { results } = c.say('what is a neuron');
    expect(results[0].ok).toBe(true);
    expect(c.board.live()[0].text).toContain('neuron:');
  });
});
