import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';

const answer = (line: string): string => {
  const classroom = new Classroom();
  const said = classroom.say(line);
  return (said.results[0] as { message?: string })?.message ?? '';
};

describe('a gas-law value without a unit is refused, not guessed (ADR-153)', () => {
  it('refuses P, V or T with no unit, and names the field', () => {
    // this used to answer 0.0089 mol: 1 was read as 1 Pa, 2 as 2 m³ and 27 as 27 K
    expect(answer('gas law P=1 V=2 T=27')).toContain('a unit for P, V, T');
    expect(answer('gas law P=1atm V=2L T=27 n=?')).toContain('a unit for T');
  });

  it('answers the same question with units, in SI and in the school units', () => {
    expect(answer('gas law P=1atm V=2L T=300K n=?')).toBe('Gas law: n = 0.0812 mol');
    expect(answer('gas law P=101325Pa V=0.002m3 T=300.15K n=?')).toBe('Gas law: n = 0.0812 mol');
    expect(answer('gas law P=1atm V=2L T=27°C n=?')).toBe('Gas law: n = 0.0812 mol');
  });

  it('reads a cubic-metre unit, which the field parser used to drop', () => {
    expect(answer('gas law P=7.5atm V=2.5L n=1 T=?')).toBe('Gas law: T = 228.5114 K = -44.6386 ^\\circC');
    const classroom = new Classroom();
    expect(classroom.say('gas law P=101325Pa V=0.002m3 T=300.15K n=?').results[0]?.ok).toBe(true);
  });

  it('writes nothing on the board when it refuses', () => {
    const classroom = new Classroom();
    expect(classroom.say('gas law P=1 V=2 T=27').results[0]?.ok).toBe(false);
    expect(classroom.board.live()).toHaveLength(0);
  });
});

describe('percentage composition is a chemistry question (ADR-153)', () => {
  const composition = (line: string) => answer(line);

  it('reports every element when none is named', () => {
    // this used to fall through to the maths percentage verb and answer "write a percentage like 25% of 80"
    expect(composition('percentage composition of H2O')).toBe(
      'Percentage composition of H2O: H = 11.19\\%, O = 88.81\\%',
    );
    expect(composition('percentage composition of NaCl')).toBe(
      'Percentage composition of NaCl: Na = 39.34\\%, Cl = 60.66\\%',
    );
  });

  it('reads a chemical name, in English and in Bengali', () => {
    expect(composition('percentage composition of water')).toBe(
      'Percentage composition of H2O: H = 11.19\\%, O = 88.81\\%',
    );
    expect(composition('H2O এর শতকরা সংযুক্তি')).toBe('Percentage composition of H2O: H = 11.19\\%, O = 88.81\\%');
    expect(composition('জলের শতকরা গঠন')).toBe('Percentage composition of H2O: H = 11.19\\%, O = 88.81\\%');
  });

  it('keeps one element when one is named, and refuses a formula it cannot read', () => {
    expect(composition('percentage of H in H2O')).toBe('Percentage of H in H2O: H = 11.19\\%');
    expect(composition('percentage composition of unknownium')).toContain('not a chemical formula');
  });

  it('leaves a plain percentage of a number alone', () => {
    expect(answer('৮০ এর ২৫%')).toBe('Percentage: 20');
    expect(answer('percentage of 25% of 80')).toBe('Percentage: 20');
  });
});
