/**
 * Three linear equations in three unknowns, solved exactly by Cramer's rule.
 *
 * This is the case the one-variable polynomial engine cannot own: each line carries x, y and z.
 * The solution is substituted back into all three original lines before it is returned, so a
 * singular or inconsistent system can never put a plausible-looking answer on the board.
 */

import { Frac, parseDecimal } from './fraction';
import { MathError } from './parser';
import type { MathOutcome, MathStep } from './solver';

export interface Line3 {
  a: Frac;
  b: Frac;
  c: Frac;
  d: Frac;
}

const TERM = /^([+-])?\s*(\d*\.?\d*)\s*([a-z])?$/u;

function side(src: string): { x: Frac; y: Frac; z: Frac; k: Frac } {
  const cleaned = src.replace(/\s+/g, '').replace(/−/g, '-').replace(/\*/g, '');
  if (!cleaned) throw new MathError('empty side of the equation');
  const out = { x: Frac.ZERO, y: Frac.ZERO, z: Frac.ZERO, k: Frac.ZERO };
  for (const raw of cleaned.replace(/(?<!^)-/g, '+-').split('+')) {
    if (!raw) continue;
    const term = raw.replace(/^\+/, '');
    if (!term) continue;
    const match = TERM.exec(term);
    if (!match) throw new MathError(`cannot read "${term}" — this solver handles x, y and z only`);
    const sign = match[1] === '-' ? -1 : 1;
    const digits = match[2] ?? '';
    const variable = match[3];
    if (!digits && !variable) continue;
    const value = digits ? parseDecimal(digits) : Frac.ONE;
    const signed = sign < 0 ? value.neg() : value;
    if (!variable) out.k = out.k.add(signed);
    else if (variable === 'x') out.x = out.x.add(signed);
    else if (variable === 'y') out.y = out.y.add(signed);
    else if (variable === 'z') out.z = out.z.add(signed);
    else throw new MathError(`this system solver works with x, y and z, not "${variable}"`);
  }
  return out;
}

export function parseLine3(src: string): Line3 {
  const parts = src.split('=');
  if (parts.length !== 2) throw new MathError('a linear equation needs exactly one "=" sign');
  const left = side(parts[0]);
  const right = side(parts[1]);
  const line = {
    a: left.x.sub(right.x),
    b: left.y.sub(right.y),
    c: left.z.sub(right.z),
    d: right.k.sub(left.k),
  };
  if (line.a.isZero() && line.b.isZero() && line.c.isZero()) {
    throw new MathError('that equation has no unknowns left to solve for');
  }
  return line;
}

function lineLatex(line: Line3): string {
  let first = true;
  const term = (coefficient: Frac, name: string): string => {
    if (coefficient.isZero()) return '';
    const magnitude = coefficient.isNegative() ? coefficient.neg() : coefficient;
    const body = magnitude.equals(Frac.ONE) ? name : `${magnitude.toLatex()}${name}`;
    const sign = coefficient.isNegative() ? '-' : first ? '' : '+';
    first = false;
    return `${sign}${body}`;
  };
  return `${term(line.a, 'x')}${term(line.b, 'y')}${term(line.c, 'z')} = ${line.d.toLatex()}`;
}

export function splitThree(src: string): [string, string, string] | null {
  const parts = src
    .split(/[,;]|\band\b|\bএবং\b/u)
    .map((part) => part.trim())
    .filter((part) => (part.match(/=/g) ?? []).length === 1);
  return parts.length === 3 ? [parts[0], parts[1], parts[2]] : null;
}

function det3(rows: [Frac, Frac, Frac][]): Frac {
  const [[a, b, c], [d, e, f], [g, h, i]] = rows;
  return a
    .mul(e.mul(i).sub(f.mul(h)))
    .sub(b.mul(d.mul(i).sub(f.mul(g))))
    .add(c.mul(d.mul(h).sub(e.mul(g))));
}

function replaced(lines: Line3[], column: 0 | 1 | 2): [Frac, Frac, Frac][] {
  return lines.map((line) => {
    const row: [Frac, Frac, Frac] = [line.a, line.b, line.c];
    row[column] = line.d;
    return row;
  });
}

export function solveThree(srcA: string, srcB: string, srcC: string): MathOutcome {
  const first = parseLine3(srcA);
  const second = parseLine3(srcB);
  const third = parseLine3(srcC);
  const lines = [first, second, third];
  const steps: MathStep[] = [
    {
      latex: `\\begin{cases} ${lineLatex(first)} \\\\ ${lineLatex(second)} \\\\ ${lineLatex(third)} \\end{cases}`,
      note: 'the three equations',
    },
  ];
  const coefficients: [Frac, Frac, Frac][] = lines.map((line) => [line.a, line.b, line.c]);
  const determinant = det3(coefficients);
  steps.push({ latex: `D = ${determinant.toLatex()}`, note: 'determinant of the coefficients' });
  if (determinant.isZero()) {
    steps.push({
      latex: 'D = 0',
      note: 'the three planes do not meet in one point',
    });
    return {
      op: 'solve',
      title: 'Three simultaneous equations',
      steps,
      resultLatex: '\\text{no unique solution}',
    };
  }
  const dx = det3(replaced(lines, 0));
  const dy = det3(replaced(lines, 1));
  const dz = det3(replaced(lines, 2));
  const x = dx.div(determinant);
  const y = dy.div(determinant);
  const z = dz.div(determinant);
  steps.push({
    latex: `D_x = ${dx.toLatex()},\\; D_y = ${dy.toLatex()},\\; D_z = ${dz.toLatex()}`,
    note: 'replace one column with the constants',
  });
  steps.push({
    latex: `x = \\frac{${dx.toLatex()}}{${determinant.toLatex()}} = ${x.toLatex()}`,
    note: 'Cramer’s rule',
  });
  steps.push({
    latex: `y = \\frac{${dy.toLatex()}}{${determinant.toLatex()}} = ${y.toLatex()}`,
    note: 'Cramer’s rule',
  });
  steps.push({
    latex: `z = \\frac{${dz.toLatex()}}{${determinant.toLatex()}} = ${z.toLatex()}`,
    note: 'Cramer’s rule',
  });
  const accepted = lines.every((line) =>
    line.a.mul(x).add(line.b.mul(y)).add(line.c.mul(z)).sub(line.d).isZero(),
  );
  if (!accepted) throw new MathError('the three equations did not check out; nothing written');
  steps.push({
    latex: `\\text{check: } (${x.toLatex()}, ${y.toLatex()}, ${z.toLatex()}) \\text{ satisfies all three}`,
    note: 'substituted back',
  });
  return {
    op: 'solve',
    title: 'Three simultaneous equations',
    steps,
    resultLatex: `x = ${x.toLatex()},\\; y = ${y.toLatex()},\\; z = ${z.toLatex()}`,
  };
}
