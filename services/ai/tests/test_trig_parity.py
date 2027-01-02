"""The offline engine's identities, checked against SymPy (ADR-142).

The browser answers `sin²x + cos²x` on a LAN class with no Python running, so the answers themselves have to be
true. This file holds the same cases `apps/web/tests/trig.test.ts` pins, and asks SymPy to confirm each one, so a
wrong rewrite in the TypeScript table is caught by the service that owns maths truth.
"""

import sympy as sp

x, y = sp.symbols("x y")

# (the line the teacher says, the line the offline engine writes)
IDENTITIES = [
    ("sin(x)**2 + cos(x)**2", sp.Integer(1)),
    ("cos(x)**2 + sin(x)**2", sp.Integer(1)),
    ("2*sin(x)**2 + 2*cos(x)**2", sp.Integer(2)),
    ("sin(x)**2 + cos(x)**2 + tan(x)", 1 + sp.tan(x)),
    ("sin(x)/cos(x)", sp.tan(x)),
    ("tan(x)*cos(x)", sp.sin(x)),
    ("1 - cos(x)**2", sp.sin(x) ** 2),
    ("1 - sin(x)**2", sp.cos(x) ** 2),
    ("2*(sin(x)**2 + cos(x)**2)", sp.Integer(2)),
]

# the lines the offline engine refuses: a service answer is allowed to be larger, so only truth is checked
REFUSED = [
    "5 - cos(x)**2",
    "sin(x)**2 - cos(x)**2",
    "sin(x)**2 + cos(y)**2",
    "sin(x)*cos(x)",
    "tan(x)*sin(x)",
    "sin(x) + 1",
]


def test_sympy_confirms_every_offline_identity():
    for source, expected in IDENTITIES:
        given = sp.sympify(source)
        assert sp.simplify(given - expected) == 0, f"{source} is not {expected}"


def test_every_identity_is_exact_for_a_sample_of_angles():
    for source, expected in IDENTITIES:
        given = sp.lambdify(x, sp.sympify(source), "math")
        want = sp.lambdify(x, expected, "math")
        for angle in (0.3, 1.1, 2.4):
            assert abs(given(angle) - want(angle)) < 1e-9, f"{source} differs at x={angle}"


def test_the_refused_lines_are_legal_mathematics():
    # a refusal is "no identity shortened this", never "this is not mathematics"
    for source in REFUSED:
        assert sp.simplify(sp.sympify(source)) is not None


def test_trigsimp_agrees_the_identity_is_one():
    assert sp.trigsimp(sp.sympify("sin(x)**2 + cos(x)**2")) == 1
    assert sp.trigsimp(sp.sympify("sin(x)/cos(x)")) == sp.tan(x)
