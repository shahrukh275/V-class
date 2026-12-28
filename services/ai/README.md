# V-Class AI service (optional)

Deterministic mathematics and a second opinion on unclear speech, on the teacher's own machine, offline.

The classroom does not need this. Without it, `apps/web` solves the maths a lesson meets constantly with
its exact rational engine, and every other feature is unchanged. With it:

- **calculus, cubics, equation pairs, substitution** — operations the TypeScript engine does not implement;
- **intent escalation** — a Bengali/English sentence the fast parser rejected is offered here once, and the
  classroom validates whatever comes back.

## Run it

```bash
cd services/ai
pip install -r requirements.txt      # sympy only
python3 -m vclass_ai.server --port 8790
curl -s http://127.0.0.1:8790/health
```

The Rust server starts it automatically when Python and SymPy are installed and proxies it at `/api/ai/*`
for the teacher's browser only; `--no-ai` skips it. The Windows installer carries a bundled Python + SymPy.

## API

| Route | Body | Answer |
|---|---|---|
| `GET /health` | — | `{"ok":true,"service":"vclass-ai","sympy":"1.14.0","ops":[…]}` |
| `POST /math` | `{"op":"solve","input":"x^2 + 5x + 6 = 0"}` | `{"ok":true,"outcome":{op,title,steps[{latex,note}],resultLatex}}` |
| `POST /intent` | `{"text":"এই রাশিটির সমাকলন করো x^2 + 1"}` | `{"ok":true,"action":{"kind":"MATH","op":"integrate","input":"x^2 + 1"}}` |

Operations: `solve`, `system`, `simplify`, `expand`, `factor`, `evaluate`, `differentiate`, `integrate`.

## Rules it follows

- **Exact, not approximate**: rationals and symbols, `x = 1/3` stays `\frac{1}{3}`.
- **Checked before answering**: roots are substituted back, factorisations re-expanded, antiderivatives
  differentiated. A failed check is an error, never a line on the board.
- **Refuses rather than guesses**: bad input, more than one unknown in a single equation, an exponent above
  12, or a name outside the allowed alphabet all raise `MathInputError`.
- **Proposes, never executes**: `/intent` returns an action *shape*; the classroom re-validates it.
- **Loopback only**: bound to `127.0.0.1`; the launcher's proxy refuses any peer that is not on this machine.

## ASR benchmark (no model bundled)

`vclass_ai/benchmark.py` scores a hypotheses file against a Bengali/English manifest and reports
**WER** and **CER**. It is a harness, not a recogniser: the repository still has no weights or corpus.

```bash
python3 -m vclass_ai.benchmark \
  --manifest eval/bn-math/manifest.jsonl \
  --hypotheses out/whisper-bn.jsonl \
  --out out/bn-math-report.json
```

Manifest rows: `{"id":"u1","audio":"u1.wav","transcript":"আজ আমরা ভগ্নাংশ শিখব","durationSec":4.2}`.
Hypothesis rows: `{"id":"u1","transcript":"আজ আমরা ভগ্নাংশ শিখব"}`. A missing hypothesis is an
error, not a silent zero. `--require-hours 5` refuses to publish a WER report from a shorter corpus.
The report names the harness so a WER claim cannot be mistaken for a bundled model.

Build a manifest from a downloaded Common Voice Bengali release (audio is not committed):

```bash
python3 -m vclass_ai.corpus --validated cv-bn/validated.tsv --clips cv-bn/clips \
  --out eval/bn-math/manifest.jsonl --hours 5
```

## Offline ASR adapter (weights not bundled)

`vclass_ai/asr.py` calls a whisper.cpp binary when one is installed:

```bash
VCLASS_ASR_BIN=/opt/whisper.cpp/build/bin/whisper-cli \
  python3 -m vclass_ai.asr --audio u1.wav --model ggml-small.bin --lang bn
```

It raises `AsrUnavailable` when the binary, model or transcript is missing; it does not guess. The
whisper.cpp binary and Whisper weights are MIT, but no weights ship here.

## Tests

```bash
cd services/ai && python3 -m pytest -q      # 46 tests
```
