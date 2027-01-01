"""One command from a folder of classroom audio to a published WER report.

The teacher drops `lesson-01.wav` beside `lesson-01.txt` (what was actually said), and this builds the manifest
the harness needs, transcribes with whichever offline backend the model directory holds, scores every utterance
and writes a Markdown report. It refuses loudly when it cannot measure, because a guessed number is worse than no
number (ADR-114).
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

from .benchmark import character_error_rate, normalise, word_error_rate
from .corpus import _probe_duration

AUDIO_SUFFIXES = (".wav", ".flac", ".mp3", ".m4a", ".ogg")


@dataclass(frozen=True)
class Pair:
    id: str
    audio: Path
    transcript: str


@dataclass(frozen=True)
class UtteranceScore:
    id: str
    reference: str
    hypothesis: str
    wer: float
    cer: float
    duration_sec: float


def pair_folder(folder: Path) -> list[Pair]:
    """One pair per audio file that has a transcript beside it, in name order."""
    if not folder.is_dir():
        raise FileNotFoundError(f"not a folder: {folder}")
    pairs: list[Pair] = []
    for audio in sorted(folder.iterdir()):
        if audio.suffix.lower() not in AUDIO_SUFFIXES:
            continue
        text_file = audio.with_suffix(".txt")
        if not text_file.exists():
            continue
        transcript = text_file.read_text(encoding="utf-8").strip()
        if not transcript:
            continue
        pairs.append(Pair(id=audio.stem, audio=audio, transcript=transcript))
    return pairs


def score_pairs(pairs: list[Pair], hypotheses: dict[str, str], durations: dict[str, float] | None = None) -> list[UtteranceScore]:
    scores: list[UtteranceScore] = []
    for pair in pairs:
        hypothesis = hypotheses.get(pair.id, "")
        scores.append(
            UtteranceScore(
                id=pair.id,
                reference=pair.transcript,
                hypothesis=hypothesis,
                wer=word_error_rate(pair.transcript, hypothesis),
                cer=character_error_rate(pair.transcript, hypothesis),
                duration_sec=float((durations or {}).get(pair.id, 0.0)),
            )
        )
    return scores


def summarise(scores: list[UtteranceScore]) -> dict:
    """Length-weighted WER/CER, which is what a corpus WER means; the mean of per-line rates is not."""
    reference_words = sum(len(normalise(score.reference).split()) for score in scores)
    reference_chars = sum(len(normalise(score.reference).replace(" ", "")) for score in scores)
    weighted_wer = (
        sum(score.wer for score in scores) / len(scores) if scores and reference_words == 0 else
        sum(score.wer * len(normalise(score.reference).split()) for score in scores) / reference_words if reference_words else 0.0
    )
    weighted_cer = (
        sum(score.cer for score in scores) / len(scores) if scores and reference_chars == 0 else
        sum(score.cer * len(normalise(score.reference).replace(" ", "")) for score in scores) / reference_chars if reference_chars else 0.0
    )
    return {
        "utterances": len(scores),
        "audioHours": round(sum(score.duration_sec for score in scores) / 3600, 3),
        "words": reference_words,
        "wer": round(weighted_wer, 4),
        "cer": round(weighted_cer, 4),
        "worst": sorted(scores, key=lambda score: score.wer, reverse=True)[:5],
    }


def verdict(wer: float) -> str:
    """The decision gate the roadmap commits to, in words a school can read."""
    if wer < 0.15:
        return "usable — a teacher's words reach the board (WER < 15 %)"
    if wer < 0.30:
        return "needs repair — fix the lexicon and the phrasing repair, then measure again (15–30 %)"
    return "not usable yet — the words are not reaching the board; change the model before adding voice features (>30 %)"


def markdown_report(summary: dict, engine: str, language: str) -> str:
    lines = [
        "# Bengali speech report",
        "",
        f"- engine: **{engine}**",
        f"- language: **{language}**",
        f"- utterances: **{summary['utterances']}**",
        f"- audio: **{summary['audioHours']} h**",
        f"- words scored: **{summary['words']}**",
        f"- **WER: {summary['wer'] * 100:.1f} %**",
        f"- **CER: {summary['cer'] * 100:.1f} %**",
        "",
        f"Verdict: **{verdict(summary['wer'])}**",
        "",
        "## Worst lines",
        "",
        "| # | said | wrote | WER |",
        "|---|---|---|---|",
    ]
    for index, score in enumerate(summary["worst"], start=1):
        said = score.reference.replace("|", "/")
        wrote = (score.hypothesis or "—").replace("|", "/")
        lines.append(f"| {index} | {said} | {wrote} | {score.wer * 100:.0f} % |")
    lines += [
        "",
        "## What this number is not",
        "",
        "It is the measured error of one recogniser on this audio. It is not a claim about another accent, another "
        "microphone, or a different room. Publish the audio hours with the number, or the number means nothing.",
    ]
    return "\n".join(lines) + "\n"


def transcribe_folder(pairs: list[Pair], model: Path, language: str = "bn") -> tuple[dict[str, str], str]:
    from .asr import engine_for, transcribe_any

    engine = engine_for(model)
    hypotheses: dict[str, str] = {}
    for pair in pairs:
        result = transcribe_any(pair.audio, model, language=language)
        hypotheses[pair.id] = getattr(result, "text", "") or ""
    return hypotheses, engine


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Score Bengali classroom audio and write a WER report")
    parser.add_argument("--audio-dir", type=Path, required=True, help="folder of lesson.wav + lesson.txt pairs")
    parser.add_argument("--model", type=Path, help="the ASR model directory (omit with --hypotheses)")
    parser.add_argument("--hypotheses", type=Path, help="JSON {id: text} already recognised, to score without a model")
    parser.add_argument("--language", default="bn")
    parser.add_argument("--min-hours", type=float, default=0.0, help="refuse to publish a report below this many hours")
    parser.add_argument("--out", type=Path, help="write the Markdown report here as well as JSON")
    parser.add_argument("--json", type=Path, help="write the machine-readable result here")
    args = parser.parse_args(argv)

    pairs = pair_folder(args.audio_dir)
    if not pairs:
        print("no audio + transcript pairs found: every lesson.wav needs a lesson.txt beside it", file=sys.stderr)
        return 2

    durations = {}
    for pair in pairs:
        try:
            durations[pair.id] = _probe_duration(pair.audio)
        except Exception:
            durations[pair.id] = 0.0

    if args.hypotheses:
        hypotheses = json.loads(args.hypotheses.read_text(encoding="utf-8"))
        engine = "given"
    else:
        if not args.model:
            print("give --model <dir> or --hypotheses <file>", file=sys.stderr)
            return 2
        hypotheses, engine = transcribe_folder(pairs, args.model, args.language)

    summary = summarise(score_pairs(pairs, hypotheses, durations))
    if summary["audioHours"] < args.min_hours:
        print(
            f"refusing to publish: {summary['audioHours']} h of audio is below the {args.min_hours} h asked for",
            file=sys.stderr,
        )
        return 3

    report = markdown_report(summary, engine, args.language)
    if args.json:
        payload = {
            "engine": engine,
            "language": args.language,
            "summary": {key: value for key, value in summary.items() if key != "worst"},
            "utterances": [asdict(score) for score in score_pairs(pairs, hypotheses, durations)],
        }
        payload["summary"]["verdict"] = verdict(summary["wer"])
        args.json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    if args.out:
        args.out.write_text(report, encoding="utf-8")
    print(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
