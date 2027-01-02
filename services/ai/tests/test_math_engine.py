"""The mathematics must be exact and checked before anything reaches a board."""

import pytest

from vclass_ai import math_engine


def result(op, src):
    return math_engine.run(op, src)["resultLatex"]


def test_quadratic_roots_are_exact_and_checked():
    out = math_engine.run("solve", "x^2 + 5x + 6 = 0")
    assert out["resultLatex"] == "x = -3, x = -2"
    assert any(step["note"] == "roots" for step in out["steps"])


def test_bengali_digits_are_understood():
    assert result("solve", "২x + ৩ = ৭") == "x = 2"


def test_cubic_beyond_the_local_engine():
    assert result("solve", "x^3 - 6x^2 + 11x - 6 = 0") == "x = 1, x = 2, x = 3"


def test_fraction_root_stays_a_fraction():
    out = math_engine.run("solve", "3x - 1 = 0")
    assert out["resultLatex"] == r"x = \frac{1}{3}"


def test_derivative():
    out = math_engine.run("differentiate", "3x^2 + 2x")
    assert out["resultLatex"] == "6 x + 2"


def test_integral_is_checked_by_differentiating():
    out = math_engine.run("integrate", "x^2 + 1")
    assert out["resultLatex"] == r"C + \frac{x^{3}}{3} + x"
    assert any(step["note"] == "check" for step in out["steps"])


def test_factorisation():
    assert result("factor", "x^2 - 9") == r"\left(x - 3\right) \left(x + 3\right)"


def test_pair_of_equations():
    out = math_engine.run("system", "2x + 3y = 13; 4x - y = 5")
    assert out["resultLatex"] == "x = 2, y = 3"


def test_evaluate_substitutes_exactly():
    out = math_engine.run("evaluate", "2x^2 + 1 ; x=1/2")
    assert out["resultLatex"] == r"\frac{3}{2}"


@pytest.mark.parametrize(
    "src",
    [
        "x^2 + ",            # not readable
        "__import__('os')",  # not mathematics
        "x^999 = 1",         # exponent guard
        "a + b = 1",         # two unknowns need a pair
        "2 + 2 ",            # an equation is needed to solve
    ],
)
def test_unreadable_input_is_refused(src):
    with pytest.raises(math_engine.MathInputError):
        math_engine.run("solve", src)


def test_a_wrong_root_would_never_be_written():
    # x = 1 does not satisfy x^2 = 4; the engine must not report it
    out = math_engine.run("solve", "x^2 = 4")
    assert "x = -2" in out["resultLatex"] and "x = 2" in out["resultLatex"]
    assert "x = 1" not in out["resultLatex"]


def test_unknown_operation_is_refused():
    with pytest.raises(math_engine.MathInputError):
        math_engine.run("plot", "x^2")


def test_matrix_determinant_inverse_and_rank():
    assert result("det", "1,2;3,4") == "-2"
    inverse = math_engine.run("inverse", "2,0;0,4")
    assert "\\frac{1}{2}" in inverse["resultLatex"]
    assert any("A·A⁻¹ = I" in step["note"] for step in inverse["steps"])
    assert result("rank", "1,2;2,4") == "1"


def test_singular_matrix_has_no_inverse():
    with pytest.raises(math_engine.MathInputError):
        math_engine.run("inverse", "1,2;2,4")


def test_vector_dot_cross_magnitude_and_unit():
    assert result("dot", "1,2,3;4,5,6") == "32"
    assert "1" in result("cross", "1,0,0;0,1,0")
    assert result("magnitude", "3,4") == "5"
    unit = math_engine.run("unit", "3,4")
    assert "\\frac{3}{5}" in unit["resultLatex"]
    assert any(step["note"] == "unit vector" for step in unit["steps"])


def test_vector_angle_and_zero_vector_guard():
    assert result("angle", "1,0;0,1") == "90.0"
    with pytest.raises(math_engine.MathInputError):
        math_engine.run("unit", "0,0")


def test_limit_series_and_trig_identity():
    assert result("limit", "sin(x)/x; x=0") == "1"
    assert "x^{5}" in result("series", "sin(x); x=0; 6")
    assert result("trig", "sin(x)^2+cos(x)^2") == "1"
    assert result("simplify", "sin(pi/6)") == r"\frac{1}{2}"


@pytest.mark.parametrize(
    "op,src",
    [
        ("det", "1,2,3;4,5,6"),       # not square
        ("dot", "1,2;3,4,5"),         # different lengths
        ("cross", "1,2;3,4"),         # cross needs 3D
        ("limit", "x^2; y=0"),        # variable is not in the expression
        ("series", "sin(x); x=0; 0"), # order guard
    ],
)
def test_matrix_and_vector_inputs_are_checked(op, src):
    with pytest.raises(math_engine.MathInputError):
        math_engine.run(op, src)


def test_a_series_reads_the_sentence_form_the_page_sends():
    """The browser escalates `"e^x to 5 terms"`; a sidecar that only took `"e^x; x=0; 5"` never answered it."""
    assert result("series", "e^x to 5 terms") == r"1 + x + \frac{x^{2}}{2} + \frac{x^{3}}{6} + \frac{x^{4}}{24} + \cdots"
    assert result("series", "e^x; x=0; 5") == result("series", "e^x to 5 terms")
    assert result("series", "sin x to 4 terms") == r"x - \frac{x^{3}}{6} + \frac{x^{5}}{120} - \frac{x^{7}}{5040} + \cdots"
    # `terms` counts written terms, as the offline engine counts them: cos to 3 terms is three terms, not three powers
    assert result("series", "cos x to 3 terms").count("frac") == 2
    assert result("series", "1/(1-x) 3 terms") == r"1 + x + x^{2} + \cdots"


def test_a_series_about_another_point_and_a_refusal():
    assert result("series", "sin x about x=0, 2").startswith("x")
    with pytest.raises(math_engine.MathInputError):
        math_engine.run("series", "e^x")
    with pytest.raises(math_engine.MathInputError):
        math_engine.run("series", "e^x to 99 terms")
