import json
from pathlib import Path

import pytest

from vclass_ai.benchmark import (
    Utterance,
    character_error_rate,
    load_manifest,
    normalise,
    require_hours,
    score,
    word_error_rate,
)


def test_normalise_keeps_bengali_letters_and_drops_punctuation():
    assert normalise("  আজ,  আমি  লিখছি!  ") == "আজ আমি লিখছি"
    assert normalise("x + 1 = 2") == "x + 1 = 2"


def test_word_error_rate_is_zero_for_identical_text():
    assert word_error_rate("আমি লিখছি", "আমি লিখছি") == 0
    assert word_error_rate("ami likhchi", "AMI LIKHCHI") == 0


def test_word_error_rate_counts_substitution_insertion_and_deletion():
    assert word_error_rate("a b c", "a x c") == pytest.approx(1 / 3)
    assert word_error_rate("a b c", "a b c d") == pytest.approx(1 / 3)
    assert word_error_rate("a b c", "a b") == pytest.approx(1 / 3)


def test_character_error_rate_ignores_spaces():
    assert character_error_rate("আমি লিখছি", "আমি লিখছি") == 0
    assert character_error_rate("abc", "abx") == pytest.approx(1 / 3)


def test_score_aggregates_by_reference_length():
    report = score(
        [Utterance("u1", "a b c"), Utterance("u2", "d e")],
        {"u1": "a b c", "u2": "d x"},
    )
    assert report["utterances"] == 2
    assert report["words"] == 5
    assert report["wer"] == pytest.approx(1 / 5)
    assert report["perUtterance"][0]["wer"] == 0


def test_missing_hypothesis_is_an_error_not_a_silent_zero():
    with pytest.raises(ValueError, match="missing"):
        score([Utterance("u1", "a")], {})


def test_manifest_rejects_duplicate_ids(tmp_path: Path):
    path = tmp_path / "manifest.jsonl"
    path.write_text(
        "\n".join(
            json.dumps(row)
            for row in [
                {"id": "u1", "transcript": "এক", "audio": "a.wav"},
                {"id": "u1", "transcript": "দুই", "audio": "b.wav"},
            ]
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="duplicate"):
        load_manifest(path)


def test_manifest_duration_and_hour_gate(tmp_path: Path):
    path = tmp_path / "manifest.jsonl"
    path.write_text(
        "\n".join(
            json.dumps(row)
            for row in [
                {"id": "u1", "transcript": "এক", "audio": "a.wav", "durationSec": 1800},
                {"id": "u2", "transcript": "দুই", "audio": "b.wav", "durationSec": 1800},
            ]
        )
        + "\n",
        encoding="utf-8",
    )
    manifest = load_manifest(path)
    assert manifest[0].duration_sec == 1800
    assert score(manifest, {"u1": "এক", "u2": "দুই"})["hours"] == 1.0
    require_hours(manifest, 1.0)
    with pytest.raises(ValueError, match="required"):
        require_hours(manifest, 5.0)
