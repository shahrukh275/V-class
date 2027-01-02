/**
 * Class 9 Higher/General Mathematics calculators, deterministic and offline.
 *
 * Standard-angle trigonometry, exact integer logarithms, AP/GP terms and sums, nPr/nCr and simple
 * probability. Everything is computed here; nothing is guessed. A non-standard angle or a value that
 * is not an exact integer power is refused rather than approximated silently.
 */

import type { MathOutcome } from './math/solver';

export type HigherResult = { ok: true; outcome: MathOutcome } | { ok: false; error: string };

/**
 * The standard angles a Class 9–10 paper uses, in every quadrant it asks about: the second quadrant
 * (120/135/150), the boundary at 180 and the third-quadrant 270, where tan is undefined. A reference
 * angle is not computed at run time — the exact value is written down, because a sign error there is the
 * kind of mistake a board must never make (ADR-154).
 */
const TRIG: Record<'sin' | 'cos' | 'tan', Record<string, string>> = {
  sin: {
    '0': '0',
    '30': '\\frac{1}{2}',
    '45': '\\frac{\\sqrt{2}}{2}',
    '60': '\\frac{\\sqrt{3}}{2}',
    '90': '1',
    '120': '\\frac{\\sqrt{3}}{2}',
    '135': '\\frac{\\sqrt{2}}{2}',
    '150': '\\frac{1}{2}',
    '180': '0',
    '270': '-1',
    '360': '0',
  },
  cos: {
    '0': '1',
    '30': '\\frac{\\sqrt{3}}{2}',
    '45': '\\frac{\\sqrt{2}}{2}',
    '60': '\\frac{1}{2}',
    '90': '0',
    '120': '-\\frac{1}{2}',
    '135': '-\\frac{\\sqrt{2}}{2}',
    '150': '-\\frac{\\sqrt{3}}{2}',
    '180': '-1',
    '270': '0',
    '360': '1',
  },
  tan: {
    '0': '0',
    '30': '\\frac{1}{\\sqrt{3}}',
    '45': '1',
    '60': '\\sqrt{3}',
    '90': '\\text{undefined}',
    '120': '-\\sqrt{3}',
    '135': '-1',
    '150': '-\\frac{1}{\\sqrt{3}}',
    '180': '0',
    '270': '\\text{undefined}',
    '360': '0',
  },
};

/** The angles a refusal names, so a teacher knows what the table holds. */
const STANDARD_ANGLES = '0, 30, 45, 60, 90, 120, 135, 150, 180, 270, 360';

function fmt(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const rounded = Math.round(value * 1e9) / 1e9;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function digits(text: string): string {
  return text.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

/** `a=2`, `r=1/2`, `d=-3`; a fraction is read as the number it names, because a ratio is written as one. */
function fields(rest: string): Record<string, number> {
  const out: Record<string, number> = {};
  const re = /([a-z])\s*=\s*(-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(digits(rest))) !== null) {
    const [top, bottom] = m[2].split('/');
    out[m[1].toLowerCase()] = bottom ? Number(top) / Number(bottom) : Number(top);
  }
  return out;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

function trig(rest: string): HigherResult {
  const [fnRaw, degRaw] = rest.split(':');
  const fn = fnRaw as 'sin' | 'cos' | 'tan';
  if (!TRIG[fn]) return { ok: false, error: `"${fnRaw}" is not sin, cos or tan` };
  const deg = Number(degRaw);
  if (!Number.isFinite(deg)) return { ok: false, error: 'the angle is missing' };
  const exact = TRIG[fn][String(deg)];
  if (!exact) {
    return { ok: false, error: `${fn} ${deg}° is not a standard angle (${STANDARD_ANGLES})` };
  }
  const undefinedHere = fn === 'tan' && (deg === 90 || deg === 270 || deg === -90);
  const decimal = undefinedHere ? null : Math[fn]((deg * Math.PI) / 180);
  const decText = decimal === null ? null : fmt(decimal);
  const value = decText === null || decText === exact ? exact : `${exact} = ${decText}`;
  const resultLatex = `\\${fn} ${deg}^\\circ = ${value}`;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `${fn} ${deg}°`,
      steps: [
        { latex: `\\${fn} ${deg}^\\circ`, note: 'expression' },
        { latex: `= ${value}`, note: 'standard angle' },
      ],
      resultLatex,
    },
  };
}

