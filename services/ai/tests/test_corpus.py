import json
from pathlib import Path

import pytest

from vclass_ai.corpus import CorpusRow, main, read_common_voice, write_manifest


def _write_tsv(path: Path, rows: list[dict]) -> None:
    keys = ["path", "sentence"] + [key for key in ("durationSec", "duration") if key in rows[0]]
    header = "\t".join(keys) + "\n"
    body = "\n".join("\t".join(str(r[key]) for key in keys) for r in rows)
    path.write_text(header + body + "\n", encoding="utf-8")


def test_selects_complete_clips_until_the_requested_hours(tmp_path: Path):
    clips = tmp_path / "clips"
    clips.mkdir()
    rows = []
    for i in range(6):
        (clips / f"{i}.mp3").write_bytes(b"x")
        rows.append({"path": f"{i}.mp3", "sentence": f"বাক্য {i}", "durationSec": 3600})
    tsv = tmp_path / "validated.tsv"
    _write_tsv(tsv, rows)

    selected = read_common_voice(tsv, clips, hours=2)
    assert len(selected) == 2
    assert selected[0].id == "bn-00001"
    assert sum(row.duration_sec for row in selected) == 7200


def test_refuses_to_call_a_short_corpus_five_hours(tmp_path: Path):
    clips = tmp_path / "clips"
    clips.mkdir()
    (clips / "a.mp3").write_bytes(b"x")
    tsv = tmp_path / "validated.tsv"
    _write_tsv(tsv, [{"path": "a.mp3", "sentence": "এক", "durationSec": 60}])
    with pytest.raises(ValueError, match="need 5.00 h"):
        read_common_voice(tsv, clips, hours=5)


def test_missing_duration_needs_ffprobe_instead_of_guessing(tmp_path: Path, monkeypatch):
    clips = tmp_path / "clips"
    clips.mkdir()
    (clips / "a.mp3").write_bytes(b"x")
    tsv = tmp_path / "validated.tsv"
    tsv.write_text("path\tsentence\na.mp3\tএক\n", encoding="utf-8")
    monkeypatch.setattr("vclass_ai.corpus.shutil.which", lambda _: None)
    with pytest.raises(ValueError, match="ffprobe is not installed"):
        read_common_voice(tsv, clips, hours=1)


def test_missing_audio_is_an_error_not_a_silent_skip(tmp_path: Path):
    clips = tmp_path / "clips"
    clips.mkdir()
    tsv = tmp_path / "validated.tsv"
    _write_tsv(tsv, [{"path": "missing.mp3", "sentence": "এক", "durationSec": 2}])
    with pytest.raises(ValueError, match="audio file is missing"):
        read_common_voice(tsv, clips, hours=1)


def test_write_manifest_and_cli(tmp_path: Path):
    out = tmp_path / "manifest.jsonl"
    report = write_manifest([CorpusRow("bn-1", "এক", "a.wav", 12.5)], out)
    assert report["utterances"] == 1
    assert report["hours"] == pytest.approx(12.5 / 3600, abs=1e-6)
    assert json.loads(out.read_text(encoding="utf-8"))["durationSec"] == 12.5

    clips = tmp_path / "clips"
    clips.mkdir()
    (clips / "a.wav").write_bytes(b"x")
    tsv = tmp_path / "validated.tsv"
    _write_tsv(tsv, [{"path": "a.wav", "sentence": "এক", "durationSec": 2}])
    out2 = tmp_path / "manifest2.jsonl"
    assert main(["--validated", str(tsv), "--clips", str(clips), "--out", str(out2), "--hours", "0.0005"]) == 0
    assert out2.is_file()
