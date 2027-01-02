"""The offline engine's equation answers, checked against SymPy (ADR-158/159).

A LAN class solves a rational, a radical, a biquadratic and a logarithmic equation in the browser with no Python
running. Each row below is a line `apps/web/tests/algebra-equations.test.ts` or `log-equations.test.ts` pins, and SymPy
has to confirm both halves of the claim: every root the offline engine prints really solves the equation, and every root
it *rejects* really does not (an extraneous root from squaring, a root outside a log's domain, a root that divides by
zero). A wrong answer here is the worst failure the product can have, so the service that owns maths truth checks it.
"""

import sympy as sp

x = sp.symbols("x", real=True)
u = sp.symbols("u", real=True)

# (the line, the roots the offline engine prints, the roots it rejects)
EQUATIONS = [
    (
        "(x - 1)/(x + 1) = 2",
        [sp.Rational(-3)],
        [],
    ),
    (
        "1/(x - 2) = 3",
        [sp.Rational(7, 3)],
        [],
    ),
    (
        "(x + 2)/(x - 1) = 3",
        [sp.Rational(5, 2)],
        [],
    ),
    (
        "(x**2 - 4)/(x - 2) = 0",
        [sp.Integer(-2)],
        [sp.Integer(2)],
    ),
    (
        "sqrt(x + 3) = x - 3",
        [sp.Integer(6)],
        [sp.Integer(1)],
    ),
    (
        "sqrt(2*x + 3) = x",
        [sp.Integer(3)],
        [sp.Integer(-1)],
    ),
    (
        "sqrt(x + 1) = -1",
        [],
        [sp.Integer(0)],
    ),
    (
        "x**4 - 5*x**2 + 4 = 0",
        [sp.Integer(-2), sp.Integer(-1), sp.Integer(1), sp.Integer(2)],
        [],
    ),
    (
        "x**4 - 9*x**2 = 0",
        [sp.Integer(-3), sp.Integer(0), sp.Integer(3)],
        [],
    ),
    (
        "x**4 + 2*x**2 + 1 = 0",
        [],
        [],
    ),
    (
        "log(x) + log(x - 3) = 1",
        [sp.Integer(5)],
        [sp.Integer(-2)],
    ),
    (
        "log(x) - log(x - 5) = 1",
        [sp.Rational(50, 9)],
        [],
    ),
    (
        "2*log(x) = 2",
        [sp.Integer(10)],
        [sp.Integer(-10)],
    ),
    (
        "log(x) = 3",
        [sp.Integer(1000)],
        [],
    ),
    (
        "log(2*x) = 2",
        [sp.Integer(50)],
        [],
    ),
    (
        "log(x - 5) = 1",
        [sp.Integer(15)],
        [],
    ),
]


def _log10(argument):
    """The app's `log` is base 10 (ADR-159); SymPy's bare `log` is the natural log."""
    return sp.log(argument, 10)


def _parse(expression: str):
    # `sympify` would build a *different* `x` (no assumptions), and a substitution then silently changes nothing
    return sp.sympify(expression, locals={"x": x, "log": _log10})


def _sides(source: str):
    left, right = source.split("=")
    return _parse(left), _parse(right)


def test_sympy_confirms_every_root_the_offline_engine_prints():
    for source, roots, _rejected in EQUATIONS:
        left, right = _sides(source)
        for root in roots:
            difference = sp.simplify(left.subs(x, root) - right.subs(x, root))
            assert difference == 0, f"{source} is not true at x = {root}"


def test_sympy_confirms_every_root_the_offline_engine_rejects():
    for source, _roots, rejected in EQUATIONS:
        left, right = _sides(source)
        for root in rejected:
            # either the equation is false there, or the line has no value there at all (a pole, a log of a
            # non-positive number) — both are reasons to print nothing in green
            try:
                difference = sp.simplify(left.subs(x, root) - right.subs(x, root))
            except (ZeroDivisionError, ValueError):
                continue
            if difference.is_real is False or difference.is_finite is False:
                continue
            assert difference != 0, f"{source} IS true at x = {root}, so rejecting it is wrong"


def test_a_biquadratic_and_its_substitution_agree():
    # the substitution the engine writes: u = x^2 turns the quartic into a quadratic whose roots give four values of x
    quartic = _parse("x**4 - 5*x**2 + 4")
    quadratic = sp.expand(quartic.subs(x, sp.sqrt(u)))
    assert sp.factor(quadratic) == (u - 1) * (u - 4)
    assert sorted(sp.solve(quartic, x)) == [-2, -1, 1, 2]


def test_the_ratio_that_looked_like_a_wrong_answer_is_right():
    # `1/(x-2) = 3` was answered x = 1/5 by a build that had dropped the brackets and solved `1/x - 2 = 3`; the
    # service confirms which of the two readings is the equation the teacher said
    assert sp.solve(sp.Eq(1 / (x - 2), 3), x) == [sp.Rational(7, 3)]
    assert sp.solve(sp.Eq(1 / x - 2, 3), x) == [sp.Rational(1, 5)]


# --- a triangle's area (ADR-161) -------------------------------------------------------------------------------------
# The offline answer comes from `higher.ts`: Heron from three sides, and ½ab sin C from two sides and the angle
# between them. SymPy has to agree, because a wrong area is written in green on the board.

TRIANGLES = [
    # three sides (Heron), the exact answer the engine prints
    ((6, 8, 10), sp.Integer(24)),
    ((3, 4, 5), sp.Integer(6)),
    ((5, 5, 6), sp.Integer(12)),
]

SAS = [
    # two sides and the angle between them, in degrees
    ((5, 60, 4), 5 * sp.sqrt(3)),
    ((6, 30, 4), sp.Integer(6)),
    ((2, 90, 3), sp.Integer(3)),
]


def test_sympy_confirms_heron_from_three_sides():
    a, b, c = sp.symbols("a b c", positive=True)
    semi = (a + b + c) / 2
    heron = sp.sqrt(semi * (semi - a) * (semi - b) * (semi - c))
    for sides, expected in TRIANGLES:
        area = sp.simplify(heron.subs({a: sides[0], b: sides[1], c: sides[2]}))
        assert sp.simplify(area - expected) == 0, f"{sides} is not {expected}"


def test_sympy_confirms_the_sas_area():
    for (first, angle, second), expected in SAS:
        area = sp.Rational(1, 2) * first * second * sp.sin(sp.rad(angle))
        assert sp.simplify(area - expected) == 0, f"{first}, {angle}°, {second} is not {expected}"


def test_the_area_formulas_agree_on_a_right_triangle():
    # ½ab sin C with a 90° angle must equal Heron's answer, which is what the 6, 8, 10 answer claims
    heron = sp.Integer(24)
    sas = sp.Rational(1, 2) * 6 * 8 * sp.sin(sp.pi / 2)
    assert sp.simplify(heron - sas) == 0
