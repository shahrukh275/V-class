/**
 * Render a dictated line as LaTeX when it is arithmetic/algebra, so a teacher can speak the whole
 * line ("= 2*3/(2+3)") and the board writes it as mathematics instead of prose. Returns null for
 * prose (Bengali words, commas, punctuation), and the caller keeps those as text.
 */
type Node =
  | { t: 'num'; v: string }
  | { t: 'id'; v: string }
  | { t: 'paren'; e: Node }
  | { t: 'neg'; e: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^' | 'implicit'; l: Node; r: Node };

const isNum = (t: string): boolean => /^[0-9]+(\.[0-9]+)?$/.test(t);
const isId = (t: string): boolean => /^[A-Za-z]+$/.test(t);

function tokenize(src: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j += 1;
      out.push(src.slice(i, j));
      i = j;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z]/.test(src[j])) j += 1;
      out.push(src.slice(i, j));
      i = j;
      continue;
    }
    if ('+-*/^()='.includes(ch)) {
      out.push(ch);
      i += 1;
      continue;
    }
    return null;
  }
  return out;
}

function parseSide(tokens: string[]): Node | null {
  let i = 0;
  const tok = (): string | undefined => tokens[i];
  const next = (): string => tokens[i++];

  function expr(): Node | null {
    let left = term();
    if (!left) return null;
    while (tok() === '+' || tok() === '-') {
      const op = next() as '+' | '-';
      const right = term();
      if (!right) return null;
      left = { t: 'bin', op, l: left, r: right };
    }
    return left;
  }

  function term(): Node | null {
    let left = unary();
    if (!left) return null;
    for (;;) {
      const t = tok();
      if (t === '*' || t === '/') {
        next();
        const right = unary();
        if (!right) return null;
        left = { t: 'bin', op: t, l: left, r: right };
      } else if (t !== undefined && (isNum(t) || isId(t) || t === '(')) {
        const right = unary();
        if (!right) return null;
        left = { t: 'bin', op: 'implicit', l: left, r: right };
      } else break;
    }
    return left;
  }

  function unary(): Node | null {
    if (tok() === '-') {
      next();
      const e = unary();
      return e && { t: 'neg', e };
    }
    return power();
  }

  function power(): Node | null {
    const base = primary();
    if (!base) return null;
    if (tok() === '^') {
      next();
      const exp = unary();
      return exp && { t: 'bin', op: '^', l: base, r: exp };
    }
    return base;
  }

  function primary(): Node | null {
    const t = tok();
    if (t === undefined) return null;
    if (isNum(t) || isId(t)) {
      next();
      return { t: isNum(t) ? 'num' : 'id', v: t };
    }
    if (t === '(') {
      next();
      const e = expr();
      if (!e || tok() !== ')') return null;
      next();
      return { t: 'paren', e };
    }
    return null;
  }

  const node = expr();
  return node && i === tokens.length ? node : null;
}

function render(n: Node, bare = false): string {
  switch (n.t) {
    case 'num':
    case 'id':
      return n.v;
    case 'paren':
      return bare ? render(n.e) : `\\left(${render(n.e)}\\right)`;
    case 'neg':
      return `-${render(n.e, n.e.t === 'paren')}`;
    case 'bin':
      switch (n.op) {
        case '+':
          return `${render(n.l)} + ${render(n.r)}`;
        case '-':
          return `${render(n.l)} - ${render(n.r)}`;
        case '*':
          return `${render(n.l)} \\cdot ${render(n.r)}`;
        case 'implicit':
          return `${render(n.l)}${render(n.r)}`;
        case '/':
          return `\\frac{${render(n.l, n.l.t === 'paren')}}{${render(n.r, n.r.t === 'paren')}}`;
        default:
          return `${render(n.l)}^{${render(n.r)}}`;
      }
  }
}

export function spokenMathToLatex(raw: string): string | null {
  const src = raw.trim();
  if (!src || (src.match(/=/g) ?? []).length > 1) return null;
  const [lhs, rhs] = src.includes('=') ? src.split('=') : [null, src];
  const lt = lhs !== null && lhs.trim() ? tokenize(lhs) : [];
  const rt = tokenize(rhs);
  if (!rt || rt.length === 0) return null;
  const right = parseSide(rt);
  if (!right) return null;
  if (lhs === null) return render(right);
  if (!lhs.trim()) return `= ${render(right)}`;
  if (!lt || lt.length === 0) return null;
  const left = parseSide(lt);
  return left ? `${render(left)} = ${render(right)}` : null;
}
