import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import { solvePhysics } from '../src/engine/science';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string) => parseUtterance(text, ctx()).actions[0];

function result(text: string) {
  const solved = solvePhysics(text);
  if (!solved.ok) throw new Error(solved.error);
  return solved.outcome;
}

describe('momentum', () => {
  it('p = mv', () => {
    expect(result('ভরবেগ বের করো m=2 v=3').resultLatex).toContain('6');
  });

  it('m = p/v', () => {
    expect(result('m বের করো p=12 v=3').resultLatex).toContain('4');
  });
});

describe('chemistry numerics', () => {
  it('moles n = m/M', () => {
    expect(result('n বের করো m=36 M=18').resultLatex).toContain('2');
  });

  it('mass m = nM', () => {
    expect(result('m বের করো n=2 M=18').resultLatex).toContain('36');
  });

  it('molarity C = n/V', () => {
    expect(result('C বের করো n=0.5 V=2').resultLatex).toContain('0.25');
  });

  it('volume V = n/C', () => {
    expect(result('V বের করো C=0.5 n=1').resultLatex).toContain('2');
  });

  it('a Bengali keyword picks the moles formula', () => {
    expect(result('মোল বের করো m=36 M=18').resultLatex).toContain('2');
  });
});

describe('heat', () => {
  it('Q = mcΔT', () => {
    expect(result('তাপ বের করো m=2 c=4200 dT=10').resultLatex).toContain('84000');
  });

  it('m = Q/(cΔT)', () => {
    expect(result('m বের করো Q=84000 c=4200 dT=10').resultLatex).toContain('2');
  });

  it('c = Q/(mΔT)', () => {
    expect(result('c বের করো Q=84000 m=2 dT=10').resultLatex).toContain('4200');
  });
});

describe('lens', () => {
  it('f = uv/(u+v)', () => {
    expect(result('লেন্স f বের করো u=30 v=60').resultLatex).toContain('20');
  });

  it('v = fu/(u-f)', () => {
    expect(result('লেন্স v বের করো f=20 u=30').resultLatex).toContain('60');
  });

  it('u = fv/(v-f)', () => {
    expect(result('লেন্স u বের করো f=20 v=60').resultLatex).toContain('30');
  });

  it('does not steal the velocity formula when no lens word is present', () => {
    expect(result('v বের করো u=5 a=2 t=3').resultLatex).toContain('11');
  });
});

describe('spoken detection and the board', () => {
  it('the sentence reaches the physics solver', () => {
    expect(first('n বের করো m=36 M=18')).toMatchObject({ kind: 'SCIENCE', op: 'physics' });
  });

  it('writes the molarity answer', () => {
    const c = new Classroom();
    const { results } = c.say('C বের করো n=0.5 V=2');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().some((o) => o.latex?.includes('0.25'))).toBe(true);
  });
});
