import { Frac, parseDecimal } from './fraction';
import { add, mul, polyFrom, pow, scale, sub, type Poly } from './poly';

export class MathError extends Error {}

const SUPERSCRIPTS: Record<string, number> = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };

/** Normalises typographic variants and Bengali digits so one grammar handles them all. */
export function normalizeMathInput(src: string): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  let out = '';
  for (const ch of src) {
    const idx = bn.indexOf(ch);
    if (idx >= 0) out += String(idx);
    else if (ch === '×' || ch === '·') out += '*';
    else if (ch === '÷') out += '/';
    else if (ch === '−' || ch === '–') out += '-';
    else out += ch;
  }
  return out.replace(/[\u0964,]/g, ' ').trim();
}

type Token =
  | { t: 'num'; v: string }
  | { t: 'var'; v: string }
  | { t: 'op'; v: '+' | '-' | '*' | '/' | '^' | '(' | ')' | '=' };

function tokenize(src: string): Token[] {
  const s = src.replace(/\s+/g, '');
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < s.length && /[0-9.]/.test(s[i])) num += s[i++];
      out.push({ t: 'num', v: num });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let name = '';
      while (i < s.length && /[a-zA-Z]/.test(s[i])) name += s[i++];
      // single-letter variables only; longer words are reported as unsupported later
      for (const letter of name) out.push({ t: 'var', v: letter.toLowerCase() });
      continue;
    }
    if (SUPERSCRIPTS[ch] !== undefined) {
      let exp = '';
      while (i < s.length && SUPERSCRIPTS[s[i]] !== undefined) exp += String(SUPERSCRIPTS[s[i]]);
      i += exp.length;
      if (exp.length === 0) exp = String(SUPERSCRIPTS[ch]);
      out.push({ t: 'op', v: '^' });
      out.push({ t: 'num', v: exp });
      continue;
    }
    if ('+-*/^()='.includes(ch)) {
      out.push({ t: 'op', v: ch as '+' });
      i++;
      continue;
    }
    throw new MathError(`unexpected character "${ch}"`);
  }
  return out;
}

class Parser {
  private pos = 0;
  /** the single unknown the expression uses; 'x' when it uses none */
  letter = 'x';
  private seen = new Set<string>();
  constructor(private readonly toks: Token[]) {}

  private peek(): Token | undefined {
    return this.toks[this.pos];
  }
  private eat(value: string): boolean {
    const t = this.peek();
    if (t && t.t === 'op' && t.v === value) {
      this.pos++;
      return true;
    }
    return false;
  }

  atEnd(): boolean {
    return this.pos >= this.toks.length;
  }

  parseExpression(): Poly {
    let acc = this.parseTerm();
    for (;;) {
      if (this.eat('+')) acc = add(acc, this.parseTerm());
      else if (this.eat('-')) acc = sub(acc, this.parseTerm());
      else break;
    }
    return acc;
  }

  private startsAtom(): boolean {
    const t = this.peek();
    if (!t) return false;
    return t.t === 'num' || t.t === 'var' || (t.t === 'op' && t.v === '(');
  }

  private parseTerm(): Poly {
    let acc = this.parseUnary();
    for (;;) {
      if (this.eat('*')) {
        acc = mul(acc, this.parseUnary());
      } else if (this.eat('/')) {
        const divisor = this.parseUnary();
        if (divisor.length !== 1) throw new MathError('division by a variable expression is not supported in this build');
        acc = scale(acc, Frac.ONE.div(divisor[0]));
      } else if (this.startsAtom()) {
        acc = mul(acc, this.parseUnary()); // implicit multiplication: 2x, 3(x+1)
      } else {
        break;
      }
    }
    return acc;
  }

  private parseUnary(): Poly {
    if (this.eat('-')) return scale(this.parseUnary(), new Frac(-1));
    if (this.eat('+')) return this.parseUnary();
    return this.parsePower();
  }