function log(rest: string): HigherResult {
  const [baseRaw, xRaw] = rest.split(':');
  const base = Number(baseRaw);
  const x = Number(xRaw);
  if (!Number.isFinite(base) || base <= 0 || base === 1) {
    return { ok: false, error: 'the logarithm base must be positive and not 1' };
  }
  if (!Number.isFinite(x) || x <= 0) return { ok: false, error: 'the logarithm needs a positive number' };

  let exponent: number | null = null;
  if (Number.isInteger(base) && Number.isInteger(x)) {
    let value = 1;
    if (x >= 1) {
      for (let k = 0; k <= 64 && value <= x; k += 1) {
        if (value === x) {
          exponent = k;
          break;
        }
        value *= base;
      }
    } else {
      let v = 1;
      for (let k = 0; k >= -64; k -= 1) {
        if (Math.abs(v - x) < 1e-12) {
          exponent = k;
          break;
        }
        v /= base;
      }
    }
  }

  const exact = exponent !== null;
  const value = exact ? fmt(exponent as number) : fmt(Math.log(x) / Math.log(base));
  const resultLatex = exact
    ? `\\log_{${base}} ${x} = ${value}`
    : `\\log_{${base}} ${x} \\approx ${value}`;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `log base ${base} of ${x}`,
      steps: [
        { latex: `\\log_{${base}} ${x}`, note: 'expression' },
        { latex: exact ? `= ${value}` : `\\approx ${value}`, note: exact ? 'exact integer power' : 'decimal value' },
      ],
      resultLatex,
    },
  };
}

function apTerm(rest: string): HigherResult {
  const f = fields(rest);
  const { a, d, n } = f;
  if (a === undefined || d === undefined || n === undefined || !Number.isInteger(n) || n < 1) {
    return { ok: false, error: 'AP term needs a, d and a positive whole n' };
  }
  const value = a + (n - 1) * d;
  const resultLatex = `t_{${n}} = ${fmt(value)}`;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `AP term ${n}`,
      steps: [
        { latex: 't_n = a + (n-1)d', note: 'formula' },
        { latex: `t_{${n}} = ${fmt(a)} + (${n}-1)\\cdot ${fmt(d)}`, note: 'substitution' },
      ],
      resultLatex,
    },
  };
}

/** The general term: t_n = a + (n − 1)d written as `dn + (a − d)`, which is what a textbook answers. */
function apGeneral(rest: string): HigherResult {
  const { a, d } = fields(rest);
  if (a === undefined || d === undefined) return { ok: false, error: 'the general term needs a and d' };
  const constant = a - d;
  const sign = constant < 0 ? '-' : '+';
  const resultLatex = `t_n = ${d === 1 ? '' : fmt(d)}n ${sign} ${fmt(Math.abs(constant))}`;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: 'সমান্তর ধারার সাধারণ পদ · general term of an AP',
      steps: [
        { latex: 't_n = a + (n-1)d', note: 'formula' },
        { latex: `t_n = ${fmt(a)} + (n-1)\cdot ${fmt(d)}`, note: 'substitution' },
        { latex: resultLatex, note: 'rearranged' },
      ],
      resultLatex,
    },
  };
}

