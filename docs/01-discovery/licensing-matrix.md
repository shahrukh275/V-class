# Licence Matrix — third-party dependencies

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Rule | Nothing ships unless its licence is recorded here with a verification date. |
| `verified` column | `API` = read from registry metadata on the date shown; `doc` = vendor documentation; `unverified` = confirm before use |

Licence hygiene is a shipping requirement. Two model families are already rejected and one whole
avatar approach is gated by a dependency most teams never read.

---

## 1. Runtime dependencies (planned)

### Application layer

| Component | Pin strategy | Licence | Commercial OK | Verified |
|---|---|---|---|---|
| Node.js | LTS | MIT | yes | doc |
| TypeScript | 5.x | Apache-2.0 | yes | doc |
| React / Next.js | 15.x | MIT | yes | doc |
| Tailwind CSS | 4.x | MIT | yes | doc |
| Zustand, TanStack Query | latest | MIT | yes | doc |
| Konva (2D board) / PixiJS | latest | MIT | yes | doc |
| Three.js (3D classroom / avatar) | r1xx | MIT | yes | doc |
| LiveKit browser client (`livekit-client`) | 2.x | Apache-2.0 | yes | API 2026-12-27 |
| KaTeX | 0.16.x | MIT | yes | doc |
| Go | 1.24+ | BSD-3 | yes | doc |
| Gin (single HTTP framework chosen) | latest | MIT | yes | doc |
| gRPC-Go, protobuf | latest | Apache-2.0 / BSD-3 | yes | doc |
| Python | 3.12 | PSF-2.0 | yes | doc |
| FastAPI, Uvicorn | latest | MIT / BSD-3 | yes | doc |
| PyTorch | 2.x | BSD-3 | yes | doc |
| ONNX Runtime | 1.x | MIT | yes | doc |
| SymPy / NumPy / SciPy | latest | BSD-3 | yes | doc |
| Manim Community | 0.18+ | MIT | yes | doc |
| Rust toolchain, Tokio, Axum | stable | MIT / Apache-2.0 | yes | doc |
| C++ compiler (g++/clang/MSVC) and Rust `cc` build helper | build only | GPL-with-runtime-exception / MIT OR Apache-2.0 | yes | build tool; not shipped |

### Data & infrastructure

| Component | Role | Licence | Note |
|---|---|---|---|
| PostgreSQL 17 | system of record | permissive | ok |
| pgvector | embeddings | permissive | ok |
| **Valkey** | cache / rate-limit / lease | **BSD-3** | preferred over Redis to avoid SSPL/RSAL lineage questions |
| Redis 8 | alternative | AGPL-3.0 | ok as a service; Valkey simpler |
| **SeaweedFS** | S3-compatible object store | **Apache-2.0** | default self-hosted choice |
| MinIO | S3-compatible object store | **AGPL-3.0** | avoid embedding/modifying |
| Garage | S3-compatible object store | AGPL-3.0 | same caveat |
| Cloudflare R2 | hosted S3-compatible | commercial | zero-egress claim must be verified in contract |
| NATS JetStream | event bus | Apache-2.0 | ok |
| LiveKit server + SDKs | SFU media | Apache-2.0 | **self-hosted is fully free** |
| ClickHouse | analytics (later) | Apache-2.0 | only when volume justifies |
| Prometheus / OpenTelemetry / Alertmanager | observability | Apache-2.0 | ok |
| Grafana / Loki | dashboards / logs | AGPL-3.0 | internal ops, not redistributed |
| Caddy / Traefik | reverse proxy + TLS | Apache-2.0 / MIT | ok |
| Docker Engine | containers | Apache-2.0 | Docker Desktop has separate paid terms — use Engine/Colima in CI |
| Kubernetes | orchestration (later) | Apache-2.0 | only when scale justifies |

## 2. AI models — the risky list

