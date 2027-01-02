import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { commandToAction, describeAction } from '../src/engine/commands';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import { higherMath } from '../src/engine/higher';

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
  const result = higherMath(spec);
  if (!result.ok) throw new Error(result.error);
  return result.outcome;
}

describe('trigonometry at standard angles', () => {
  it('sin 30 = 1/2', () => {
    expect(outcome('trig:sin:30').resultLatex).toContain('\\frac{1}{2}');
    expect(outcome('trig:sin:30').resultLatex).toContain('0.5');
  });

  it('cos 60 = 1/2', () => {
    expect(outcome('trig:cos:60').resultLatex).toContain('\\frac{1}{2}');
  });

  it('tan 45 = 1', () => {
    expect(outcome('trig:tan:45').resultLatex).toContain('= 1');
  });

  it('tan 90 is undefined, not a huge number', () => {
    expect(outcome('trig:tan:90').resultLatex).toContain('undefined');
  });

  it('refuses a non-standard angle', () => {
    expect(higherMath('trig:sin:20').ok).toBe(false);
  });
});

describe('logarithms', () => {
  it('log10 100 = 2', () => {
    expect(outcome('log:10:100').resultLatex).toContain('= 2');
  });

  it('log2 8 = 3', () => {
    expect(outcome('log:2:8').resultLatex).toContain('= 3');
  });

  it('a non-integer power is shown as an approximation', () => {
    expect(outcome('log:2:10').resultLatex).toContain('\\approx');
  });
});

describe('AP and GP', () => {
  it('AP 10th term a=2 d=3 = 29', () => {
    expect(outcome('ap-term:a=2,d=3,n=10').resultLatex).toContain('29');
  });

  it('AP sum of 10 terms a=2 d=3 = 155', () => {
    expect(outcome('ap-sum:a=2,d=3,n=10').resultLatex).toContain('155');
  });

  it('GP 4th term a=2 r=3 = 54', () => {
    expect(outcome('gp-term:a=2,r=3,n=4').resultLatex).toContain('54');
  });

  it('GP sum of 4 terms a=2 r=3 = 80', () => {
    expect(outcome('gp-sum:a=2,r=3,n=4').resultLatex).toContain('80');
  });

  it('GP sum with r=1 is na', () => {
    expect(outcome('gp-sum:a=5,r=1,n=3').resultLatex).toContain('15');
  });
});

describe('counting and probability', () => {
  it('5P2 = 20', () => {
    expect(outcome('npr:5:2').resultLatex).toContain('20');
  });

  it('5C2 = 10', () => {
    expect(outcome('ncr:5:2').resultLatex).toContain('10');
  });

  it('probability 3 of 10 = 3/10', () => {
    const latex = outcome('prob:3:10').resultLatex;
    expect(latex).toContain('\\frac{3}{10}');
    expect(latex).toContain('0.3');
  });

  it('refuses r > n and favourable > total', () => {
    expect(higherMath('ncr:2:5').ok).toBe(false);
    expect(higherMath('prob:11:10').ok).toBe(false);
  });
});

describe('spoken detection in three modes', () => {
  it('English-only: sin 30', () => {
    expect(first('sin 30')).toMatchObject({ kind: 'SCIENCE', op: 'higher', input: 'trig:sin:30' });
  });

  it('English-only: log base 2 of 8', () => {
    expect(first('log base 2 of 8')).toMatchObject({ op: 'higher', input: 'log:2:8' });
  });

  it('Bangla-only: সমান্তর ধারার ১০তম পদ', () => {
    expect(first('সমান্তর ধারার ১০তম পদ a=2 d=3')).toMatchObject({ op: 'higher', input: 'ap-term:a=2,d=3,n=10' });
  });

  it('Bangla-only: সমান্তর ধারার ১০টি পদের যোগফল', () => {
    expect(first('সমান্তর ধারার ১০টি পদের যোগফল a=2 d=3')).toMatchObject({ op: 'higher', input: 'ap-sum:a=2,d=3,n=10' });
  });

  it('mixed: গুণোত্তর ধারার ৪তম পদ', () => {
    expect(first('গুণোত্তর ধারার ৪তম পদ a=2 r=3')).toMatchObject({ op: 'higher', input: 'gp-term:a=2,r=3,n=4' });
  });

  it('Bangla-only: সম্ভাবনা ৩ ১০', () => {
    expect(first('সম্ভাবনা ৩ ১০')).toMatchObject({ op: 'higher', input: 'prob:3:10' });
  });

  it('a definition of সমান্তর ধারা is not stolen by the calculator', () => {
    expect(first('সমান্তর ধারা কী')).toMatchObject({ kind: 'SCIENCE', op: 'define' });
  });
});

describe('higher maths on the board and in the registry', () => {
  it('writes the AP sum', () => {
    const c = new Classroom();
    const { results } = c.say('ap sum a=2 d=3 n=10');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().some((o) => o.latex?.includes('155'))).toBe(true);
  });

  it('refuses a non-standard angle with a reason', () => {
    const c = new Classroom();
    const { results } = c.say('sin 20');
    expect(results[0].ok).toBe(false);
    expect(results[0].message).toContain('not a standard angle');
  });

  it('validates and describes the higher op', () => {
    expect(commandToAction({ kind: 'SCIENCE', op: 'higher', input: 'trig:sin:30' })).toEqual({
      kind: 'SCIENCE',
      op: 'higher',
      input: 'trig:sin:30',
    });
    expect(describeAction({ kind: 'SCIENCE', op: 'higher', input: 'trig:sin:30' }, 'en')).toContain('higher');
  });
});

describe('an infinite geometric series', () => {
  it('adds up when the ratio shrinks', () => {
    expect(outcome('gp-inf:a=1,r=1/2').resultLatex).toContain('2');
    expect(outcome('gp-inf:a=2,r=1/3').resultLatex).toContain('3');
    expect(outcome('gp-inf:a=3,r=0').resultLatex).toContain('3');
  });

  it('says it diverges instead of printing a number when |r| is 1 or more', () => {
    expect(outcome('gp-inf:a=1,r=1').resultLatex).toContain('বিচ্যুত');
    expect(outcome('gp-inf:a=1,r=-2').resultLatex).toContain('বিচ্যুত');
  });

  it('needs both a and r', () => {
    expect(higherMath('gp-inf:a=1').ok).toBe(false);
  });

  it('is claimed by a spoken sentence', () => {
    expect(first('গুণোত্তর ধারার অসীম যোগফল a=1 r=1/2')).toMatchObject({ op: 'higher', input: 'gp-inf:a=1,r=0.5' });
  });
});