function apSum(rest: string): HigherResult {
  const f = fields(rest);
  const { a, d, n } = f;
  if (a === undefined || d === undefined || n === undefined || !Number.isInteger(n) || n < 1) {
    return { ok: false, error: 'AP sum needs a, d and a positive whole n' };
  }
  const value = (n / 2) * (2 * a + (n - 1) * d);
  const resultLatex = `S_{${n}} = ${fmt(value)}`;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `AP sum of ${n} terms`,
      steps: [
        { latex: 'S_n = \\frac{n}{2}\\left(2a + (n-1)d\\right)', note: 'formula' },
        { latex: `S_{${n}} = \\frac{${n}}{2}\\left(2\\cdot ${fmt(a)} + (${n}-1)\\cdot ${fmt(d)}\\right)`, note: 'substitution' },
      ],
      resultLatex,
    },
  };
}

function gpTerm(rest: string): HigherResult {
  const f = fields(rest);
  const { a, r, n } = f;
  if (a === undefined || r === undefined || n === undefined || !Number.isInteger(n) || n < 1) {
    return { ok: false, error: 'GP term needs a, r and a positive whole n' };
  }
  const value = a * r ** (n - 1);
  const resultLatex = `t_{${n}} = ${fmt(value)}`;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `GP term ${n}`,
      steps: [
        { latex: 't_n = a r^{n-1}', note: 'formula' },
        { latex: `t_{${n}} = ${fmt(a)}\\cdot ${fmt(r)}^{${n}-1}`, note: 'substitution' },
      ],
      resultLatex,
    },
  };
}

function gpSum(rest: string): HigherResult {
  const f = fields(rest);
  const { a, r, n } = f;
  if (a === undefined || r === undefined || n === undefined || !Number.isInteger(n) || n < 1) {
    return { ok: false, error: 'GP sum needs a, r and a positive whole n' };
  }
  const value = r === 1 ? n * a : (a * (r ** n - 1)) / (r - 1);
  const resultLatex = `S_{${n}} = ${fmt(value)}`;
  const formula = r === 1 ? 'S_n = na' : 'S_n = \\frac{a(r^n - 1)}{r - 1}';
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `GP sum of ${n} terms`,
      steps: [
        { latex: formula, note: 'formula' },
        { latex: r === 1 ? `S_{${n}} = ${n}\\cdot ${fmt(a)}` : `S_{${n}} = \\frac{${fmt(a)}(${fmt(r)}^{${n}}-1)}{${fmt(r)}-1}`, note: 'substitution' },
      ],
      resultLatex,
    },
  };
}

function gpInfinite(rest: string): HigherResult {
  const f = fields(rest);
  const { a, r } = f;
  if (a === undefined || r === undefined) {
    return { ok: false, error: 'an infinite GP needs a and r' };
  }
  if (Math.abs(r) >= 1) {
    return {
      ok: true,
      outcome: {
        op: 'higher',
        title: 'Infinite GP sum',
        steps: [
          { latex: 'S_{\\infty} = \\frac{a}{1-r}', note: 'formula, only when |r| < 1' },
          { latex: `|r| = ${fmt(Math.abs(r))} \\ge 1`, note: 'the terms do not shrink to zero' },
        ],
        resultLatex: '\\text{অসীমে বিচ্যুত · diverges}',
      },
    };
  }
  const value = a / (1 - r);
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: 'Infinite GP sum',
      steps: [
        { latex: 'S_{\\infty} = \\frac{a}{1-r}', note: 'formula' },
        { latex: `S_{\\infty} = \\frac{${fmt(a)}}{1 - ${fmt(r)}}`, note: 'substitution' },
      ],
      resultLatex: `S_{\\infty} = ${fmt(value)}`,
    },
  };
}

function npr(rest: string): HigherResult {
  const [nRaw, rRaw] = rest.split(':');
  const n = Number(nRaw);
  const r = Number(rRaw);
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n || n > 20) {
    return { ok: false, error: 'nPr needs whole 0 ≤ r ≤ n ≤ 20' };
  }
  let value = 1;
  for (let i = 0; i < r; i += 1) value *= n - i;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `nPr ${n} ${r}`,
      steps: [
        { latex: `{}_${n}P_{${r}} = \\frac{${n}!}{(${n}-${r})!}`, note: 'formula' },
        { latex: `= ${value}`, note: 'product' },
      ],
      resultLatex: `{}_${n}P_{${r}} = ${value}`,
    },
  };
}

