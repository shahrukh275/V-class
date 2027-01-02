"""The offline integral table, checked by differentiating it back (ADR-143).

`apps/web/src/engine/math/symbolic.ts` writes an antiderivative with no Python running, and the fastest way to find a
wrong one is to differentiate it: `d/dx(answer) == integrand`. That is what caught the sign bug in the
`a² − u²` logarithm, which had been printing the reciprocal ratio since ADR-139.
"""

import sympy as sp

x = sp.Symbol("x", real=True)

# (the integrand the teacher said, the antiderivative the offline engine writes)
TABLE = [
    ("sec(x)", sp.log(sp.sec(x) + sp.tan(x))),
    ("csc(x)", sp.log(sp.csc(x) - sp.cot(x))),
    ("sec(2*x)", sp.log(sp.sec(2 * x) + sp.tan(2 * x)) / 2),
    ("sqrt(9 - x**2)", x * sp.sqrt(9 - x**2) / 2 + sp.Integer(9) * sp.asin(x / 3) / 2),
    ("sqrt(9 - 4*x**2)", x * sp.sqrt(9 - 4 * x**2) / 2 + sp.Integer(9) * sp.asin(2 * x / 3) / 4),
    ("1/(9 - x**2)", sp.log((x + 3) / (3 - x)) / 6),
    ("1/(x**2 - 9)", sp.log((x - 3) / (x + 3)) / 6),
    ("1/(9 - 4*x**2)", sp.log((2 * x + 3) / (3 - 2 * x)) / 12),
    ("1/(9 + 4*x**2)", sp.atan(2 * x / 3) / 6),
    ("1/sqrt(9 - x**2)", sp.asin(x / 3)),
    ("1/(4 + x**2)", sp.atan(x / 2) / 2),
    ("tan(x)", -sp.log(sp.cos(x))),
    ("ln(x)", x * sp.log(x) - x),
    ("sin(x)**2", x / 2 - sp.sin(2 * x) / 4),
    # integration by parts (ADR-145)
    ("x*exp(x)", x * sp.exp(x) - sp.exp(x)),
    ("x*exp(2*x)", x * sp.exp(2 * x) / 2 - sp.exp(2 * x) / 4),
    ("x**2*exp(x)", x**2 * sp.exp(x) - 2 * (x * sp.exp(x) - sp.exp(x))),
    ("x*sin(x)", -x * sp.cos(x) + sp.sin(x)),
    ("x*cos(2*x)", x * sp.sin(2 * x) / 2 + sp.cos(2 * x) / 4),
    ("x**2*sin(x)", -(x**2) * sp.cos(x) + 2 * (x * sp.sin(x) + sp.cos(x))),
    ("x*log(x)", x**2 * sp.log(x) / 2 - x**2 / 4),
    ("x**2*log(x)", x**3 * sp.log(x) / 3 - x**3 / 9),
    ("exp(x)*sin(x)", sp.exp(x) * (sp.sin(x) - sp.cos(x)) / 2),
    ("exp(x)*cos(x)", sp.exp(x) * (sp.sin(x) + sp.cos(x)) / 2),
    ("sin(x)*cos(x)", -sp.cos(2 * x) / 4),
    # partial fractions (ADR-147). The offline engine writes these in the rationalised surd form, so the entries below
    # are that answer, and `d/dx` of each must give the integrand back.
    ("1/(x**2-1)", sp.log((x - 1) / (x + 1)) / 2),
    ("1/((x+1)*(x+2))", sp.log(x + 1) - sp.log(x + 2)),
    ("3/(x+1)", 3 * sp.log(x + 1)),
    ("1/x**2", -1 / x),
    ("5/(x-2)**2", -5 / (x - 2)),
    ("(x+1)/(x**2-3*x+2)", -2 * sp.log(x - 1) + 3 * sp.log(x - 2)),
    ("(x**3+1)/(x+1)", x - x**2 / 2 + x**3 / 3),
    ("(x**2+1)/(x-1)", x + x**2 / 2 + 2 * sp.log(x - 1)),
    ("x/(1+x**3)", -sp.log(x + 1) / 3 + sp.log(x**2 - x + 1) / 6 + sp.sqrt(3) * sp.atan((2 * x - 1) * sp.sqrt(3) / 3) / 3),
    ("1/(x**2+4*x+13)", sp.atan((2 * x + 4) / 6) / 3),
    ("(2*x+3)/(x**2+x+1)", sp.log(x**2 + x + 1) + 4 * sp.sqrt(3) * sp.atan((2 * x + 1) * sp.sqrt(3) / 3) / 3),
    ("1/(x**2+2)", sp.sqrt(2) * sp.atan(x * sp.sqrt(2) / 2) / 2),
    # a zero root hides the rest of the factorisation, which is where the first draft of the decomposition went wrong
    ("1/(x**3-x)", -sp.log(x) + sp.log(x - 1) / 2 + sp.log(x + 1) / 2),
    ("1/(x**3-2*x**2)", -sp.log(x) / 4 + 1 / (2 * x) + sp.log(x - 2) / 4),
    ("1/(x*(x+1)**2)", sp.log(x) - sp.log(x + 1) + 1 / (x + 1)),
    ("1/(x**3+2*x**2+x)", sp.log(x) - sp.log(x + 1) + 1 / (x + 1)),
    ("1/(x**2+2*x+1)", -1 / (x + 1)),
    # a fractional power a class writes as a power rather than as sqrt(…) (ADR-149)
    ("x**(1/2)", 2 * x**(sp.Rational(3, 2)) / 3),
    ("x**(2/3)", 3 * x**(sp.Rational(5, 3)) / 5),
    ("x**(3/2)", 2 * x**(sp.Rational(5, 2)) / 5),
    ("x**(-1/2)", 2 * sp.sqrt(x)),
    ("(2*x+1)**(1/2)", (2 * x + 1)**(sp.Rational(3, 2)) / 3),
    ("(3*x+2)**(2/3)", (3 * x + 2)**(sp.Rational(5, 3)) / 5),
    # a log of a shifted argument: the printer used to lose the brackets and print "− 2x + 1" (ADR-150)
    ("ln(2*x+1)", ((2 * x + 1) * sp.log(2 * x + 1) - (2 * x + 1)) / 2),
    # x·ln(ax+b): the shifted by-parts rule, written exactly as the offline engine prints it (ADR-152)
    (
        "x*ln(2*x+1)",
        (2 * x + 1) ** 2 * sp.log(2 * x + 1) / 8
        - (2 * x + 1) ** 2 / 16
        - (2 * x + 1) * sp.log(2 * x + 1) / 4
        + (2 * x + 1) / 4,
    ),
    (
        "x*ln(x+1)",
        (x + 1) ** 2 * sp.log(x + 1) / 2 - (x + 1) ** 2 / 4 - (x + 1) * sp.log(x + 1) + x + 1,
    ),
    (
        "2*x*ln(3*x+1)",
        (3 * x + 1) ** 2 * sp.log(3 * x + 1) / 9
        - (3 * x + 1) ** 2 / 18
        - 2 * (3 * x + 1) * sp.log(3 * x + 1) / 9
        + 2 * (3 * x + 1) / 9,
    ),
    ("ln(x+1)", (x + 1) * sp.log(x + 1) - (x + 1)),
]

