"""Build a reproducible Bengali/English ASR manifest from Common Voice.

The repository does not carry the audio: Common Voice is downloaded by the operator. This tool turns
the downloaded validated TSV into the JSONL manifest the benchmark reads, and refuses to call a corpus
"five hours" unless the durations add up.

Licence note: Mozilla Common Voice datasets are released under CC0. Check the dataset card for the
version you download before redistributing audio.
"""

from __future__ import annotations

import argparse
import csv
import json
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class CorpusRow:
    id: str
    transcript: str
    audio: str
    duration_sec: float


def _duration(row: dict[str, str]) -> float | None:
    for key in ("durationSec", "duration_sec", "duration_ms", "duration"):
        raw = row.get(key)
        if raw is None or str(raw).strip() == "":
            continue
        try:
            value = float(str(raw).strip())
        except ValueError as exc:
            raise ValueError(f"invalid duration {raw!r}") from exc
        if value <= 0:
            raise ValueError(f"duration must be positive, got {value}")
        # Common Voice's `duration` column is milliseconds; a prepared manifest may use `durationSec`.
        if key in ("duration_ms", "duration"):
            return value / 1000
        return value
    return None


def _probe_duration(audio: Path) -> float:
    """Common Voice's validated.tsv has no duration column; ffprobe reads the clip instead."""
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        raise ValueError("no duration column and ffprobe is not installed; add durationSec or install ffmpeg")
    completed = subprocess.run(
        [
            ffprobe,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(audio),
        ],
        capture_output=True,
        text=True,
        timeout=30,
    )
    if completed.returncode != 0:
        raise ValueError(f"ffprobe could not read {audio}: {(completed.stderr or '').strip()}")
    try:
        value = float((completed.stdout or "").strip())
    except ValueError as exc:
        raise ValueError(f"ffprobe returned no duration for {audio}") from exc
    if value <= 0:
        raise ValueError(f"ffprobe returned a non-positive duration for {audio}")
    return value


def read_common_voice(
    validated: Path,
    clips: Path,
    *,
    hours: float = 5.0,
    language: str = "bn",
) -> list[CorpusRow]:
    """Read validated.tsv and select whole clips until `hours` are covered."""
    if hours <= 0:
        raise ValueError("hours must be positive")
    if not validated.is_file():
        raise ValueError(f"{validated}: validated.tsv was not found")
    if not clips.is_dir():
        raise ValueError(f"{clips}: clips directory was not found")

    selected: list[CorpusRow] = []
    total = 0.0
    seen: set[str] = set()
    with validated.open(encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle, delimiter="\t")
        for number, row in enumerate(reader, start=2):
            raw_path = (row.get("path") or "").strip()
            sentence = (row.get("sentence") or "").strip()
            if not raw_path or not sentence:
                continue
            if raw_path in seen:
                raise ValueError(f"{validated}:{number}: duplicate clip {raw_path}")
            seen.add(raw_path)
            audio = clips / raw_path
            if not audio.is_file():
                raise ValueError(f"{validated}:{number}: audio file is missing: {audio}")
            duration = _duration(row)
            if duration is None:
                duration = _probe_duration(audio)
            selected.append(
                CorpusRow(
                    id=f"{language}-{len(selected) + 1:05d}",
                    transcript=sentence,
                    audio=str(audio),
                    duration_sec=duration,
                )
            )
            total += duration
            if total >= hours * 3600:
                return selected
    raise ValueError(f"only {total / 3600:.2f} h of usable audio; need {hours:.2f} h")


def write_manifest(rows: list[CorpusRow], out: Path) -> dict:
    if not rows:
        raise ValueError("cannot write an empty manifest")
    total = sum(row.duration_sec for row in rows)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8") as handle:
        for row in rows:
            handle.write(
                json.dumps(
                    {
                        "id": row.id,
                        "transcript": row.transcript,
                        "audio": row.audio,
                        "durationSec": row.duration_sec,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            )
    return {"utterances": len(rows), "hours": round(total / 3600, 6), "manifest": str(out)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build a Bengali ASR manifest from Common Voice.")
    parser.add_argument("--validated", type=Path, required=True, help="validated.tsv from Common Voice")
    parser.add_argument("--clips", type=Path, required=True, help="downloaded clips directory")
    parser.add_argument("--out", type=Path, required=True, help="JSONL manifest to write")
    parser.add_argument("--hours", type=float, default=5.0, help="minimum audio hours (default 5)")
    parser.add_argument("--lang", default="bn", help="id prefix (default bn)")
    args = parser.parse_args(argv)
    try:
        rows = read_common_voice(args.validated, args.clips, hours=args.hours, language=args.lang)
        report = write_manifest(rows, args.out)
    except (OSError, ValueError) as exc:
        print(f"corpus: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(report, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
