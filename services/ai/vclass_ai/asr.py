"""Offline ASR through an explicitly installed whisper.cpp binary.

The repository ships no model weights. When an operator installs whisper.cpp and a model, this adapter
gives the rest of V-Class one narrow interface: audio file in, transcript out. The browser path still
uses the host Speech API; this is the offline path for a teacher machine that has the binary.

Licence: whisper.cpp is MIT; the Whisper model weights are MIT. Check the model card for the exact
version before redistribution.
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
        result = transcribe(args.audio, args.model, language=args.lang, executable=args.executable)
    except AsrUnavailable as exc:
        print(f"asr: {exc}")
        return 2
    print(json.dumps(result.__dict__, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