function ncr(rest: string): HigherResult {
  const [nRaw, rRaw] = rest.split(':');
  const n = Number(nRaw);
  const r = Number(rRaw);
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n || n > 20) {
    return { ok: false, error: 'nCr needs whole 0 ≤ r ≤ n ≤ 20' };
  }
  let value = 1;
  for (let i = 0; i < r; i += 1) value = (value * (n - i)) / (i + 1);
  value = Math.round(value);
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: `nCr ${n} ${r}`,
      steps: [
        { latex: `{}_${n}C_{${r}} = \\frac{${n}!}{${r}!(${n}-${r})!}`, note: 'formula' },
        { latex: `= ${value}`, note: 'value' },
      ],
      resultLatex: `{}_${n}C_{${r}} = ${value}`,
    },
  };
}

function probability(rest: string): HigherResult {
  const [favRaw, totalRaw] = rest.split(':');
  const fav = Number(favRaw);
  const total = Number(totalRaw);
  if (!Number.isInteger(fav) || !Number.isInteger(total) || total <= 0 || fav < 0 || fav > total) {
    return { ok: false, error: 'probability needs whole 0 ≤ favourable ≤ total' };
  }
  const g = gcd(fav, total);
  const f = fav / g;
  const t = total / g;
  const fraction = t === 1 ? String(f) : `\\frac{${f}}{${t}}`;
  const resultLatex = `P = ${fraction} = ${fmt(fav / total)}`;
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: 'probability',
      steps: [
        { latex: 'P = \\frac{\\text{favourable}}{\\text{total}}', note: 'formula' },
        { latex: `P = \\frac{${fav}}{${total}}`, note: 'substitution' },
      ],
      resultLatex,
    },
  };
}


/**
 * The area of a triangle from its three sides (Heron) or from two sides and the angle between them (ADR-161). This is a
 * measurement answer, so a value that is not exact is written with `\approx` and four decimals — the physics pack's
 * convention — while an exact one stays exact (`6, 8, 10` → `A = 24`, never `24.0000`).
 */
function triangle(rest: string): HigherResult {
  const numbers = rest.split(':').map(Number);
  if (numbers.length !== 3 || numbers.some((value) => !Number.isFinite(value))) {
    return { ok: false, error: 'the triangle needs three measurements' };
  }
  const [a, b, c] = numbers;
  if (a <= 0 || b <= 0 || c <= 0 || a + b <= c || a + c <= b || b + c <= a) {
    return { ok: false, error: 'these three sides do not make a triangle' };
  }
  const semi = (a + b + c) / 2;
  const area = Math.sqrt(semi * (semi - a) * (semi - b) * (semi - c));
  const resultLatex = approx(`${fmt(area)}`, area);
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: 'ত্রিভুজের ক্ষেত্রফল · area of a triangle (Heron)',
      steps: [
        { latex: 's = \\frac{a + b + c}{2}', note: 'formula' },
        { latex: `s = \\frac{${fmt(a)} + ${fmt(b)} + ${fmt(c)}}{2} = ${fmt(semi)}`, note: 'substitution' },
        { latex: 'A = \\sqrt{s(s-a)(s-b)(s-c)}', note: 'formula' },
        {
          latex: `A = \\sqrt{${fmt(semi)} \\cdot ${fmt(semi - a)} \\cdot ${fmt(semi - b)} \\cdot ${fmt(semi - c)}}`,
          note: 'substitution',
        },
        { latex: resultLatex, note: 'value' },
      ],
      resultLatex,
    },
  };
}

