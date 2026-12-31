"""The escalation classifier is a second opinion, never an executor."""

from vclass_ai import intent


def test_bengali_integral_sentence():
    proposal = intent.classify("এই রাশিটির সমাকলন করো x^2 + 1")
    assert proposal == {
        "kind": "MATH",
        "op": "integrate",
        "input": "x^2 + 1",
        "reason": proposal["reason"],
    }


def test_english_phrase_keeps_only_the_maths():
    proposal = intent.classify("integrate 3x^2 with respect to x")
    assert proposal["op"] == "integrate"
    assert proposal["input"] == "3x^2"


def test_cubic_question_in_bengali():
    proposal = intent.classify("x^3 - 6x^2 + 11x - 6 = 0 এর মূল বের করো")
    assert proposal["op"] == "solve"
    assert proposal["input"] == "x^3 - 6x^2 + 11x - 6 = 0"


def test_pair_sentence():
    proposal = intent.classify("simultaneous equations: 2x + 3y = 13 ; 4x - y = 5")
    assert proposal["op"] == "system"
    assert ";" in proposal["input"]


def test_teaching_sentences_are_not_commands():
    for sentence in ["এবার একটু থামি।", "তোমরা বুঝেছ?", "lets continue", "খুব সুন্দর হয়েছে"]:
        assert intent.classify(sentence) is None


def test_a_maths_word_without_a_problem_is_ignored():
    assert intent.classify("আজ আমরা সমাধান শিখব") is None


def test_supported_ops_match_the_engine():
    for _op, _label, _pattern in intent.OPERATIONS:
        assert intent.supported(_op)


def test_matrix_and_vector_phrases_keep_their_rows():
    det = intent.classify("determinant of 1,2;3,4")
    assert det["op"] == "det"
    assert det["input"] == "1,2;3,4"
    dot = intent.classify("dot product 1,2,3;4,5,6")
    assert dot["op"] == "dot"
    assert dot["input"] == "1,2,3;4,5,6"


def test_a_limit_phrase_becomes_expression_and_point():
    proposal = intent.classify("limit of sin(x)/x as x tends to 0")
    assert proposal["op"] == "limit"
    assert proposal["input"] == "sin(x)/x; x = 0"
