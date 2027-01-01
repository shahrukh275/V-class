import json

from vclass_ai.benchmark import character_error_rate, word_error_rate
from vclass_ai.report import Pair, markdown_report, pair_folder, score_pairs, summarise, verdict


def _write(folder, name, text):
    audio = folder / f"{name}.wav"
    audio.write_bytes(b"RIFF0000WAVE")
    (folder / f"{name}.txt").write_text(text, encoding="utf-8")
    return audio


def test_pairs_every_audio_file_that_has_a_transcript(tmp_path):
    _write(tmp_path, "lesson-01", "আমরা জানি")
    _write(tmp_path, "lesson-02", "উত্তর বারো")
    (tmp_path / "no-text.wav").write_bytes(b"RIFF")
    (tmp_path / "empty.txt").write_text("   ", encoding="utf-8")
    (tmp_path / "empty.wav").write_bytes(b"RIFF")

    pairs = pair_folder(tmp_path)
    assert [pair.id for pair in pairs] == ["lesson-01", "lesson-02"]
    assert pairs[0].transcript == "আমরা জানি"


def test_scoring_one_line_matches_the_harness():
    pairs = [Pair(id="a", audio=None, transcript="a b c")]
    scores = score_pairs(pairs, {"a": "a x c"}, {"a": 10.0})
    assert scores[0].wer == word_error_rate("a b c", "a x c")
    assert scores[0].cer == character_error_rate("a b c", "a x c")
    assert scores[0].duration_sec == 10.0


def test_a_missing_hypothesis_counts_as_every_word_wrong():
    scores = score_pairs([Pair(id="a", audio=None, transcript="দুই এক")], {})
    assert scores[0].wer == 1.0
    assert scores[0].hypothesis == ""


def test_the_summary_is_length_weighted_not_a_mean_of_rates():
    pairs = [Pair(id="a", audio=None, transcript="a b c d"), Pair(id="b", audio=None, transcript="x")]
    scores = score_pairs(pairs, {"a": "a b c d", "b": "y"}, {"a": 3600.0, "b": 0.0})
    summary = summarise(scores)
    assert summary["utterances"] == 2
    assert summary["audioHours"] == 1.0
    assert summary["wer"] == 0.2  # one wrong word out of five, not the 50 % mean


def test_the_verdict_is_the_decision_gate_the_roadmap_promised():
    assert "usable" in verdict(0.1)
    assert "repair" in verdict(0.2)
    assert "not usable" in verdict(0.6)


def test_the_report_says_what_the_number_is_and_is_not():
    scores = score_pairs([Pair(id="a", audio=None, transcript="আমরা জানি")], {"a": "আমরা জাতি"}, {"a": 120.0})
    report = markdown_report(summarise(scores), "onnx", "bn")
    assert "WER:" in report and "CER:" in report
    assert "not a claim about another accent" in report
    assert "| 1 |" in report
