"""Deterministic Class 9 science for the optional local service (standard library only).

This mirrors the browser's offline table so the teacher's machine can ask the Rust boundary for a
second opinion. It never invents: an unknown element or an unbalanceable reaction raises a
`ScienceInputError`, and nothing here executes anything.
"""

from __future__ import annotations

import math
import re
from fractions import Fraction
from typing import Any

OPS = ("balance", "molar-mass")


class ScienceInputError(ValueError):
    """The sentence is not something this deterministic table can answer."""


# Standard atomic weights (g/mol) for the elements a Class 9 textbook uses.
ATOMIC_MASS: dict[str, float] = {
    "H": 1.008, "He": 4.003, "Li": 6.94, "Be": 9.012, "B": 10.81, "C": 12.011,
    "N": 14.007, "O": 15.999, "F": 18.998, "Ne": 20.18, "Na": 22.99, "Mg": 24.305,
    "Al": 26.982, "Si": 28.085, "P": 30.974, "S": 32.06, "Cl": 35.45, "Ar": 39.948,
    "K": 39.098, "Ca": 40.078, "Ti": 47.867, "Cr": 51.996, "Mn": 54.938, "Fe": 55.845,
    "Co": 58.933, "Ni": 58.693, "Cu": 63.546, "Zn": 65.38, "Br": 79.904, "Ag": 107.868,
    "I": 126.904, "Ba": 137.327, "Pb": 207.2,
}

_NOISE = re.compile(
    r"(molar mass|molecular mass|molecular weight|মোলার ভর|আণবিক ভর|"
    r"calculate|compute|find|the|of|বের করো|বের|করো)",
    re.IGNORECASE,
)
_ELEMENT = re.compile(r"[A-Z][a-z]?")
_DIGITS = re.compile(r"\d+")


def _fmt(value: float) -> str:
    text = f"{value:.4f}".rstrip("0").rstrip(".")
    return "0" if text in ("", "-0") else text


def _read_number(text: str, index: int) -> tuple[int, int]:
    match = _DIGITS.match(text, index)
    if not match:
        return 1, index
    return int(match.group(0)), match.end()


def _parse_group(text: str, index: int) -> tuple[dict[str, int], int]:
    counts: dict[str, int] = {}
    while index < len(text):
        ch = text[index]
        if ch == "(":
            inner, index = _parse_group(text, index + 1)
            if index >= len(text) or text[index] != ")":
                raise ValueError("unbalanced parentheses")
            index += 1
            number, index = _read_number(text, index)
            for element, count in inner.items():
                counts[element] = counts.get(element, 0) + count * number
        elif ch == ")":
            return counts, index
        elif ch.isupper():
            match = _ELEMENT.match(text, index)
            if not match:
                raise ValueError("bad element symbol")
            element = match.group(0)
            index = match.end()
            number, index = _read_number(text, index)
            counts[element] = counts.get(element, 0) + number
        else:
            raise ValueError(f"unexpected {ch!r}")
    return counts, index


def parse_formula(raw: str) -> dict[str, int] | None:
    """H2O / Ca(OH)2 / Al2(SO4)3 -> {'H': 2, 'O': 1}; None when the text is not a formula."""
    text = (raw or "").strip()
    if not text:
        return None
    try:
        counts, end = _parse_group(text, 0)
    except ValueError:
        return None
    if end != len(text) or not counts:
        return None
    return counts


def _formula_latex(formula: str) -> str:
    return "\\mathrm{" + re.sub(r"(\d+)", r"_{\1}", formula) + "}"


def _reaction_latex(sides: list[list[str]], coefficients: list[int], arrow: str = "\\rightarrow") -> str:
    position = 0
    rendered: list[list[str]] = []
    for side in sides:
        line: list[str] = []
        for formula in side:
            coefficient = coefficients[position]
            position += 1
            prefix = "" if coefficient == 1 else str(coefficient)
            line.append(prefix + _formula_latex(formula))
        rendered.append(line)
    return " + ".join(rendered[0]) + f" {arrow} " + " + ".join(rendered[1])


