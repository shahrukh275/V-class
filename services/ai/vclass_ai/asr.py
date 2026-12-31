"""Offline ASR: one narrow interface, two backends.

`wav2vec2` (a Bengali CTC model through transformers) is the default for a Bengali classroom, because
stock Whisper transliterates Bengali into Latin letters or the wrong Indic script — measured here on a
synthetic sentence: whisper-tiny produced "Duik's job patch shaman shad", whisper-small produced
Telugu/Gurmukhi glyphs, while `arijitx/wav2vec2-xls-r-300m-bengali` produced Bengali script
("দ িকস জোভ ৫াসমান ৭" for "দুই এক্স যোগ পাঁচ সমান সাত") in about one second on CPU. `whisper` stays
for English and for an operator who already has a whisper.cpp model.

No weights are in the repository. The model directory (wav2vec2) or the ggml file (whisper) is fetched
by `scripts/fetch-asr-model.mjs` into `models/`, and the Rust server points this service at it.

Licence: whisper.cpp MIT, Whisper weights MIT; arijitx/wav2vec2-xls-r-300m-bengali is Apache-2.0. The
Bengali accuracy of either backend is not a published number until the benchmark in
`vclass_ai/benchmark.py` is run on real classroom audio.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Callable


class AsrUnavailable(RuntimeError):
    """No binary/model is installed, or the recogniser failed."""


@dataclass(frozen=True)
class AsrResult:
    text: str
    language: str
    model: str
    latency_ms: int
    confidence: float | None = None
    low_confidence: bool = False


ONNX_FILE = "model_int8.onnx"
LOW_CONFIDENCE = 0.55


def engine_for(model: Path | None, explicit: str | None = None) -> str:
    """`onnx` for an int8 model file, `wav2vec2` for a model directory, `whisper` for a ggml file."""
    if explicit and explicit.strip():
        return explicit.strip().lower()
    env = os.environ.get("VCLASS_ASR_ENGINE", "").strip().lower()
    if env in ("onnx", "wav2vec2", "whisper"):
        return env
    if model is not None and model.is_dir():
        # the int8 export is 357 MB against 1.2 GB of PyTorch weights, and needs no torch at all:
        # prefer it whenever the fetch script has produced it
        return "onnx" if (model / ONNX_FILE).is_file() else "wav2vec2"
    return "whisper"


_WAV2VEC2 = None  # (path, pipeline); a 300M model is loaded once per process


def _bengali_pipeline(model: Path):
    global _WAV2VEC2
    if _WAV2VEC2 and _WAV2VEC2[0] == str(model):
        return _WAV2VEC2[1]
    try:
        from transformers import pipeline  # type: ignore
    except ImportError as exc:  # the optional heavy dependency is not installed
        raise AsrUnavailable(
            "the Bengali recogniser needs transformers and torch; install services/ai/requirements-asr.txt"
        ) from exc
    try:
        recogniser = pipeline("automatic-speech-recognition", model=str(model))
    except Exception as exc:  # a broken download must read as a message, not a stack trace
        raise AsrUnavailable(f"the Bengali recogniser could not load: {exc}") from exc
    _WAV2VEC2 = (str(model), recogniser)
    return recogniser


def _read_wav(audio: Path) -> tuple[list[float], int]:
    try:
        import soundfile  # type: ignore
    except ImportError:
        # the browser always sends 16 kHz PCM16; parse the WAV header by hand so soundfile stays optional
        import wave

        with wave.open(str(audio), "rb") as handle:
            frames = handle.readframes(handle.getnframes())
            rate = handle.getframerate()
        import array

        samples = array.array("h")
        samples.frombytes(frames)
        values = [value / 32768.0 for value in samples]
        try:
            import numpy  # transformers needs an ndarray; numpy ships with torch

            return numpy.asarray(values, dtype="float32"), rate
        except ImportError:
            return values, rate
    data, rate = soundfile.read(str(audio), dtype="float32")
    if getattr(data, "ndim", 1) > 1:
        data = data.mean(axis=1)
    return data, int(rate)


def transcribe_bengali(audio: Path, model: Path, *, language: str = "bn", timeout: int = 180) -> AsrResult:
    if not audio.is_file():
        raise AsrUnavailable(f"audio file was not found: {audio}")
    if not model.is_dir():
        raise AsrUnavailable(f"the Bengali model directory was not found: {model}")
    recogniser = _bengali_pipeline(model)
    samples, rate = _read_wav(audio)
    if len(samples) == 0:
        raise AsrUnavailable("the recording is empty")
    started = time.perf_counter()
    try:
        out = recogniser({"raw": samples, "sampling_rate": rate})
    except Exception as exc:
        raise AsrUnavailable(f"the Bengali recogniser failed: {exc}") from exc
    elapsed = int((time.perf_counter() - started) * 1000)
    text = repair_command_words(normalise_bengali(str(out.get("text") or "")))
    if not text:
        raise AsrUnavailable("the recogniser returned an empty transcript")
    return AsrResult(text=text, language=language, model=str(model), latency_ms=elapsed)


def normalise_bengali(text: str) -> str:
    """CTC output arrives with spaces inside words ("দ িকস"); join the pieces, keep word gaps.

    Only a space *before a dependent sign* (matra, hasant, nukta) is an artefact — no Bengali word
    starts with one — so that space is removed and everything else is left alone.
    """
    import re

    cleaned = re.sub(r"\s+", " ", text).strip()
    cleaned = re.sub(r"(?<=[\u0980-\u09FF])\s+(?=[\u09BC\u09BE-\u09CD\u09D7\u09E2\u09E3])", "", cleaned)
    return cleaned.strip()


# The words a spoken maths lesson actually needs. A CTC model without a language model produces
# near-misses ("জোভ" for "যোগ"), so a token one edit away from a command word is repaired; nothing
# further is touched, because a wrong guess is worse than a miss.
MATH_WORDS = (
    "যোগ বিয়োগ গুণ ভাগ সমান সমাধান মুছে লেখো দেখাও এক্স দুই তিন চার পাঁচ ছয় সাত আট নয় দশ "
    "শূন্য বিন্দু শত হাজার উত্তর প্রশ্ন বোর্ড"
).split()


# Bengali letters that a CTC model confuses with each other sound the same or nearly so. Comparing
# the *sound* instead of the glyph turns "জোভ" into a one-step miss of "যোগ" (j-o-b vs j-o-g) while
# leaving an unrelated word alone.
_PHONETIC = {
    "অ": "o", "আ": "a", "ই": "i", "ঈ": "i", "উ": "u", "ঊ": "u", "ঋ": "ri", "এ": "e", "ঐ": "oi",
    "ও": "o", "ঔ": "ou",
    "ক": "k", "খ": "k", "গ": "g", "ঘ": "g", "ঙ": "ng",
    "চ": "c", "ছ": "c", "জ": "j", "ঝ": "j", "ঞ": "n",
    "ট": "t", "ঠ": "t", "ড": "d", "ঢ": "d", "ণ": "n",
    "ত": "t", "থ": "t", "দ": "d", "ধ": "d", "ন": "n",
    "প": "p", "ফ": "p", "ব": "b", "ভ": "b", "ম": "m",
    "য": "j", "র": "r", "ল": "l", "শ": "s", "ষ": "s", "স": "s", "হ": "h",
    "ড়": "r", "ঢ়": "r", "য়": "y", "ৎ": "t", "ং": "ng", "ঃ": "h", "ঁ": "n",
    "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e", "ৈ": "oi",
    "ো": "o", "ৌ": "ou", "ৗ": "ou", "্": "", "়": "",
    "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4", "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
}


def phonetic_key(word: str) -> str:
    """A rough sound skeleton: enough to compare two Bengali words, never shown to anyone."""
    return "".join(_PHONETIC.get(ch, ch) for ch in word)


def _distance(left: str, right: str) -> int:
    if abs(len(left) - len(right)) > 2:
        return 3
    previous = list(range(len(right) + 1))
    for i, a in enumerate(left, 1):
        current = [i]
        for j, b in enumerate(right, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a != b)))
        previous = current
    return previous[-1]


def _closest(token: str, vocabulary: tuple[str, ...], limit: int) -> tuple[str | None, int]:
    key = phonetic_key(token)
    best: str | None = None
    best_distance = limit + 1
    for word in vocabulary:
        distance = _distance(key, phonetic_key(word))
        if distance < best_distance:
            best, best_distance = word, distance
    return (best, best_distance) if best_distance <= limit else (None, best_distance)


def repair_command_words(text: str, vocabulary: tuple[str, ...] = tuple(MATH_WORDS)) -> str:
    """Undo the recogniser's near-misses on the command vocabulary, and detach digits from words.

    Comparison is phonetic, because the model's misses are the letters that sound alike ("জোভ" for
    "যোগ"). A token that is two glued words ("পাচসমান") is split when both halves are known words.
    Nothing outside the vocabulary is rewritten: a wrong guess is worse than a miss.
    """
    import re

    # "৫াসমান" is a digit glued to the next word by an orphan matra; the matra belongs to nothing
    text = re.sub(r"(?<=[\u09E6-\u09EF])[\u09BE-\u09CD]+", "", text)
    text = re.sub(r"(?<=[\u09E6-\u09EF])(?=[\u0980-\u09FF])", " ", text)
    # Prose must survive untouched: a lesson sentence that carries no number and no operator word
    # ("আজকের পাঠ শুরু করি") is not repaired at all, because "পাঠ" is one sound from "সাত".
    operators = {"যোগ", "বিয়োগ", "গুণ", "ভাগ", "সমান", "এক্স", "সমাধান", "মুছে", "লেখো"}
    words = text.split()
    limit = 1 if any(ch.isdigit() for ch in text) or any(word in operators for word in words) else 0
    tokens: list[str] = []
    for token in words:
        # a case ending is the same word ("বোর্ডে" is "বোর্ড" + "ে"), and a two-letter fragment is
        # too short to compare — both stay exactly as the recogniser heard them
        if (
            token in vocabulary
            or any(ch.isdigit() for ch in token)
            or len(token) < 3
            or any(token.startswith(word) for word in vocabulary if len(word) >= 3)
        ):
            tokens.append(token)
            continue
        if limit == 0:
            tokens.append(token)
            continue
        best, _ = _closest(token, vocabulary, limit)
        if best:
            tokens.append(best)
            continue
        split = None
        if len(token) >= 4:
            for cut in range(2, len(token) - 1):
                left, _ = _closest(token[:cut], vocabulary, limit)
                right, _ = _closest(token[cut:], vocabulary, limit)
                if left and right:
                    split = (left, right)
                    break
        if split:
            tokens.extend(split)
        else:
            tokens.append(token)
    return " ".join(tokens)


_ONNX = None  # (path, session, tokens)


def _onnx_assets(model: Path):
    """Load the int8 graph and the vocabulary once per process."""
    global _ONNX
    path = model / ONNX_FILE
    if _ONNX and _ONNX[0] == path:
        return _ONNX[1], _ONNX[2]
    try:
        import onnxruntime  # type: ignore
    except ImportError as exc:  # pragma: no cover - the installer ships it
        raise AsrUnavailable("onnxruntime is not installed; run pip install onnxruntime") from exc
    vocab = json.loads((model / "vocab.json").read_text(encoding="utf-8"))
    tokens = {index: token for token, index in vocab.items()}
    session = onnxruntime.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    _ONNX = (path, session, tokens)
    return session, tokens


# The arijitx Bengali model uses `[PAD]` as its CTC blank, not `<pad>`: treating 0 as the blank leaves
# a `[PAD]` between every character. Both spellings are skipped, as are the sequence markers.
_SPECIAL = {"<pad>", "[PAD]", "<s>", "</s>", "<unk>", "[UNK]"}


def _ctc_text(ids, tokens: dict[int, str]) -> str:
    """Collapse a CTC path into text: drop blanks and repeats, `|` is a word gap."""
    out: list[str] = []
    previous = None
    for index in ids:
        value = int(index)
        if value != previous:
            token = tokens.get(value, "")
            if token not in _SPECIAL:
                out.append(token)
        previous = value
    return "".join(out).replace("|", " ").strip()


def transcribe_onnx(audio: Path, model: Path, *, language: str = "bn") -> AsrResult:
    """Bengali transcription without torch: numpy preprocessing + an int8 ONNX graph."""
    try:
        import numpy  # type: ignore
    except ImportError as exc:  # pragma: no cover
        raise AsrUnavailable("numpy is required for the onnx backend") from exc
    if not audio.is_file():
        raise AsrUnavailable(f"audio file was not found: {audio}")
    session, tokens = _onnx_assets(model)
    samples, rate = _read_wav(audio)
    values = numpy.asarray(samples, dtype="float32")
    if values.ndim > 1:
        values = values.mean(axis=1)
    if rate != 16000 and len(values):
        target = max(1, int(len(values) * 16000 / rate))
        values = numpy.interp(numpy.linspace(0, len(values) - 1, target), numpy.arange(len(values)), values).astype("float32")
    # Wav2Vec2FeatureExtractor with do_normalize: zero mean, unit variance over the whole clip
    values = (values - values.mean()) / numpy.sqrt(values.var() + 1e-7)
    started = time.perf_counter()
    logits = session.run(None, {"input_values": values[None, :]})[0]
    ids = logits.argmax(-1)[0]
    text = _ctc_text(ids, tokens)
    # The CTC peak probability is a useful "did the recogniser hesitate?" marker, not a WER.
    shifted = logits[0] - logits[0].max(axis=-1, keepdims=True)
    probabilities = numpy.exp(shifted)
    probabilities /= probabilities.sum(axis=-1, keepdims=True)
    peaks = probabilities.max(axis=-1)
    blank_ids = {index for index, token in tokens.items() if token in _SPECIAL}
    spoken = [peak for index, peak in zip(ids, peaks) if int(index) not in blank_ids]
    confidence = float(sum(spoken) / len(spoken)) if spoken else 0.0
    elapsed = int((time.perf_counter() - started) * 1000)
    return AsrResult(
        text=text,
        language=language,
        model=f"{model.name}/{ONNX_FILE}",
        latency_ms=elapsed,
        confidence=round(confidence, 3),
        low_confidence=confidence < LOW_CONFIDENCE,
    )


def transcribe_any(audio: Path, model: Path, *, language: str = "bn", executable: str | None = None) -> AsrResult:
    """Dispatch to the backend the model shape asks for."""
    engine = engine_for(model)
    if engine == "onnx":
        return transcribe_onnx(audio, model, language=language)
    if engine == "wav2vec2":
        return transcribe_bengali(audio, model, language=language)
    return transcribe(audio, model, language=language, executable=executable)


def find_executable(explicit: str | None = None) -> str | None:
    if explicit:
        return explicit
    env = os.environ.get("VCLASS_ASR_BIN", "").strip()
    if env:
        return env
    for name in ("whisper-cli", "whisper.cpp", "whisper"):
        found = shutil.which(name)
        if found:
            return found
    return None


def transcribe(
    audio: Path,
    model: Path,
    *,
    language: str = "bn",
    executable: str | None = None,
    timeout: int = 180,
    runner: Callable[..., subprocess.CompletedProcess] = subprocess.run,
) -> AsrResult:
    if not audio.is_file():
        raise AsrUnavailable(f"audio file was not found: {audio}")
    if not model.is_file():
        raise AsrUnavailable(f"model file was not found: {model}")
    command = find_executable(executable)
    if not command:
        raise AsrUnavailable("whisper.cpp is not installed; set VCLASS_ASR_BIN or put whisper-cli on PATH")
    argv = [command, "-m", str(model), "-f", str(audio), "-l", language, "-nt"]
    started = time.perf_counter()
    try:
        completed = runner(argv, capture_output=True, text=True, timeout=timeout)
    except (OSError, subprocess.SubprocessError) as exc:
        raise AsrUnavailable(f"whisper.cpp could not run: {exc}") from exc
    elapsed = int((time.perf_counter() - started) * 1000)
    if completed.returncode != 0:
        detail = (completed.stderr or "").strip().splitlines()
        raise AsrUnavailable(f"whisper.cpp failed: {detail[-1] if detail else completed.returncode}")
    text = " ".join((completed.stdout or "").split())
    if not text:
        raise AsrUnavailable("whisper.cpp returned an empty transcript")
    return AsrResult(text=text, language=language, model=str(model), latency_ms=elapsed)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Transcribe one audio file with offline whisper.cpp.")
    parser.add_argument("--audio", type=Path, required=True)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--lang", default="bn")
    parser.add_argument("--bin", dest="executable", default=None)
    args = parser.parse_args(argv)
    try:
        result = transcribe_any(args.audio, args.model, language=args.lang, executable=args.executable)
    except AsrUnavailable as exc:
        print(f"asr: {exc}")
        return 2
    print(json.dumps(result.__dict__, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
