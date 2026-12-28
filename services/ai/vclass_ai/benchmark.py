"""Word/character error rates for an offline Bengali/English ASR run.

This is a harness, not a model. It scores a hypotheses file against a manifest so a Bengali WER/CER
claim can be reproduced; the repository still ships no ASR weights or corpus.
"""

from __future__ import annotations

import argparse
import json
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path


def normalise(text: str) -> str:
    """NFC, lower case, punctuation removed, whitespace collapsed; maths symbols stay."""
    text = unicodedata.normalize("NFC", text).lower()
    kept = [ch for ch in text if not unicodedata.category(ch).startswith("P") and unicodedata.category(ch) != "So"]
    return " ".join("".join(kept).split())


def _distance(reference: list[str], hypothesis: list[str]) -> int:
    """Levenshtein distance over tokens (words) or characters."""
    previous = list(range(len(hypothesis) + 1))
    for i, ref in enumerate(reference, start=1):
        current = [i]
        for j, hyp in enumerate(hypothesis, start=1):
            current.append(min(current[-1] + 1, previous[j] + 1, previous[j - 1] + (ref != hyp)))
        previous = current
    return previous[-1]


def word_error_rate(reference: str, hypothesis: str) -> float:
    ref, hyp = normalise(reference).split(), normalise(hypothesis).split()
    if not ref:
        return 0.0 if not hyp else 1.0
    return _distance(ref, hyp) / len(ref)


def character_error_rate(reference: str, hypothesis: str) -> float:
    ref = list(normalise(reference).replace(" ", ""))
    hyp = list(normalise(hypothesis).replace(" ", ""))
    if not ref:
        return 0.0 if not hyp else 1.0
    return _distance(ref, hyp) / len(ref)


@dataclass(frozen=True)
class Utterance:
    id: str
    transcript: str


def read_jsonl(path: Path) -> list[dict]:
    rows: list[dict] = []
    with path.open(encoding="utf-8") as handle:
        for number, line in enumerate(handle, start=1):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{number}: {exc}") from exc
            if not isinstance(row, dict):
                raise ValueError(f"{path}:{number}: every line must be a JSON object")
            rows.append(row)
    return rows


def load_manifest(path: Path) -> list[Utterance]:
    out: list[Utterance] = []
    seen: set[str] = set()
    for row in read_jsonl(path):
        uid = str(row.get("id", "")).strip()
        transcript = str(row.get("transcript", ""))
        if not uid or not transcript.strip():
            raise ValueError(f"{path}: every utterance needs id and transcript")
        if uid in seen:
            raise ValueError(f"{path}: duplicate id {uid}")
        seen.add(uid)
        out.append(Utterance(uid, transcript))
    if not out:
        raise ValueError(f"{path}: manifest is empty")
    return out


def score(manifest: list[Utterance], hypotheses: dict[str, str]) -> dict:
    rows = []
    total_words = 0
    total_word_errors = 0.0
    total_chars = 0
    total_char_errors = 0.0
    missing: list[str] = []
    for item in manifest:
        if item.id not in hypotheses:
            missing.append(item.id)
            continue
        hyp = hypotheses[item.id]
        words = len(normalise(item.transcript).split())
        chars = len(normalise(item.transcript).replace(" ", ""))
        row_wer = word_error_rate(item.transcript, hyp)
        row_cer = character_error_rate(item.transcript, hyp)
        total_words += words
        total_chars += chars
        total_word_errors += row_wer * words
        total_char_errors += row_cer * chars
        rows.append({"id": item.id, "wer": round(row_wer, 6), "cer": round(row_cer, 6)})
    if missing:
        raise ValueError(f"hypotheses missing {len(missing)} utterance(s): {', '.join(missing[:5])}")
    return {
        "utterances": len(rows),
        "words": total_words,
        "wer": round(total_word_errors / total_words, 6) if total_words else 0.0,
        "cer": round(total_char_errors / total_chars, 6) if total_chars else 0.0,
        "perUtterance": rows,
        "note": "Measured by this harness; it does not imply a bundled model or a Bengali accuracy claim.",
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Score ASR hypotheses against a Bengali/English manifest.")
    parser.add_argument("--manifest", type=Path, required=True, help="JSONL with {id, transcript, audio}")
    parser.add_argument("--hypotheses", type=Path, required=True, help="JSONL with {id, transcript}")
    parser.add_argument("--out", type=Path, help="write the JSON report here instead of stdout")
    args = parser.parse_args(argv)
    try:
        manifest = load_manifest(args.manifest)
        hypotheses = {}
        for row in read_jsonl(args.hypotheses):
            uid = str(row.get("id", "")).strip()
            if not uid or "transcript" not in row:
                raise ValueError(f"{args.hypotheses}: every row needs id and transcript")
            hypotheses[uid] = str(row["transcript"])
        report = score(manifest, hypotheses)
    except (OSError, ValueError) as exc:
        print(f"benchmark: {exc}", file=sys.stderr)
        return 2
    text = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
