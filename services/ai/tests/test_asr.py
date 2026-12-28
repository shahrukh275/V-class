import subprocess
from pathlib import Path

import pytest

from vclass_ai.asr import AsrUnavailable, find_executable, transcribe


def test_transcribe_calls_whisper_cpp_with_bengali_and_returns_text(tmp_path: Path):
    audio = tmp_path / "utterance.wav"
    model = tmp_path / "ggml-small.bin"
    audio.write_bytes(b"RIFF")
    model.write_bytes(b"model")
    seen: list[list[str]] = []

    def runner(argv, **kwargs):
        seen.append(argv)
        assert kwargs["capture_output"] is True
        return subprocess.CompletedProcess(argv, 0, stdout="  আমি  লিখছি \n", stderr="")

    result = transcribe(audio, model, language="bn", executable="/opt/whisper-cli", runner=runner)
    assert result.text == "আমি লিখছি"
    assert result.language == "bn"
    assert seen[0][:4] == ["/opt/whisper-cli", "-m", str(model), "-f"]
    assert seen[0][5:7] == ["-l", "bn"]


def test_missing_model_is_unavailable_not_an_empty_transcript(tmp_path: Path):
    audio = tmp_path / "utterance.wav"
    audio.write_bytes(b"RIFF")
    with pytest.raises(AsrUnavailable, match="model file"):
        transcribe(audio, tmp_path / "missing.bin", executable="/opt/whisper-cli")


def test_failed_binary_is_reported_with_stderr(tmp_path: Path):
    audio = tmp_path / "utterance.wav"
    model = tmp_path / "model.bin"
    audio.write_bytes(b"RIFF")
    model.write_bytes(b"model")

    def runner(argv, **kwargs):
        return subprocess.CompletedProcess(argv, 1, stdout="", stderr="cannot load model")

    with pytest.raises(AsrUnavailable, match="cannot load model"):
        transcribe(audio, model, executable="/opt/whisper-cli", runner=runner)


def test_explicit_binary_wins_and_env_is_used(monkeypatch):
    assert find_executable("/opt/my-whisper") == "/opt/my-whisper"
    monkeypatch.setenv("VCLASS_ASR_BIN", "/opt/env-whisper")
    assert find_executable() == "/opt/env-whisper"