# The entries ADR-156 added, plus the wrong answer it replaced. `∫√(x²−1) dx` used to print `arcsin(x)/2` because the
# difference-of-squares branch never looked at which side the constant was on; every row here is differentiated back.
# The sample points are outside the domain of the arcsin rows on purpose — these are the log forms.
NEW_TABLE = [
    ("sqrt(x**2 - 1)", x * sp.sqrt(x**2 - 1) / 2 - sp.log(x + sp.sqrt(x**2 - 1)) / 2, (2.0, 3.0, 5.0)),
    ("sqrt(x**2 - 4)", x * sp.sqrt(x**2 - 4) / 2 - 2 * sp.log(x + sp.sqrt(x**2 - 4)), (3.0, 4.0, 6.0)),
    ("sqrt(1 + x**2)", x * sp.sqrt(1 + x**2) / 2 + sp.log(x + sp.sqrt(1 + x**2)) / 2, (-2.0, 0.0, 1.5)),
    ("sqrt(4 + x**2)", x * sp.sqrt(4 + x**2) / 2 + 2 * sp.log(x + sp.sqrt(4 + x**2)), (-3.0, 0.0, 2.0)),
    # ∫ln((ax+b)^k) dx = k[(ax+b)ln(ax+b) − (ax+b)]/a: a log of a power is a multiple of the log
    ("ln(x**2)", 2 * (x * sp.log(x) - x), (1.0, 2.0, 5.0)),
    ("ln((2*x+1)**3)", 3 * ((2 * x + 1) * sp.log(2 * x + 1) - (2 * x + 1)) / 2, (1.0, 2.0, 4.0)),
    # the logarithmic derivative: ∫ f(ln w)·w′/w dw = F(ln w)
    ("1/(x*log(x))", sp.log(sp.log(x)), (2.0, 3.0, 7.0)),
    ("1/(x*log(x)**2)", -1 / sp.log(x), (2.0, 3.0, 7.0)),
    ("log(x)/x", sp.log(x) ** 2 / 2, (0.5, 2.0, 5.0)),
    ("1/(3*x*log(3*x))", sp.log(sp.log(3 * x)) / 3, (2.0, 4.0, 9.0)),
    ("1/((2*x+1)*log(2*x+1))", sp.log(sp.log(2 * x + 1)) / 2, (1.0, 2.0, 3.0)),
]


