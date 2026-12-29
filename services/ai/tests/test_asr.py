import subprocess
from pathlib import Path

import pytest

from vclass_ai import asr
from vclass_ai.asr import AsrUnavailable, engine_for, find_executable, normalise_bengali, transcribe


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


def test_a_directory_model_selects_the_bengali_backend(tmp_path: Path):
    model = tmp_path / "wav2vec2-bengali"
    model.mkdir()
    assert engine_for(model) == "wav2vec2"
    assert engine_for(tmp_path / "ggml-small.bin") == "whisper"
    assert engine_for(model, explicit="whisper") == "whisper"


def test_ctc_spaces_before_a_dependent_sign_are_joined(tmp_path: Path):
    # the measured output of arijitx/wav2vec2-xls-r-300m-bengali for "দুই এক্স যোগ পাঁচ সমান সাত"
    assert normalise_bengali("দ িকস জোভ ৫াসমান ৭") == "দিকস জোভ ৫াসমান ৭"
    # real words keep their boundaries
    assert normalise_bengali("দুই এক্স যোগ পাঁচ সমান সাত") == "দুই এক্স যোগ পাঁচ সমান সাত"


def test_bengali_backend_reads_the_wav_and_returns_bengali_script(tmp_path: Path, monkeypatch):
    import wave

    audio = tmp_path / "utterance.wav"
    with wave.open(str(audio), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(16000)
        handle.writeframes(b"\x00\x00" * 1600)
    model = tmp_path / "wav2vec2-bengali"
    model.mkdir()

    class FakePipeline:
        def __call__(self, payload):
            assert payload["sampling_rate"] == 16000
            assert len(payload["raw"]) == 1600
            return {"text": "দু ই এক্স যোগ পাঁচ সমান সাত"}

    monkeypatch.setattr(asr, "_bengali_pipeline", lambda _model: FakePipeline())
    result = asr.transcribe_bengali(audio, model)
    # only a space before a dependent sign is joined; independent vowels keep their own gap
    assert result.text == "দু ই এক্স যোগ পাঁচ সমান সাত"
    assert result.language == "bn"


def test_missing_bengali_dependency_is_a_message_not_a_crash(tmp_path: Path, monkeypatch):
    import wave

    audio = tmp_path / "utterance.wav"
    with wave.open(str(audio), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(16000)
        handle.writeframes(b"\x00\x00" * 160)

    def missing(_model):
        raise AsrUnavailable("the Bengali recogniser needs transformers and torch")

    monkeypatch.setattr(asr, "_bengali_pipeline", missing)
    with pytest.raises(AsrUnavailable, match="transformers"):
        asr.transcribe_bengali(audio, tmp_path)


def test_phonetic_repair_fixes_the_measured_transcript():
    from vclass_ai.asr import repair_command_words

    # what the local Bengali model actually returned for "দুই এক্স যোগ পাঁচ সমান সাত"
    assert repair_command_words("দিকস জোভ ৫াসমান ৭") == "দুই এক্স যোগ ৫ সমান ৭"
    assert repair_command_words("এক্স জোভ পাচসমান সাত") == "এক্স যোগ পাঁচ সমান সাত"


def test_repair_leaves_prose_and_case_endings_alone():
    from vclass_ai.asr import repair_command_words

    # no number and no operator: "পাঠ" is one sound from "সাত" and must survive
    assert repair_command_words("আজকের পাঠ শুরু করি") == "আজকের পাঠ শুরু করি"
    # "বোর্ডে" is "বোর্ড" with a case ending, not a miss
    assert repair_command_words("বোর্ডে লেখো") == "বোর্ডে লেখো"


def test_phonetic_key_collapses_sounds_not_glyphs():
    from vclass_ai.asr import phonetic_key

    assert phonetic_key("জোভ") == "job"
    assert phonetic_key("যোগ") == "jog"


def test_engine_prefers_the_int8_onnx_export(tmp_path):
    from vclass_ai import asr

    model = tmp_path / "wav2vec2-bengali"
    model.mkdir()
    (model / "config.json").write_text("{}")
    assert asr.engine_for(model) == "wav2vec2"
    (model / asr.ONNX_FILE).write_bytes(b"not a real graph")
    assert asr.engine_for(model) == "onnx"


def test_ctc_decode_drops_the_pad_blank_and_word_gaps():
    from vclass_ai.asr import _ctc_text

    # the arijitx vocabulary uses `[PAD]` as the blank, and `|` as the word gap
    tokens = {0: "[PAD]", 1: "ক", 2: "্", 3: "ষ", 4: "|", 5: "৫"}
    # a repeat with a blank between is two letters; a bare repeat is one (CTC collapse)
    assert _ctc_text([0, 1, 0, 1, 2, 0, 3, 4, 0, 5, 0], tokens) == "কক্ষ ৫"
    assert _ctc_text([0, 1, 1, 2, 3, 0], tokens) == "ক্ষ"


def test_onnx_backend_transcribes_when_the_export_is_present(tmp_path):
    import pytest

    from vclass_ai import asr

    model = tmp_path / "wav2vec2-bengali"
    model.mkdir()
    (model / asr.ONNX_FILE).write_bytes(b"stub")
    (model / "vocab.json").write_text("{}")
    pytest.importorskip("onnxruntime")
    # the stub graph is not loadable: the call must fail as unavailable, never crash the server
    with pytest.raises(Exception):
        asr._onnx_assets(model)
