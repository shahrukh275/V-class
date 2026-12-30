# AI Pipeline — Speech to Action

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | Design + targets. **No WER/CER benchmark on real classroom speech has been run.** Every accuracy/latency figure below is a target or an assumption unless marked measured. Implemented today: browser Speech API (default), an optional whisper.cpp `POST /asr` route, and an optional Bengali wav2vec2 int8 ONNX graph; the source checkout bundles no weights, the Windows workflow optionally does (ADR-070). |
| Service | `services/ai` (Python/FastAPI + gRPC, workers with GPU or CPU profiles) |

---

## 1. Non-negotiable properties

1. The model **proposes**; the server **disposes**. No model output reaches the board without passing
   registry validation.
2. Maths truth is SymPy. The LLM never computes.
3. Only the teacher's control track is subscribed. Student audio is physically out of scope.
4. Every stage is independently testable, measurable, and replaceable (model swaps must not touch the
   board code).
5. Degradation is explicit: when a model is unavailable, the system says so and keeps the class going.

## 2. Pipeline stages

```
  audio (48k → 16k mono, RNNoise optional)
     │
 [1] VAD + endpointing        Silero VAD, CPU              target 30–80 ms
     │
 [2] ASR (streaming)          faster-whisper large-v3 (GPU) │ IndicConformer (bn) │ tiny int8 CPU
     │                          partials every 200–300 ms   target final 250–500 ms after endpoint
 [3] Speaker verify           ECAPA-TDNN 192-d, CPU         target 40–80 ms (on 1.5–2 s window)
     │                          (teacher vs enrolled embedding, per command, not per frame)
 [4] Language ID / lock       script + n-gram + lock override   target <5 ms
     │
 [5] Stop-phrase check        exact/normalised matcher       target <5 ms   ← short-circuits
     │
 [6] Normalise                bn/en digits, units, math words, punctuation commands  <10 ms
     │
 [7] Intent resolve           alias exact → normalised → fuzzy → embedding nearest
     │                          rules first, small LLM fallback    target 30–150 ms
     │
 [8] Validate                 registry predicates (schemas, engine pre-checks)   <20 ms
     │
 [9] Execute                  SymPy sandbox / board command       target 50–300 ms
     │
[10] Commit + broadcast       api (single writer) + rt fan-out
```

### 2.1 Latency budget (targets)

| Stage | p50 | p95 |
|---|---|---|
| Capture + jitter buffer | 60 ms | 120 ms |
| VAD endpoint detection | 60 ms | 100 ms |
| ASR final after endpoint | 250 ms | 450 ms |
| Speaker verify | 50 ms | 90 ms |
| Normalise + intent | 40 ms | 120 ms |
| Validate + execute (board) | 40 ms | 120 ms |
| Commit + fan-out to students | 40 ms | 120 ms |
| **Total speech→board** | **~540 ms** | **~1 000 ms** |

Target p95 including a slow network: **≤ 2.0 s** (this is the number in the acceptance criteria).
**Assumption to validate:** GPU ASR with `large-v3` at ~10× realtime on an L4-class card. If only CPU
is available (`tiny`/`small` int8), expect +600–1 800 ms and a visibly worse experience — the UI must
warn the teacher when running in CPU mode.

## 3. Model choices

| Stage | Primary | Fallback | Licence |
|---|---|---|---|
| VAD | Silero VAD | energy+zero-crossing | MIT |
| ASR en / mixed | faster-whisper `large-v3` | `distil-large-v3`, `small` int8 | Apache-2.0 |
| ASR bn | IndicConformer-600m (benchmark vs Whisper) | Whisper `large-v3` with bn prompt | MIT |
| Speaker embed | ECAPA-TDNN (`spkrec-ecapa-voxceleb`) | WeSpeaker ResNet | Apache-2.0 |
| Intent | deterministic matcher + embedding similarity over alias set | small local LLM (Qwen3-1.7B class) with JSON schema | per-model review |
| TTS bn | IndicF5 | pre-rendered phrase bank | MIT |
| TTS en | Kokoro / Piper | IndicF5 en | Apache-2.0 / MIT |
| Lip-sync | viseme mapping (Tier B) | energy-based jaw (last resort) | n/a |
| Explanation | self-hosted open-weight LLM, 7–14B class | template narration from step metadata | per-model review |