/** `¹⁄₂·a·b·sin C` in degrees, with a standard angle kept exact when its sine has a surd (`5, 60, 4` → `5√3`). */
function triangleSas(rest: string): HigherResult {
  const [first, angle, second] = rest.split(':').map(Number);
  if (![first, angle, second].every(Number.isFinite) || first <= 0 || second <= 0 || angle <= 0 || angle >= 180) {
    return { ok: false, error: 'a SAS triangle needs two positive sides and an angle between 0 and 180' };
  }
  // sin of the standard angles as an exact multiple of a root: [coefficient, radicand or 0]
  const sines: Record<number, [number, number]> = {
    30: [0.5, 0],
    150: [0.5, 0],
    45: [0.5, 2],
    135: [0.5, 2],
    60: [0.5, 3],
    120: [0.5, 3],
    90: [1, 0],
  };
  const half = 0.5 * first * second;
  const entry = sines[angle];
  let resultLatex: string;
  if (entry) {
    const coefficient = half * entry[0];
    resultLatex = entry[1] === 0 ? `A = ${fmt(coefficient)}` : `A = ${surd(coefficient, entry[1])}`;
  } else {
    resultLatex = approx(fmt(half * Math.sin((angle * Math.PI) / 180)), half * Math.sin((angle * Math.PI) / 180));
  }
  return {
    ok: true,
    outcome: {
      op: 'higher',
      title: 'ত্রিভুজের ক্ষেত্রফল · area of a triangle (SAS)',
      steps: [
        { latex: 'A = \\frac{1}{2}ab\\sin C', note: 'formula' },
        {
          latex: `A = \\frac{1}{2} \\cdot ${fmt(first)} \\cdot ${fmt(second)} \\cdot \\sin ${fmt(angle)}° = ${resultLatex.slice(4)}`,
          note: 'substitution',
        },
        { latex: resultLatex, note: 'value' },
      ],
      resultLatex,
    },
  };
}

/** `k√n` with a coefficient of 1 written bare, and a sign that does not run into the root. */
function surd(coefficient: number, radicand: number): string {
  if (Math.abs(coefficient) < 1e-12) return '0';
  const root = `\\sqrt{${radicand}}`;
  if (Math.abs(coefficient - 1) < 1e-12) return root;
  if (Math.abs(coefficient + 1) < 1e-12) return `-${root}`;
  return `${fmt(coefficient)}${root}`;
}

/** An exact value when it is one, otherwise `\approx` to four decimals. */
function approx(exactText: string, value: number): string {
  if (Math.abs(value - Math.round(value)) < 1e-9) return `A = ${Math.round(value)}`;
  const [whole, decimals] = exactText.split('.');
  if (!decimals && whole !== '0') return `A = ${whole}`;
  return `A \\approx ${value.toFixed(4)}`;
}

/** `trig:sin:30`, `log:10:100`, `ap-term:a=2,d=3,n=10`, `ncr:5:2`, `prob:3:10`, ... */
export function higherMath(spec: string): HigherResult {
  const split = spec.indexOf(':');
  if (split < 0) return { ok: false, error: 'the higher-maths command is missing its arguments' };
  const kind = spec.slice(0, split);
  const rest = spec.slice(split + 1);
  switch (kind) {
    case 'trig':
      return trig(rest);
    case 'log':
      return log(rest);
    case 'ap-term':
      return apTerm(rest);
    case 'ap-general':
      return apGeneral(rest);
    case 'ap-sum':
      return apSum(rest);
    case 'gp-term':
      return gpTerm(rest);
    case 'gp-sum':
      return gpSum(rest);
    case 'gp-inf':
      return gpInfinite(rest);
    case 'npr':
      return npr(rest);
    case 'ncr':
      return ncr(rest);
    case 'prob':
      return probability(rest);
    case 'tri3':
      return triangle(rest);
    case 'tri2':
      return triangleSas(rest);
    default:
      return { ok: false, error: `unknown higher-maths operation: ${kind}` };
  }
}
