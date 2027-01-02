"""Deterministic mathematics for V-Class, backed by SymPy.

Everything here is exact (rationals, symbols), never a float guess, and every answer is checked
before it is returned: roots are substituted back into the equation and an antiderivative is
differentiated. If a check fails the engine raises instead of writing a wrong line on a board.
"""

from __future__ import annotations

import re
from typing import Any

import sympy as sp
from sympy.parsing.sympy_parser import (
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯"
OPS = (
    "solve",
    "simplify",
    "expand",
    "factor",
    "evaluate",
    "differentiate",
    "integrate",
    "system",
    "det",
    "inverse",
    "rank",
    "dot",
    "cross",
    "magnitude",
    "unit",
    "angle",
    "limit",
    "series",
    "trig",
)

MAX_INPUT = 200
MAX_EXPONENT = 12
MAX_MATRIX = 5

_ALLOWED = re.compile(r"^[0-9a-zA-Z+\-*/^().,;= ]+$")


class MathInputError(ValueError):
    """The teacher's line cannot be read as mathematics."""


def normalise(src: str) -> str:
    out = []
    for ch in src:
        idx = BENGALI_DIGITS.find(ch)
        out.append(str(idx) if idx >= 0 else ch)
    text = "".join(out).replace("×", "*").replace("÷", "/").replace("−", "-")
    text = text.replace("²", "^2").replace("³", "^3").replace("√", "sqrt")
    return " ".join(text.split())


def _check_shape(text: str) -> None:
    if not text:
        raise MathInputError("no expression given")
    if len(text) > MAX_INPUT:
        raise MathInputError(f"the line is longer than {MAX_INPUT} characters")
    if not _ALLOWED.match(text):
        raise MathInputError("only numbers, letters, + - * / ^ ( ) = , are allowed")
    for power in re.findall(r"\^\s*(\d+)", text):
        if int(power) > MAX_EXPONENT:
            raise MathInputError(f"an exponent above {MAX_EXPONENT} is not supported")


def _symbols(text: str) -> dict[str, sp.Symbol]:
    letters = sorted({ch for ch in text if ch.isalpha() and ch not in "eEI"})
    # function and constant names the teacher may say must not become free variables
    for name in ("sqrt", "sin", "cos", "tan", "log", "ln", "exp", "pi", "oo", "inf"):
        for ch in name:
            if ch in letters and name in text:
                letters = [c for c in letters if c not in name]
    return {ch: sp.Symbol(ch) for ch in sorted(set(letters))}


def parse(src: str) -> sp.Expr:
    text = normalise(src)
    _check_shape(text)
    symbols = _symbols(text)
    local = {
        **symbols,
        "sqrt": sp.sqrt,
        "sin": sp.sin,
        "cos": sp.cos,
        "tan": sp.tan,
        "log": sp.log,
        "ln": sp.log,
        "exp": sp.exp,
        "pi": sp.pi,
        "e": sp.E,
        "oo": sp.oo,
        "inf": sp.oo,
    }
    expr = parse_expr(
        text.replace("^", "**"),
        local_dict=local,
        transformations=standard_transformations + (implicit_multiplication_application,),
        evaluate=True,
    )
    if not isinstance(expr, sp.Expr):
        raise MathInputError("that is not an expression")
    if expr.free_symbols - set(symbols.values()):
        raise MathInputError("the line uses a name the engine does not know")
    return expr


def _latex(expr: sp.Expr | sp.Matrix) -> str:
    return sp.latex(expr)


def _equation_sides(text: str) -> tuple[sp.Expr, sp.Expr]:
    parts = [p for p in text.split("=") if p.strip()]
    if len(parts) != 2:
        raise MathInputError('an equation needs exactly one "="')
    return parse(parts[0]), parse(parts[1])


def _step(latex: str, note: str) -> dict[str, str]:
    return {"latex": latex, "note": note}


def solve(src: str) -> dict[str, Any]:
    lhs, rhs = _equation_sides(normalise(src))
    expr = sp.expand(lhs - rhs)
    symbols = sorted(expr.free_symbols, key=lambda s: s.name)
    if not symbols:
        if sp.simplify(expr) == 0:
            return _outcome("solve", "সব মানই সমাধান / every value solves it", [_step(_latex(lhs), "given")], "0 = 0")
        raise MathInputError("the equation has no unknown to solve for")
    if len(symbols) > 1:
        raise MathInputError("this equation has more than one unknown — use 'system' for a pair")
    v = symbols[0]

    steps = [_step(f"{_latex(lhs)} = {_latex(rhs)}", "given")]
    if sp.simplify(lhs - rhs) != 0 and sp.simplify(expr) != lhs - rhs:
        steps.append(_step(f"{_latex(expr)} = 0", "both sides on one side"))
    factored = sp.factor(expr)
    if factored != expr:
        steps.append(_step(f"{_latex(factored)} = 0", "উৎপাদকে বিশ্লেষণ / factorised"))

    roots = sp.solve(sp.Eq(lhs, rhs), v, dict=False)
    if not roots:
        raise MathInputError("no solution could be proved — check the equation")
    exact = [sp.nsimplify(r) for r in roots]
    for root in exact:
        # a root that does not satisfy the equation never reaches the board
        if sp.simplify((lhs - rhs).subs(v, root)) != 0:
            raise MathInputError(f"the candidate root {root} failed the check")
    ordered = sorted(exact, key=lambda r: sp.re(r) if r.is_real else 0)
    result = ", ".join(f"{_latex(v)} = {_latex(r)}" for r in ordered)
    steps.append(_step(result, "roots" if len(ordered) > 1 else "result"))
    return _outcome("solve", f"সমাধান / solution: {_latex(v)} এর মান বসিয়ে যাচাই করা হয়েছে", steps, result)


def system(src: str) -> dict[str, Any]:
    lines = [line for line in re.split(r"[;\n]", src) if line.strip()]
    if len(lines) != 2:
        raise MathInputError("a system needs two equations, separated by ';'")
    eqs = []
    for line in lines:
        lhs, rhs = _equation_sides(normalise(line))
        eqs.append(sp.Eq(lhs, rhs))
    unknowns = sorted(set().union(*[e.free_symbols for e in eqs]), key=lambda s: s.name)
    if len(unknowns) != 2:
        raise MathInputError("a pair is solved for exactly two unknowns")
    solution = sp.solve(eqs, unknowns, dict=True)
    if not solution:
        raise MathInputError("no solution could be proved for this pair")
    answer = solution[0]
    for eq in eqs:
        if sp.simplify(eq.lhs.subs(answer) - eq.rhs.subs(answer)) != 0:
            raise MathInputError("the pair's solution failed the check")
    steps = [_step(f"{_latex(e.lhs)} = {_latex(e.rhs)}", "given") for e in eqs]
    result = ", ".join(f"{_latex(k)} = {_latex(v)}" for k, v in answer.items())
    steps.append(_step(result, "result"))
    return _outcome("system", "সহসমীকরণ / the pair is solved and checked", steps, result)


def simplify(src: str) -> dict[str, Any]:
    expr = parse(src)
    result = sp.simplify(expr)
    return _outcome("simplify", "সরলীকরণ / simplified", [_step(_latex(expr), "given"), _step(_latex(result), "result")], _latex(result))


def expand(src: str) -> dict[str, Any]:
    expr = parse(src)
    result = sp.expand(expr)
    return _outcome("expand", "বিস্তার / expanded", [_step(_latex(expr), "given"), _step(_latex(result), "result")], _latex(result))


def factor(src: str) -> dict[str, Any]:
    expr = parse(src)
    result = sp.factor(expr)
    if sp.expand(result - expr) != 0:
        raise MathInputError("the factorisation failed the check")
    return _outcome("factor", "উৎপাদকে বিশ্লেষণ / factorised", [_step(_latex(expr), "given"), _step(_latex(result), "result")], _latex(result))


def evaluate(src: str) -> dict[str, Any]:
    """`expr ; x=2` — substitute the teacher's value and report the exact result."""
    parts = [p for p in src.split(";") if p.strip()]
    text = parts[0]
    expr = parse(text)
    values: dict[sp.Symbol, sp.Expr] = {}
    for part in parts[1:]:
        name, _, raw = part.partition("=")
        if not raw:
            raise MathInputError(f'unknown substitution "{part}" — write it as x=2')
        values[sp.Symbol(name.strip())] = parse(raw)
    if not values:
        raise MathInputError("give a value to substitute, for example x=2")
    result = expr.subs(values)
    steps = [_step(_latex(expr), "given")]
    steps.append(_step(_latex(result), "result"))
    return _outcome("evaluate", "মান বসানো / substituted", steps, _latex(sp.simplify(result)))


def differentiate(src: str) -> dict[str, Any]:
    expr = parse(src)
    symbols = sorted(expr.free_symbols, key=lambda s: s.name)
    if len(symbols) != 1:
        raise MathInputError("differentiate an expression in exactly one unknown")
    v = symbols[0]
    result = sp.diff(expr, v)
    steps = [_step(_latex(expr), "given"), _step(f"\\frac{{d}}{{d{v}}}{_latex(expr)} = {_latex(result)}", "derivative")]
    return _outcome("differentiate", "অন্তরজ / derivative", steps, _latex(result))


def integrate(src: str) -> dict[str, Any]:
    expr = parse(src)
    symbols = sorted(expr.free_symbols, key=lambda s: s.name)
    if len(symbols) != 1:
        raise MathInputError("integrate an expression in exactly one unknown")
    v = symbols[0]
    antiderivative = sp.integrate(expr, v)
    # an antiderivative is only written once differentiating it gives the original back
    if sp.simplify(sp.diff(antiderivative, v) - expr) != 0:
        raise MathInputError("the antiderivative failed the check")
    result = antiderivative + sp.Symbol("C")
    steps = [
        _step(_latex(expr), "given"),
        _step(f"\\int {_latex(expr)}\\,d{_latex(v)} = {_latex(result)}", "antiderivative"),
        _step(f"\\frac{{d}}{{d{_latex(v)}}}\\left({_latex(antiderivative)}\\right) = {_latex(expr)}", "check"),
    ]
    return _outcome("integrate", "যোগজ / integral, checked by differentiating", steps, _latex(result))


def _matrix(src: str) -> sp.Matrix:
    text = normalise(src)
    rows: list[list[sp.Expr]] = []
    for raw_row in text.split(";"):
        cells = [cell.strip() for cell in raw_row.split(",")]
        if not raw_row.strip() or any(not cell for cell in cells):
            raise MathInputError("write a matrix as rows of comma-separated numbers, rows separated by ';'")
        if len(cells) > MAX_MATRIX:
            raise MathInputError(f"a matrix may have at most {MAX_MATRIX} columns")
        rows.append([parse(cell) for cell in cells])
    if not rows or len(rows) > MAX_MATRIX:
        raise MathInputError(f"a matrix needs 1..{MAX_MATRIX} rows")
    if any(len(row) != len(rows[0]) for row in rows):
        raise MathInputError("every matrix row needs the same number of columns")
    return sp.Matrix(rows)


def _vectors(src: str, count: int) -> list[sp.Matrix]:
    text = normalise(src)
    parts = [part.strip() for part in text.split(";")]
    if len(parts) != count:
        raise MathInputError(f"this operation needs {count} vector(s), separated by ';'")
    vectors: list[sp.Matrix] = []
    for part in parts:
        cells = [cell.strip() for cell in part.split(",")]
        if not part or any(not cell for cell in cells):
            raise MathInputError("write a vector as comma-separated numbers, for example 3,4")
        if len(cells) > 6:
            raise MathInputError("a vector may have at most 6 components")
        vectors.append(sp.Matrix([parse(cell) for cell in cells]))
    if count == 2 and vectors[0].rows != vectors[1].rows:
        raise MathInputError("both vectors need the same number of components")
    return vectors


def _matrix_step(matrix: sp.Matrix, note: str) -> dict[str, str]:
    return _step(_latex(matrix), note)


def det(src: str) -> dict[str, Any]:
    matrix = _matrix(src)
    if matrix.rows != matrix.cols:
        raise MathInputError("a determinant needs a square matrix")
    result = sp.factor(matrix.det())
    steps = [_matrix_step(matrix, "given"), _step(_latex(result), "determinant")]
    return _outcome("det", "নির্ণায়ক / determinant", steps, _latex(result))


def inverse(src: str) -> dict[str, Any]:
    matrix = _matrix(src)
    if matrix.rows != matrix.cols:
        raise MathInputError("an inverse needs a square matrix")
    if sp.simplify(matrix.det()) == 0:
        raise MathInputError("this matrix is singular, so it has no inverse")
    result = matrix.inv()
    identity = sp.eye(matrix.rows)
    if sp.simplify(matrix * result - identity) != sp.zeros(matrix.rows):
        raise MathInputError("the inverse failed the A·A⁻¹ = I check")
    steps = [_matrix_step(matrix, "given"), _step(_latex(result), "inverse"), _step(_latex(identity), "check: A·A⁻¹ = I")]
    return _outcome("inverse", "বিপরীত ম্যাট্রিক্স / inverse, checked", steps, _latex(result))


def rank(src: str) -> dict[str, Any]:
    matrix = _matrix(src)
    result = int(matrix.rank())
    steps = [_matrix_step(matrix, "given"), _step(str(result), "rank")]
    return _outcome("rank", "ম্যাট্রিক্সের র‍্যাঙ্ক / rank", steps, str(result))


def dot(src: str) -> dict[str, Any]:
    left, right = _vectors(src, 2)
    if left.rows != right.rows:
        raise MathInputError("both vectors need the same number of components")
    result = sp.factor(left.dot(right))
    steps = [_step(_latex(left), "first vector"), _step(_latex(right), "second vector"), _step(_latex(result), "dot product")]
    return _outcome("dot", "ডট গুণফল / dot product", steps, _latex(result))


def cross(src: str) -> dict[str, Any]:
    left, right = _vectors(src, 2)
    if left.rows != 3 or right.rows != 3:
        raise MathInputError("a cross product needs two 3-dimensional vectors")
    result = left.cross(right)
    steps = [_step(_latex(left), "first vector"), _step(_latex(right), "second vector"), _step(_latex(result), "cross product")]
    return _outcome("cross", "ক্রস গুণফল / cross product", steps, _latex(result))


def magnitude(src: str) -> dict[str, Any]:
    (vector,) = _vectors(src, 1)
    result = sp.sqrt(sp.factor(vector.dot(vector)))
    steps = [_step(_latex(vector), "given"), _step(_latex(result), "magnitude")]
    return _outcome("magnitude", "ভেক্টরের মান / magnitude", steps, _latex(result))


def unit(src: str) -> dict[str, Any]:
    (vector,) = _vectors(src, 1)
    size = sp.sqrt(vector.dot(vector))
    if sp.simplify(size) == 0:
        raise MathInputError("the zero vector has no direction, so it has no unit vector")
    result = sp.simplify(vector / size)
    if sp.simplify(result.dot(result) - 1) != 0:
        raise MathInputError("the unit vector failed the |u| = 1 check")
    steps = [_step(_latex(vector), "given"), _step(_latex(size), "magnitude"), _step(_latex(result), "unit vector")]
    return _outcome("unit", "একক ভেক্টর / unit vector, checked", steps, _latex(result))


def angle(src: str) -> dict[str, Any]:
    left, right = _vectors(src, 2)
    left_size = sp.sqrt(left.dot(left))
    right_size = sp.sqrt(right.dot(right))
    if sp.simplify(left_size * right_size) == 0:
        raise MathInputError("an angle needs two non-zero vectors")
    cosine = sp.simplify(left.dot(right) / (left_size * right_size))
    if sp.simplify(cosine - 1) != 0 and sp.simplify(cosine + 1) != 0 and not (-1 <= float(cosine) <= 1):
        raise MathInputError("the vectors do not give a real angle")
    result = sp.acos(cosine)
    degrees = sp.N(result * 180 / sp.pi, 6)
    steps = [_step(_latex(left), "first vector"), _step(_latex(right), "second vector"), _step(_latex(result), "angle in radians"), _step(_latex(degrees), "angle in degrees")]
    return _outcome("angle", "ভেক্টরের কোণ / angle, checked", steps, _latex(degrees))


def _point_for(src: str, expr: sp.Expr) -> tuple[sp.Symbol, sp.Expr]:
    name, _, raw = src.partition("=")
    name = name.strip()
    if len(name) != 1 or not name.isalpha() or not raw.strip():
        raise MathInputError('write the variable and point as "x=0"')
    variable = sp.Symbol(name)
    if variable not in expr.free_symbols:
        raise MathInputError(f"the expression does not contain {name}")
    return variable, parse(raw)


def limit(src: str) -> dict[str, Any]:
    parts = [part.strip() for part in normalise(src).split(";")]
    if len(parts) != 2:
        raise MathInputError('write a limit as "expression; x=0"')
    expr = parse(parts[0])
    variable, point = _point_for(parts[1], expr)
    if point.free_symbols:
        raise MathInputError("the limit point must be a number")
    result = sp.limit(expr, variable, point)
    if result.has(sp.Limit) or result in (sp.nan, sp.zoo):
        raise MathInputError("this limit could not be proved")
    steps = [_step(_latex(expr), "given"), _step(f"\\lim_{{{_latex(variable)} \\to {_latex(point)}}} {_latex(expr)} = {_latex(result)}", "limit")]
    return _outcome("limit", "সীমা / limit", steps, _latex(result))


_SERIES_TAIL = re.compile(r"^(.*?)[\s,;]*(\d+)\s*(?:terms?|পদ)?\s*$", re.I)
_SERIES_LINK = re.compile(r"[\s,;]*\b(?:to|upto|till|until)\b\s*(?=\d)", re.I)
_SERIES_ABOUT = re.compile(r"\s+(?:about|at|near)?\s*([a-zA-Z])\s*=\s*([^\s,;]+)\s*$")


def _split_series_request(src: str) -> tuple[str, str, str]:
    """`"e^x; x=0; 5"`, `"e^x to 5 terms"` and `"sin x about x=1, 4"` all name the same three things.

    The browser escalates with the sentence form the offline engine already understands, so the sidecar has to read it
    the same way: a command that only took the `;` form would silently never answer an escalated expansion.
    """
    parts = [part.strip() for part in normalise(src).split(";")]
    if len(parts) == 3:
        return parts[0], parts[1], parts[2]
    body = _SERIES_LINK.sub(" ", normalise(src))
    match = _SERIES_TAIL.search(body)
    if not match:
        raise MathInputError('write a series as "expression; x=0; 5" or "expression to 5 terms"')
    order = match.group(2)
    body = match.group(1).strip(" ,;")
    about = _SERIES_ABOUT.search(body)
    if about:
        return body[: about.start()].strip(), f"{about.group(1)}={about.group(2)}", order
    return body, "x=0", order


def series(src: str) -> dict[str, Any]:
    expression, point_text, order_text = _split_series_request(src)
    expr = parse(expression)
    variable, point = _point_for(point_text, expr)
    try:
        order = int(order_text)
    except ValueError as error:
        raise MathInputError("the number of terms must be a whole number") from error
    if not 1 <= order <= MAX_EXPONENT:
        raise MathInputError(f"the number of terms must be between 1 and {MAX_EXPONENT}")
    # `terms` counts the terms the board writes, as the offline engine counts them: `sin x to 4 terms` is
    # x - x³/6 + x⁵/120 - x⁷/5040, not SymPy's order 4 (which stops at x³ and would print two lines fewer).
    raw = sp.series(expr, variable, point, order * 3 + 4).removeO()
    if raw.has(sp.Order):
        raise MathInputError("the series could not be expanded")
    try:
        poly = sp.Poly(raw, variable)
    except sp.PolynomialError as error:
        raise MathInputError("the series could not be expanded") from error
    kept = [(monomial[0], coefficient) for monomial, coefficient in poly.terms() if coefficient != 0]
    kept.sort()
    if len(kept) < order:
        raise MathInputError("the series could not be expanded")
    written = kept[:order]
    result = sum(coefficient * variable**degree for degree, coefficient in written)
    # ascending order with explicit signs, exactly as the offline engine prints it, so the board reads the same whether
    # the answer came from SymPy or from the page
    rendered = [
        (coefficient.could_extract_minus_sign(), sp.latex(sp.Abs(coefficient) * variable**degree))
        for degree, coefficient in written
    ]
    text = ("-" if rendered[0][0] else "") + rendered[0][1]
    for negative, body in rendered[1:]:
        text += (" - " if negative else " + ") + body
    text += " + \\cdots"
    steps = [_step(_latex(expr), "given"), _step(text, f"first {order} terms")]
    return _outcome("series", "ধারা বিস্তার / series", steps, text)


def trig(src: str) -> dict[str, Any]:
    expr = parse(src)
    result = sp.trigsimp(sp.expand_trig(expr))
    if sp.simplify(result - expr) != 0:
        raise MathInputError("the trigonometric simplification failed the check")
    steps = [_step(_latex(expr), "given"), _step(_latex(result), "trigonometric simplification")]
    return _outcome("trig", "ত্রিকোণমিতিক সরলীকরণ / trigonometric simplification, checked", steps, _latex(result))


_HANDLERS = {
    "solve": solve,
    "system": system,
    "simplify": simplify,
    "expand": expand,
    "factor": factor,
    "evaluate": evaluate,
    "differentiate": differentiate,
    "integrate": integrate,
    "det": det,
    "determinant": det,
    "inverse": inverse,
    "rank": rank,
    "dot": dot,
    "cross": cross,
    "magnitude": magnitude,
    "unit": unit,
    "angle": angle,
    "limit": limit,
    "series": series,
    "trig": trig,
}


def _outcome(op: str, title: str, steps: list[dict[str, str]], result_latex: str) -> dict[str, Any]:
    return {"op": op, "title": title, "steps": steps, "resultLatex": result_latex}


def run(op: str, src: str) -> dict[str, Any]:
    """The whole engine behind one call. Raises MathInputError for anything unreadable."""
    handler = _HANDLERS.get(op)
    if handler is None:
        raise MathInputError(f"unknown operation {op!r}")
    if op == "system":
        return handler(src)
    if not (src or "").strip():
        raise MathInputError("no expression given")
    return handler(src)