**Rejected on licence:** `facebook/mms-tts-ben` (CC-BY-NC), `coqui/XTTS-v2` (CPML). See
`docs/01-discovery/licensing-matrix.md`.

## 4. The benchmark that gates everything (Phase 3)

Without this, every accuracy claim in the product is fiction.

### 4.1 Corpus

Build a **5-hour in-domain** Bengali + English corpus of real maths/physics teaching:

| Subset | Content | Hours |
|---|---|---|
| B1 | Bengali maths dictation (equations, symbols, numbers) | 1.5 |
| B2 | Bengali free explanation | 1.0 |
| B3 | English maths dictation | 1.0 |
| B4 | Mixed bn-en code-switching | 1.0 |
| B5 | Noisy classroom (fan, echo, 3 m mic distance) | 0.5 |

40 % of audio from more than one speaker; at least 3 mic types; timestamps and normalised transcripts
hand-corrected. Consent and licence for the corpus recorded (it is training/eval data, not user data).

### 4.2 Metrics and pass thresholds

| Metric | Gate (beta) | Why this number |
|---|---|---|
| WER, B1 Bengali dictation | ≤ 12 % | above this, equations need constant correction |
| WER, B3 English dictation | ≤ 8 % | English models are better; demand it |
| WER, B4 mixed | ≤ 20 % | honestly worse; disclosed |
| CER, Bengali symbols/digits | ≤ 5 % | character-level errors matter more than words in maths |
| Command intent accuracy (45 commands, 300 utterances) | ≥ 90 % top-1, ≥ 96 % top-3 | top-3 lets the UI offer a pick |
| False-accept rate, speaker verification (impostor) | ≤ 1 % at FAR-matched threshold | security gate |
| False-reject rate (genuine, hoarse/noisy) | ≤ 5 % | usability gate |
| Endpointing cut errors | ≤ 3 % of utterances | a cut mid-equation is unforgivable |
| p95 speech→final-transcript | ≤ 700 ms | budget |

If B1 misses ≤ 12 %, options in order: swap to IndicConformer; domain-adapt with a 20–50 h labelled
set; constrain decoding with the maths lexicon; and only then consider a fine-tune. **Each option's
result goes in this document.** No marketing claim ships before the gate passes.

## 5. Normalisation layer (where accuracy is actually won)

The single highest-leverage piece of non-model code:

| Class | Input examples | Output |
|---|---|---|
| Bengali digits | "দুই", "২", "2", "বারো" | `2`, `12` |
| Operators | "যোগ", "প্লাস", "plus", "গুণ", "times" | `+`, `*` |
| Powers | "এক্স স্কয়ার", "x squared", "x to the power two" | `x^2` |
| Fractions | "তিন চতুর্থাংশ", "three by four" | `3/4` |
| Relations | "সমান", "বড়", "ছোট", "equals" | `=` `>` `<` |
| Units | "বর্গ সেন্টিমিটার", "m per second squared" | `cm^2`, `m/s^2` |
| Punctuation | "কমা", "দাঁড়ি", "নতুন লাইন" | `,` `।` `\n` |
| Variable names | "এক্স", "ওয়াই", "এক্স ওয়ান" | `x`, `y`, `x_1` |

Deliverable: `packages/command-registry/packs/bn.lexicon@1/` — a reviewed dataset of ≥ 800 entries
with tests. **Nobody can hand this to a model and hope.** It is authored, reviewed by a maths teacher,
and versioned.

## 6. Speaker verification

- Enrolment: 3–5 utterances (~10 s total), quality gates (SNR, duration, speech ratio); the embedding
  is the mean of L2-normalised per-utterance embeddings.
- Verification: per accepted utterance, cosine similarity against the enrolled centroid; threshold
  tuned to the FAR gate in §4.2.