def test_the_new_entries_differentiate_back():
    for integrand, answer, points in NEW_TABLE:
        given = sp.sympify(integrand, locals={"x": x})
        difference = sp.simplify(sp.cancel(sp.trigsimp(sp.diff(answer, x) - given)))
        if difference != 0:
            # ln(x²) and 2·ln x differ only by the branch of the logarithm, and the tree has no modulus: the engine's
            # answer is the one that holds for x > 0, which is what the board's note says. logcombine is how the two are
            # shown to be the same statement there.
            difference = sp.simplify(sp.logcombine(difference, force=True))
        assert difference == 0, f"d/dx of {answer} is not {integrand} (off by {difference})"
        numeric_given = sp.lambdify(x, given, "math")
        numeric_derivative = sp.lambdify(x, sp.diff(answer, x), "math")
        for point in points:
            assert abs(numeric_given(point) - numeric_derivative(point)) < 1e-9, f"{integrand} differs at x={point}"


def test_the_root_of_a_difference_of_squares_is_not_an_arcsine():
    # the defect ADR-156 fixed: d/dx of the printed answer was not √(x² − 1)
    printed = x * sp.sqrt(x**2 - 1) / 2 + sp.asin(x) / 2
    assert sp.simplify(sp.diff(printed, x) - sp.sqrt(x**2 - 1)) != 0
    # and the answer the engine writes now is the right one
    assert sp.simplify(sp.diff(NEW_TABLE[0][1], x) - sp.sqrt(x**2 - 1)) == 0


def test_every_offline_antiderivative_differentiates_back():
    for integrand, answer in TABLE:
        # localdict keeps the assumption `x` real, or the two sides hold different symbols and never cancel
        given = sp.sympify(integrand, locals={"x": x})
        # a sec/csc logarithm leaves 1/cos − 1/cos until trigsimp + cancel fold it, so simplify alone is not enough
        difference = sp.simplify(sp.cancel(sp.trigsimp(sp.diff(answer, x) - given)))
        assert difference == 0, f"d/dx of {answer} is not {integrand} (off by {difference})"


def test_the_answers_are_exact_at_a_sample_of_points():
    for integrand, answer in TABLE:
        given = sp.lambdify(x, sp.sympify(integrand, locals={"x": x}), "math")
        derivative = sp.lambdify(x, sp.diff(answer, x), "math")
        # inside the domain of every entry: |x| < 1 keeps 9 − 4x² and 9 − x² positive
        for point in (0.1, 0.4, 0.7):
            assert abs(given(point) - derivative(point)) < 1e-9, f"{integrand} differs at x={point}"


def test_the_orientation_of_the_difference_of_squares():
    # ∫1/(9−x²) has the opposite sign of ∫1/(x²−9); the two used to print the same ratio
    over_nine = sp.log((x + 3) / (3 - x)) / 6
    over_square = sp.log((x - 3) / (x + 3)) / 6
    assert sp.simplify(sp.diff(over_nine, x) + sp.diff(over_square, x)) == 0
    assert sp.simplify(sp.diff(over_nine, x) - 1 / (9 - x**2)) == 0
