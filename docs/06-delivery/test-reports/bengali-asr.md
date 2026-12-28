# Bengali ASR WER/CER — not measured

**Status: no number is published.** V-Class has a reproducible harness, a Common Voice manifest builder
and an optional whisper.cpp adapter, but this repository ships no ASR weights and no Bengali corpus audio.
A WER table without both would be a guess, so this report states the block instead.

## What exists

| Piece | File | What it proves |
|---|---|---|
| WER/CER scorer | `services/ai/vclass_ai/benchmark.py` | token/character Levenshtein, strict missing-hypothesis error, audio-hours report, `--require-hours` gate |
| 5-hour manifest builder | `services/ai/vclass_ai/corpus.py` | Common Voice TSV → JSONL, whole clips, duration total; refuses a short corpus |
| Offline adapter | `services/ai/vclass_ai/asr.py` | audio + whisper.cpp model → transcript; raises instead of inventing text |
| HTTP route | `POST /asr` in `vclass_ai/server.py` | loopback-only WAV upload, configured/unconfigured responses, 3 MB cap |
| Teacher recording | `VoicePanel`, `engine/offline-asr.ts` | 8 s 16 kHz WAV, then the same intent/validation path |

## Reproduce (operator supplies the data)

```bash
cd services/ai
python3 -m vclass_ai.corpus --validated cv-bn/validated.tsv --clips cv-bn/clips \
  --out eval/bn-math/manifest.jsonl --hours 5
VCLASS_ASR_BIN=/opt/whisper.cpp/build/bin/whisper-cli \
  python3 -m vclass_ai.asr --audio eval/bn-math/clips/u1.wav --model ggml-small.bin --lang bn
# write one {"id","transcript"} row per utterance, then:
python3 -m vclass_ai.benchmark --manifest eval/bn-math/manifest.jsonl \
  --hypotheses out/whisper-bn.jsonl --require-hours 5 --out out/bn-math-report.json
```

`--require-hours 5` returns exit 2 if the manifest is shorter than five hours. Only then may a WER/CER
number be copied into release notes, with the model name, corpus version and date.

## Licence notes

- Common Voice datasets: CC0 (check each release's dataset card).
- whisper.cpp: MIT; Whisper weights: MIT.
- `facebook/mms-tts-ben` (CC-BY-NC) and XTTS-v2 (CPML) remain prohibited; IndicF5 (MIT, gated) is the
  Bengali TTS candidate, not bundled.