- Anti-replay: enrolment and commands require a session nonce phrase ("আজ তেরো তারিখ" generated per
  session) so a recorded clip cannot be replayed later. Scores below threshold → `pending_confirmation`
  (teacher taps confirm on their own device), never a silent accept.
- Storage: embedding is 192 floats, encrypted with a per-tenant KMS key, referenced by
  `app.voice_enrollment.embedding_ref`. Raw audio is deleted after scoring (retention window ≤ 24 h for
  debugging, off by default).
- **Limits stated openly:** voiceprints drift with illness, and twins/professional impersonators exist.
  That is exactly why this is factor 4 of 4 and not the whole gate.

## 7. Intent resolution detail

```
1. exact match on raw transcript           → confidence 1.00
2. normalised match (lexicon applied)      → 1.00
3. fuzzy alias (Levenshtein ≤ 2 / token)   → 0.90–0.99 by distance
4. embedding nearest over alias embeddings → 0.00–1.00 + margin over runner-up
5. LLM fallback (JSON-schema constrained)  → only if 1–4 all < 0.75
```

Rules:

- Mode gates first: a command not allowed in the current mode is never executed; it is offered as a
  one-tap prompt.
- Two candidates within 0.05 → ask, do not pick.
- The LLM fallback output must contain an existing `command_id` and pass schema validation; otherwise
  it is discarded. The LLM cannot invent commands.
- Every resolution is logged with the method used (`exact`/`fuzzy`/`embedding`/`llm`) — this is how the
  thresholds get tuned with real data instead of argument.

## 8. Maths execution sandbox

| Control | Value |
|---|---|
| Parser | `sympy.parsing.latex` / `parse_expr` with a **strict local dict** (no builtins, no `eval` of user strings) |
| Allowed functions | explicit allow-list (sin, cos, sqrt, log, factorial, ...) |
| Complexity caps | ≤ 200 free symbols, ≤ 5 000 terms after expand, ≤ 3 s CPU |
| Isolation | separate worker process per request, `resource` limits, no network, read-only FS |
| Output | LaTeX string + structured step objects + numeric check where possible |
| Verification | each demonstration step re-checked for equivalence (`simplify(a-b) == 0` with tolerance) |
| Failure | typed error (`PARSE_ERROR`, `TIMEOUT`, `TOO_COMPLEX`, `UNDEFINED`), never a partial board write |

Fuzz target: 500 adversarial expressions per release (deep nesting, huge exponents, `__import__`,
unicode tricks) with zero escapes.

## 9. Deployment profiles

| Profile | Hardware | What runs | Use |
|---|---|---|---|
| `cpu-min` | 8 vCPU | whisper small int8, ECAPA, Silero, SymPy, no TTS | free tier, offline classroom |
| `gpu-s` | 1× 16 GB GPU | large-v3 + IndicConformer + ECAPA + IndicF5 | paid teacher/institution |
| `gpu-m` | 1× 24–48 GB | above + 7–14B LLM for explanations | institution |
| `gpu-avatar` | 1× 24 GB | Tier C neural head (4–8 concurrent, *assumption*) | premium add-on |

Model loading: weights cached on a local volume; process starts with a warm-up pass so the first
class of the day is not the slow one. Health/readiness distinguish "process up" from "models warm".

## 10. Observability

| Metric | Type | Alert |
|---|---|---|
| `asr_final_latency_ms` | histogram | p95 > 800 ms for 5 min |
| `asr_confidence` | histogram per language | median < 0.7 for 10 min |
| `speaker_score` | histogram | median drops > 0.2 vs baseline (enrolment/device problem) |
| `intent_method_total{method}` | counter | `llm` share > 25 % (matcher is decaying) |
| `command_outcome_total{status}` | counter | `failed` > 5 % in 15 min |
| `math_exec_ms` | histogram | p99 > 2 s |
| `tts_cache_hit_ratio` | gauge | < 0.3 (cost leak) |
| `endpoint_cut_total` | counter | rising (tune VAD) |

Traces: one trace per utterance `asr → intent → validate → execute → commit`; the `trace_id` appears in
`edu.command_log` so a teacher's complaint can be replayed from logs alone.