| Model | Task | Licence | Commercial OK | Decision | Verified |
|---|---|---|---|---|---|
| `openai/whisper-large-v3` | ASR en/mixed | **Apache-2.0** | yes | **ADOPT** (candidate A) | API 2026-12-26 |
| whisper.cpp | offline ASR runtime | **MIT** | yes | **ADOPT** (adapter only; weights separate) | API 2026-12-27 |
| `arijitx/wav2vec2-xls-r-300m-bengali` | offline Bengali ASR | **Apache-2.0** | yes | **ADOPT** (Bengali default, ADR-070) | Hub card 2026-12-29 |
| `ggml-tiny/base/small.bin` (ggerganov/whisper.cpp) | offline ASR weights | **MIT** | yes | ADOPT for English; mis-scripts Bengali | Hub card 2026-12-29 |
| Mozilla Common Voice (Bengali) | ASR corpus / WER | **CC0** | yes | **ADOPT** (operator downloads; audio not committed) | API 2026-12-27 |
| `ai4bharat/indic-conformer-600m-multilingual` | ASR bn/Indic | **MIT** (gated) | yes | **ADOPT** (candidate B, benchmark) | API 2026-12-26 |
| `ai4bharat/IndicF5` | TTS bn/Indic | **MIT** (gated) | yes | **ADOPT** (bn TTS) | API 2026-12-26 |
| `speechbrain/spkrec-ecapa-voxceleb` | speaker embedding | **Apache-2.0** | yes | **ADOPT** | API 2026-12-26 |
| `pyannote/speaker-diarization-3.1` | diarization | **MIT** (gated) | yes | **ADOPT** (offline analysis) | API 2026-12-26 |
| Silero VAD | voice activity | MIT | yes | ADOPT | doc |
| `facebook/mms-tts-ben` | TTS bn | **CC-BY-NC-4.0** | **NO** | **REJECT** | API 2026-12-26 |
| `coqui/XTTS-v2` | voice-clone TTS | **Coqui Public Model Licence** | **NO** | **REJECT** | API 2026-12-26 |
| `KlingTeam/LivePortrait` | face reenactment | code **MIT**; needs **InsightFace weights** | **CONDITIONAL** | **GATED** — commercial use blocked until face model is replaced with a licensed equivalent | API 2026-12-26 |
| `TMElyralab/MuseTalk` | talking head | MIT (repo) | CONDITIONAL | GATED — verify weight terms + face-detector dependency | API 2026-12-26 |
| Wav2Lip / SadTalker | talking head | research terms on weights | **NO** | **REJECT** | doc |
| NVIDIA Audio2Face (Omniverse) | lip-sync | NVIDIA EULA | CONDITIONAL | optional, Enterprise, legal review | unverified |
| open-weight LLM (Qwen3 / Llama 3.x class) | explanations | Apache-2.0 / community | CONDITIONAL | per-model review before shipping | unverified |
| Piper | TTS en | MIT engine, per-voice metadata | yes | verify Bengali voice availability before relying on it | unverified |

**The InsightFace trap.** Most "one photo → talking head" pipelines depend on InsightFace
detection/recognition weights, free for research and **not** for commercial use. A team can demo a
photoreal avatar and discover the licence problem at contract signature. This is why Tier C is gated
and why Tier B uses no neural face synthesis at all.

## 3. Content, fonts, assets

| Asset | Licence | Note |
|---|---|---|
| Noto Sans Bengali / Noto Sans | OFL-1.1 | bundle |
| Hind Siliguri | OFL-1.1 | bundle |
| Inter | OFL-1.1 | bundle |
| Blender (authoring tool) | GPL-2.0+ | **tool** only; exported assets are not GPL-encumbered |
| MakeHuman / MPFB base mesh | **CC0** | ok for derivative character |
| VRM base models | per-model (CC0 / CC-BY) | record per asset |
| Classroom props / textures | CC0 preferred | no CC-BY-NC assets in shipped scenes |
| Graphviz | EPL-1.0 | server-side rendering, ok |
| Mermaid | MIT | ok |

## 4. Commercial (non-open-source) terms

| Item | Term | Effect |
|---|---|---|
| Unreal Engine 5 + MetaHuman + Pixel Streaming | royalty above revenue threshold, per-seat editor terms, real-person likeness terms | Enterprise SKU only; legal review |
| LiveKit Cloud | free tier + $50 / $500 / custom (captured 2026-12-26) | **not used**; V-Class ships no paid media service and CI enforces it (ADR-047). Self-hosted LiveKit is Apache-2.0 and free, but the current camera uses plain WebRTC host candidates. |
| App Store / Play Store | 15–30 % commission on IAP | affects pricing design |
| Payment gateways | per-country availability + KYB | billing is a modular interface; see PRD |
| Biometric regimes (GDPR Art. 9, BIPA-style laws) | consent + deletion + DPIA | see `docs/04-security/privacy-compliance.md` |

## 5. Enforcement in CI (planned, not yet implemented)

1. `licence-check` job: SBOM (Syft) + policy check (`go-licenses`, `pip-licenses`, `license-checker`)
   fails on any licence outside the allow-list: MIT, Apache-2.0, BSD-2/3, ISC, PSF, OFL, PostgreSQL, CC0, Zlib, EPL (Graphviz only).
2. Exceptions are recorded in this file only — single source of truth.
3. `ai-models/models.lock.yaml` (Phase 3) records model id, revision, licence, verification date, and
   consent linkage for any cloned voice.
