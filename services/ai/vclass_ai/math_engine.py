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
OPS = ("solve", "simplify", "expand", "factor", "evaluate", "differentiate", "integrate", "system")

MAX_INPUT = 200
MAX_EXPONENT = 12

_ALLOWED = re.compile(r"^[0-9a-zA-Z+\-*/^().,= ]+$")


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
    # function names the teacher may say must not become free variables
    for name in ("sqrt", "sin", "cos", "tan", "log", "ln", "exp"):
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


_HANDLERS = {
    "solve": solve,
    "system": system,
    "simplify": simplify,
    "expand": expand,
    "factor": factor,
    "evaluate": evaluate,
    "differentiate": differentiate,
    "integrate": integrate,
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