  private parsePower(): Poly {
    const base = this.parseAtom();
    if (this.eat('^')) {
      const expPoly = this.parseUnary();
      if (expPoly.length !== 1 || !expPoly[0].isInteger()) {
        throw new MathError('only constant integer exponents are supported in this build');
      }
      const k = Number(expPoly[0].n);
      if (k < 0 || k > 12) throw new MathError('exponent out of supported range (0..12)');
      return pow(base, k);
    }
    return base;
  }

  private parseAtom(): Poly {
    const t = this.peek();
    if (!t) throw new MathError('unexpected end of expression');
    if (t.t === 'num') {
      this.pos++;
      return [parseDecimal(t.v)];
    }
    if (t.t === 'var') {
      this.pos++;
      this.seen.add(t.v);
      if (this.seen.size > 1) {
        throw new MathError(`one variable at a time (found ${[...this.seen].join(', ')})`);
      }
      this.letter = t.v;
      return polyFrom([Frac.ZERO, Frac.ONE]);
    }
    if (t.t === 'op' && t.v === '(') {
      this.pos++;
      const inner = this.parseExpression();
      if (!this.eat(')')) throw new MathError('missing closing parenthesis');
      return inner;
    }
    const tok = t as Extract<Token, { t: 'op' }>;
    throw new MathError(`unexpected token "${tok.v}"`);
  }
}

/** The letters of an expression that name an unknown: a function name (`sqrt`, `sin`, …) is not one. */
const FUNCTION_WORDS = ['sqrt', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'exp'];
export function lettersOf(src: string): string[] {
  let rest = src.toLowerCase();
  for (const word of FUNCTION_WORDS) rest = rest.split(word).join(' ');
  return new Set(rest.match(/[a-z]/g) ?? []).size === 0 ? [] : [...new Set(rest.match(/[a-z]/g) ?? [])];
}

/** The unknown used by an expression or equation; 'x' when there is none. */
export function variableOf(src: string): string {
  const letters = new Set(lettersOf(normalizeMathInput(src)));
  if (letters.size === 0) return 'x';
  return [...letters][0];
}

export function parseExpressionWithVar(src: string): { poly: Poly; v: string } {
  const toks = tokenize(normalizeMathInput(src));
  if (toks.length === 0) throw new MathError('empty expression');
  if (toks.some((t) => t.t === 'op' && t.v === '=')) throw new MathError('this is an equation, not an expression');
  const p = new Parser(toks);
  const poly = p.parseExpression();
  if (!p.atEnd()) throw new MathError('unexpected trailing input');
  return { poly, v: p.letter };
}

export function parseExpression(src: string): Poly {
  return parseExpressionWithVar(src).poly;
}

export function parseEquationWithVar(src: string): { lhs: Poly; rhs: Poly; v: string } {
  // an equation with a function in it is not a polynomial: saying so is better than reporting the letters of "sin" as
  // unknown variables (`found s, i`), and the caller can escalate to the maths service (ADR-158)
  const normalised = normalizeMathInput(src);
  if (FUNCTION_WORDS.some((word) => new RegExp(`(^|[^a-z])${word}\\s*[(a-z0-9]`).test(normalised.toLowerCase()))) {
    throw new MathError('this equation needs the maths service');
  }
  const parts = normalised.split('=');
  if (parts.length !== 2) throw new MathError('an equation needs exactly one "="');
  const [l, r] = parts;
  if (!l.trim() || !r.trim()) throw new MathError('both sides of the equation are required');
  // both sides must be read as the same unknown; "y = 3x + 1" silently became "y = 3y + 1" when each
  // side picked its own letter, so the letter count is decided from the whole equation first — and the letters of a
  // function name are not unknowns, which is why `sqrt(x+3) = x-3` used to complain about "s, q, r, t"
  const letters = new Set(lettersOf(normalizeMathInput(src)));
  if (letters.size > 1) throw new MathError(`one variable at a time (found ${[...letters].join(', ')})`);
  const v = [...letters][0] ?? 'x';
  const left = parseExpressionWithVar(l);
  const right = parseExpressionWithVar(r);
  return { lhs: left.poly, rhs: right.poly, v };
}

export function parseEquation(src: string): { lhs: Poly; rhs: Poly } {
  const { lhs, rhs } = parseEquationWithVar(src);
  return { lhs, rhs };
}