def molar_mass(src: str) -> dict[str, Any]:
    cleaned = _NOISE.sub(" ", src or "")
    match = re.search(r"[A-Z][A-Za-z0-9()]*", cleaned)
    if not match:
        raise ScienceInputError("no chemical formula found for the molar mass")
    formula = match.group(0)
    counts = parse_formula(formula)
    if not counts:
        raise ScienceInputError(f'"{formula}" is not a chemical formula')
    steps: list[dict[str, str]] = [{"latex": _formula_latex(formula), "note": "formula"}]
    total = 0.0
    for element, count in counts.items():
        weight = ATOMIC_MASS.get(element)
        if weight is None:
            raise ScienceInputError(f'unknown element "{element}" for molar mass')
        total += weight * count
        steps.append(
            {
                "latex": f"{element}: {count} \\times {_fmt(weight)} = {_fmt(weight * count)}",
                "note": f"{element} contribution",
            }
        )
    return {
        "op": "molar",
        "title": "Molar mass",
        "steps": steps,
        "resultLatex": f"M = {_fmt(total)}\\;\\text{{g/mol}}",
    }


def _rref(matrix: list[list[int]], rows: int, columns: int) -> tuple[list[list[Fraction]], list[int]]:
    grid = [[Fraction(value) for value in row] for row in matrix]
    pivots: list[int] = []
    row = 0
    for column in range(columns):
        found = next((i for i in range(row, rows) if grid[i][column] != 0), None)
        if found is None:
            continue
        grid[row], grid[found] = grid[found], grid[row]
        pivot = grid[row][column]
        grid[row] = [value / pivot for value in grid[row]]
        for i in range(rows):
            if i != row and grid[i][column] != 0:
                factor = grid[i][column]
                grid[i] = [a - factor * b for a, b in zip(grid[i], grid[row])]
        pivots.append(column)
        row += 1
        if row == rows:
            break
    return grid, pivots


def _nullspace(matrix: list[list[int]], rows: int, columns: int) -> list[list[Fraction]]:
    grid, pivots = _rref(matrix, rows, columns)
    free = [c for c in range(columns) if c not in pivots]
    basis: list[list[Fraction]] = []
    for column in free:
        vector = [Fraction(0)] * columns
        vector[column] = Fraction(1)
        for row, pivot in enumerate(pivots):
            vector[pivot] = -grid[row][column]
        basis.append(vector)
    return basis


def _whole_numbers(vector: list[Fraction]) -> list[int] | None:
    if all(value > 0 for value in vector):
        sign = 1
    elif all(value < 0 for value in vector):
        sign = -1
    else:
        return None
    common = 1
    for value in vector:
        common = math.lcm(common, value.denominator)
    integers = [int(value * common) * sign for value in vector]
    divisor = 0
    for value in integers:
        divisor = math.gcd(divisor, value)
    divisor = divisor or 1
    return [value // divisor for value in integers]


def balance_equation(src: str) -> dict[str, Any]:
    text = (src or "").replace("→", "=").replace("⇌", "=").replace("->", "=").replace("=>", "=")
    if "=" not in text:
        raise ScienceInputError("a chemical equation needs an = between reactants and products")
    left_raw, right_raw = text.split("=", 1)
    sides: list[list[str]] = []
    for side in (left_raw, right_raw):
        formulas = [part.strip() for part in side.split("+") if part.strip()]
        if not formulas:
            raise ScienceInputError("both sides of the equation need at least one formula")
        sides.append(formulas)
    if len(sides[0]) == 1 and len(sides[1]) == 1 and sides[0][0] == sides[1][0]:
        raise ScienceInputError("that is an identity, not a reaction to balance")

    parsed: list[dict[str, int]] = []
    for side in sides:
        for formula in side:
            counts = parse_formula(formula)
            if not counts:
                raise ScienceInputError(f'"{formula}" is not a chemical formula')
            parsed.append(counts)
    elements = sorted({element for counts in parsed for element in counts})
    total = len(parsed)
    matrix: list[list[int]] = []
    for element in elements:
        row = [counts.get(element, 0) for counts in parsed]
        for index in range(len(sides[0]), total):
            row[index] = -row[index]
        matrix.append(row)

    chosen: list[int] | None = None
    for vector in _nullspace(matrix, len(elements), total):
        chosen = _whole_numbers(vector)
        if chosen:
            break
    if not chosen:
        raise ScienceInputError("this reaction needs more than one independent balance")

    result_latex = _reaction_latex(sides, chosen)
    return {
        "op": "balance",
        "title": "Balanced equation",
        "steps": [
            {"latex": _reaction_latex(sides, [1] * total), "note": "the reaction as spoken"},
            {"latex": result_latex, "note": "smallest whole-number coefficients"},
        ],
        "resultLatex": result_latex,
    }


def run(op: str, src: str) -> dict[str, Any]:
    if op == "molar-mass":
        return molar_mass(src)
    if op == "balance":
        return balance_equation(src)
    raise ScienceInputError(f"unknown science operation: {op}")
