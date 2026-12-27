"""Intent escalation for speech the fast TypeScript parser does not understand.

The classroom classifies every sentence locally, in TypeScript, with no round trip — that is what
keeps dictation instant and offline. This module is the *second* opinion: it is only asked when the
local parser answers "not understood", and it exists for the mathematics the local engine cannot do
(calculus, systems, higher degree). It returns a proposal; the classroom validates the action kind
and still owns the board. Nothing here executes anything.
"""

from __future__ import annotations

import re
from typing import Any

from . import math_engine

# the operations this service can carry out, with the phrases a teacher actually uses
OPERATIONS: tuple[tuple[str, str, re.Pattern[str]], ...] = (
    ("integrate", "integrate", re.compile(r"(সমাকলন|ইন্টিগ্রেশন|অন্তরজ\s*নাও|integrate|integral|anti-?derivative)", re.I)),
    ("differentiate", "differentiate", re.compile(r"(অন্তরকরণ|ডেরিভেটিভ|অন্তরজ|differentiate|derivative|diff\b)", re.I)),
    ("system", "system", re.compile(r"(সহসমীকরণ|দুই\s*অজ্ঞাত|সমীকরণ\s*জোড়|simultaneous|system of)", re.I)),
    ("solve", "solve", re.compile(r"(সমাধান|মূল\s*বের|solve|find (?:the )?roots?)", re.I)),
    ("factor", "factor", re.compile(r"(উৎপাদক|factoris|factoriz|factor\b)", re.I)),
    ("simplify", "simplify", re.compile(r"(সরলীকর|simplif)", re.I)),
    ("expand", "expand", re.compile(r"(বিস্তার|expand)", re.I)),
)

# the maths itself: everything in the sentence that reads as mathematics
# "integrate 3x^2 with respect to x" must not leave the variable behind as a second factor
VARIABLE_LOCATOR = re.compile(
    r"(?:with\s+respect\s+to|with\s+regard\s+to|wrt\.?|সাপেক্ষে)\s*([a-zA-Z])?",
    re.I,
)

MATH_RUN = re.compile(r"[0-9\u09e6-\u09efa-zA-Z^\u00b2\u00b3+\-*/().,;= \t]+")
MATH_TOKEN = re.compile(r"^[0-9\u09e6-\u09efa-zA-Z^\u00b2\u00b3+\-*/().,;=]+$")


def _is_math_token(token: str) -> bool:
    """A token the engine can read: operator-only, a lone unknown, or something with a digit."""
    if not MATH_TOKEN.match(token):
        return False
    if len(token) == 1:
        return True
    return any(ch.isdigit() or "\u09e6" <= ch <= "\u09ef" for ch in token)


def _math_text(text: str) -> str | None:
    for run in MATH_RUN.finditer(text):
        kept = [tok for tok in run.group().split() if _is_math_token(tok)]
        candidate = " ".join(kept).strip(" ,;.-+")
        compact = re.sub(r"\s", "", candidate)
        if len(compact) < 2 or not any(ch.isdigit() or "\u09e6" <= ch <= "\u09ef" for ch in compact):
            continue
        return candidate
    return None


def classify(text: str) -> dict[str, Any] | None:
    """Returns {"kind": "MATH", "op": ..., "input": ...} or None. Never raises."""
    sentence = (text or "").strip()
    if not sentence:
        return None
    sentence = VARIABLE_LOCATOR.sub(" ", sentence)
    for op, _label, pattern in OPERATIONS:
        if not pattern.search(sentence):
            continue
        maths = _math_text(sentence)
        if maths is None:
            continue
        if op == "system" and ";" not in maths and "," in maths:
            maths = maths.replace(",", ";", 1)
        if op in {"integrate", "differentiate", "factor", "simplify", "expand"}:
            maths = maths.split("=")[0] if op != "solve" else maths
        return {"kind": "MATH", "op": op, "input": maths, "reason": f"{op} recognised by the AI service"}
    return None


def supported(op: str) -> bool:
    return op in math_engine.OPS
