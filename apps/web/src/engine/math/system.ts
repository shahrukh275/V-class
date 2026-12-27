import { Frac, parseDecimal } from './fraction';
import { MathError } from './parser';
import type { MathOutcome, MathStep } from './solver';

/**
 * Two unknowns, one pair of linear equations. Kept separate from the single-variable polynomial engine:
 * that one carries one unknown by design, and a system needs two coefficients per line.
 *
 * Everything is exact (Frac), and the solved pair is verified against both original equations before it
 * is returned, so a wrong answer cannot reach the board silently.
 */
export interface TwoVar {
  /** coefficient of x */
  a: Frac;
  /** coefficient of y */
  b: Frac;
  /** the constant on the right-hand side */
  c: Frac;
}

const TERM = /^([+-])?\s*(\d*\.?\d*)\s*([a-z])?$/u;

function sideToForm(side: string): { x: Frac; y: Frac; k: Frac } {
  const cleaned = side.replace(/\s+/g, '').replace(/−/g, '-').replace(/\*/g, '');
  if (!cleaned) throw new MathError('empty side of the equation');
  const out = { x: new Frac(0), y: new Frac(0), k: new Frac(0) };
  for (const rawTerm of cleaned.replace(/(?<!^)-/g, '+-').split('+')) {
    if (!rawTerm) continue;
    const term = rawTerm.replace(/^\+/, '');
    if (!term) continue;
    const m = TERM.exec(term);
    if (!m) throw new MathError(`cannot read "${term}" — this system solver handles linear terms only`);
    const sign = m[1] === '-' ? -1 : 1;
    const digits = m[2] ?? '';
    const variable = m[3];
    if (!digits && !variable) continue;
    const value = digits ? parseDecimal(digits) : new Frac(1);
    const signed = sign < 0 ? value.neg() : value;
    if (!variable) out.k = out.k.add(signed);
    else if (variable === 'x') out.x = out.x.add(signed);
    else if (variable === 'y') out.y = out.y.add(signed);
    else throw new MathError(`this system solver works with x and y, not "${variable}"`);
  }
  return out;
}

/** "2x + 3y = 7" → a = 2, b = 3, c = 7 (everything on the left, constants on the right). */
export function parseTwoVar(src: string): TwoVar {
  const parts = src.split('=');
  if (parts.length !== 2) throw new MathError('a linear equation needs exactly one "=" sign');
  const lhs = sideToForm(parts[0]);
  const rhs = sideToForm(parts[1]);
  const form = { a: lhs.x.sub(rhs.x), b: lhs.y.sub(rhs.y), c: rhs.k.sub(lhs.k) };
  if (form.a.isZero() && form.b.isZero()) {
    throw new MathError('that equation has no unknowns left to solve for');
  }
  return form;
}

const latexForm = (f: TwoVar) => {
  let first = true;
  const term = (coef: Frac, name: string) => {
    if (coef.isZero()) return '';
    const magnitude = coef.isNegative() ? coef.neg() : coef;
    const body = magnitude.toLatex() === '1' ? name : `${magnitude.toLatex()}${name}`;
    const sign = coef.isNegative() ? '-' : first ? '' : '+';
    first = false;
    return `${sign}${body}`;
  };
  const left = `${term(f.a, 'x')}${term(f.b, 'y')}`;
  return `${left || '0'} = ${f.c.toLatex()}`;
};

/** LaTeX for one linear equation in x and y, or null when the line is not of that kind. */
export function twoVarLatex(src: string): string | null {
  try {
    return latexForm(parseTwoVar(src));
  } catch {
    return null;
  }
}

/** Solve a pair by elimination, showing the determinant and both values, then check the answer. */
export function solvePair(eqA: string, eqB: string): MathOutcome {
  const first = parseTwoVar(eqA);
  const second = parseTwoVar(eqB);
  const steps: MathStep[] = [
    { latex: `\\begin{cases} ${latexForm(first)} \\\\ ${latexForm(second)} \\end{cases}`, note: 'the pair to solve' },
  ];

  const d = first.a.mul(second.b).sub(second.a.mul(first.b));
  if (d.isZero()) {
    const dx = first.c.mul(second.b).sub(second.c.mul(first.b));
    const dy = first.a.mul(second.c).sub(second.a.mul(first.c));
    steps.push({ latex: 'a_{1}b_{2} - a_{2}b_{1} = 0', note: 'the two lines are parallel' });
    if (dx.isZero() && dy.isZero()) {
      steps.push({ latex: '\\text{infinitely many solutions}', note: 'the same line written twice' });
      return { op: 'solve', title: 'Simultaneous equations', steps, resultLatex: '\\text{infinitely many solutions}' };
    }
    steps.push({ latex: '\\text{no solution}', note: 'the lines never meet' });
    return { op: 'solve', title: 'Simultaneous equations', steps, resultLatex: '\\text{no solution}' };
  }

  const dx = first.c.mul(second.b).sub(second.c.mul(first.b));
  const dy = first.a.mul(second.c).sub(second.a.mul(first.c));
  const x = dx.div(d);
  const y = dy.div(d);

  steps.push({
    latex: `\\text{remove } y:\\quad (a_{1}b_{2}-a_{2}b_{1})\\,x = c_{1}b_{2}-c_{2}b_{1}`,
    note: 'scale each equation by the other y-coefficient, then subtract',
  });
  steps.push({ latex: `${d.toLatex()}\\,x = ${dx.toLatex()}`, note: 'one unknown left' });
  steps.push({ latex: `D = ${d.toLatex()},\\; D_{x} = ${dx.toLatex()},\\; D_{y} = ${dy.toLatex()}`, note: 'determinants' });
  steps.push({ latex: `x = \\frac{${dx.toLatex()}}{${d.toLatex()}} = ${x.toLatex()}`, note: 'divide by the determinant' });
  steps.push({ latex: `y = \\frac{${dy.toLatex()}}{${d.toLatex()}} = ${y.toLatex()}`, note: 'divide by the determinant' });

  // never hand the class an answer the equations do not accept
  const check = (f: TwoVar) => f.a.mul(x).add(f.b.mul(y)).sub(f.c).isZero();
  if (!check(first) || !check(second)) throw new MathError('the pair did not check out; nothing written');

  steps.push({
    latex: `\\text{check: } ${x.toLatex()} \\text{ and } ${y.toLatex()} \\text{ satisfy both lines}`,
    note: 'substituted back into both equations',
  });

  return {
    op: 'solve',
    title: 'Simultaneous equations',
    steps,
    resultLatex: `x = ${x.toLatex()},\\; y = ${y.toLatex()}`,
  };
}
