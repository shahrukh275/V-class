"""The science module is standard-library only, so it runs without SymPy installed."""

from __future__ import annotations

import pytest

from vclass_ai import science


def test_molar_mass_of_water() -> None:
    outcome = science.run("molar-mass", "H2O")
    assert outcome["op"] == "molar"
    assert "M = 18.015" in outcome["resultLatex"]
    assert len(outcome["steps"]) >= 3
    assert "H_{2}O" in outcome["steps"][0]["latex"]


def test_molar_mass_uses_parentheses() -> None:
    outcome = science.run("molar-mass", "Ca(OH)2")
    assert "M = " in outcome["resultLatex"]


def test_molar_mass_refuses_unknown_element() -> None:
    with pytest.raises(science.ScienceInputError, match="unknown element"):
        science.run("molar-mass", "Xx2")


def test_balance_water() -> None:
    outcome = science.run("balance", "H2 + O2 = H2O")
    assert outcome["resultLatex"] == (
        "2\\mathrm{H_{2}} + \\mathrm{O_{2}} \\rightarrow 2\\mathrm{H_{2}O}"
    )


def test_balance_rust() -> None:
    outcome = science.run("balance", "Fe + O2 = Fe2O3")
    assert "4\\mathrm{Fe}" in outcome["resultLatex"]
    assert "2\\mathrm{Fe_{2}O_{3}}" in outcome["resultLatex"]


def test_balance_with_parentheses_and_two_products() -> None:
    outcome = science.run("balance", "Ca(OH)2 + H3PO4 = Ca3(PO4)2 + H2O")
    assert "3\\mathrm{Ca(OH)_{2}}" in outcome["resultLatex"]
    assert "6\\mathrm{H_{2}O}" in outcome["resultLatex"]


def test_balance_refuses_non_formula() -> None:
    with pytest.raises(science.ScienceInputError):
        science.run("balance", "x + y = z")


def test_unknown_operation_is_refused() -> None:
    with pytest.raises(science.ScienceInputError, match="unknown science operation"):
        science.run("integrate", "x")
