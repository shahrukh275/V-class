# Feasibility Study — V-Class

| Field | Value |
|---|---|
| Document | `docs/01-discovery/feasibility-study.md` |
| Phase | 1 — Discovery |
| Version | 1.0 |
| Date | 2026-12-26 |
| Status | **Decision baseline (historical).** Code now exists in `apps/web`, `crates/`, `services/gateway` and `services/ai`; feasibility verdicts and numbers below remain assumptions until measured. See `PROJECT_STATUS.md`. |

This document answers the ten feasibility questions required before implementation, and states the
verdict for each requirement group: **READY** (open-source or standard engineering solves it),
**BUILD** (custom code required), **RESEARCH** (needs a benchmark or a design sprint before commit),
**GATED** (blocked on licensing, consent, or hardware cost), or **DEFER** (out of MVP scope).

---

## 0. Executive verdict

The platform is feasible, but **not as one evenly difficult product**. It decomposes into four very
different risk classes:

| Risk class | What it covers | Feasibility | Cost driver |
|---|---|---|---|
| **A. Standard SaaS** | accounts, orgs, classrooms, RBAC, billing, dashboards | READY — boring, well-understood | negligible |
| **B. Deterministic education engine** | maths, diagrams, board object model, command registry | READY/BUILD — high value, low risk | negligible |
| **C. Speech + intent in Bengali/English** | ASR, speaker ID, 3 modes, speech→action | RESEARCH — accuracy is the real risk, not the software | small GPU or CPU |
| **D. Photoreal digital human** | personalized avatar, lip-sync, walking, writing, real-time delivery | **GATED** — hardest, most expensive, most licence-encumbered | dominates total cost |

Therefore the plan deliberately builds A + B + C first, ships a **stylized 3D avatar (Tier B)** that is
fully animated and legally clean, and makes the photoreal tiers (C/D) **optional upgrades behind a
cost and licensing gate**. Section 3 explains why photoreal-first would be a project-killing choice.

**One requirement must be renegotiated with the product owner:**
"realistic like a real human, walking, writing, lip-synced, in real time, personalized from the
teacher's own photos" is a research-grade problem currently solved only by GPU farms or by
pre-rendered video. It is achievable in tiers, not in one step. See `docs/03-architecture/avatar-engine.md`.

---

## 1. Requirement → implementation reality

### 1.1 What existing open-source software already solves

| Requirement | Existing solution | Licence status |
|---|---|---|
| Web app, dashboards, whiteboard UI | React/Next.js, Konva or PixiJS, Three.js, KaTeX | MIT / Apache-2.0 |
| API, auth, RBAC, sessions | Go + Gin, standard JWT/Argon2 libraries | Apache-2.0 / MIT |
| Relational data, tenancy | PostgreSQL (+ RLS, JSONB, pgvector) | permissive |
| Cache, rate limits, leases | Valkey (Redis-API compatible) | BSD-3 |
| Object storage | SeaweedFS / Garage / MinIO | Apache-2.0 / AGPL-3.0 / AGPL-3.0 |
| Live audio/video SFU | LiveKit server + SDKs | Apache-2.0 |
| Real-time app events | NATS JetStream | Apache-2.0 |
| English ASR | `openai/whisper-large-v3` | Apache-2.0 (verified) |
| Bengali/Indic ASR | `ai4bharat/indic-conformer-600m-multilingual` | MIT, gated (verified) |
| Bengali TTS | `ai4bharat/IndicF5` | MIT, gated (verified) |
| Speaker verification | `speechbrain/spkrec-ecapa-voxceleb` | Apache-2.0 (verified) |
| Speaker diarization | `pyannote/speaker-diarization-3.1` | MIT, gated (verified) |
| Maths truth | SymPy, NumPy, SciPy | BSD-3 |
| Maths animation (pre-rendered) | Manim | MIT |
| Diagrams | Graphviz, Mermaid | EPL-1.0 / MIT |
| Monitoring | Prometheus, Grafana, OpenTelemetry, Loki | Apache-2.0 / AGPL-3.0 |
| Containerisation / CI | Docker Engine, GitHub Actions | Apache-2.0 / hosted free tier |

**Conclusion:** roughly 70–80 % of the platform is assembly of mature open-source parts. Nothing in
risk class A or B needs invention.

### 1.2 What requires custom programming (BUILD)

1. **Authoritative classroom session controller** — ordered board events, single-writer lease per
   session, idempotency, snapshot + replay, reconnect. No off-the-shelf component does board
   semantics correctly.
2. **Universal command registry** — versioned catalogue of Bengali/English aliases → validated,
   typed operations, with per-command permission and parameter schema.
3. **Speech→intent router with three modes** — mode-aware parsing, "stop writing" handling,
   closed-vocabulary command decoding, no hallucinated completion in dictation.
4. **Teacher-authority enforcement** — architectural separation of a teacher command channel from
   student media, plus voiceprint verification as a second factor.
5. **Whiteboard object model + handwriting/erasing animation choreography** — object IDs, selective
   erase, stroke timing model that feeds both renderer and avatar hand.
6. **Avatar animation state machine** — structured animation intents, gait/gaze/gesture blending,
   rejection of impossible transitions.
7. **Math/scientific execution sandbox** — no `eval`, allow-listed SymPy operations, per-request
   timeout, LaTeX rendering pipeline.
8. **Consent + biometric lifecycle** — enrolment, revocation, deletion proofs, audit chain.
9. **Offline classroom node** — one-box deployment with local models and sync-on-reconnect.

### 1.3 What requires AI models

| Capability | Model class | Where it runs | Notes |
|---|---|---|---|
| ASR bn/en/mixed | Whisper large-v3 (en + code-switch) **or** IndicConformer (bn) | GPU preferred, CPU possible (faster-whisper int8) | **accuracy must be measured, not assumed** |
| Speaker verification | ECAPA-TDNN 192-d embedding | CPU | enrol once, verify per command |
| VAD / turn detection | Silero VAD | CPU | cheap, reliable |
| Intent classification | rules + alias matcher first, small LLM fallback | CPU | deterministic first = safer |
| Explanation generation | open-weight LLM (Qwen3 / Llama 3.x class, self-hosted) | GPU | **never** the source of maths truth |
| TTS | IndicF5 (bn) + open English TTS | GPU | voice cloning only with consent |
| Lip-sync | viseme→blendshape (Tier B) or neural (Tier C) | CPU / GPU | Tier B is cheap and adequate |
| Avatar rendering | WebGL skeletal (Tier B) or neural reenactment (Tier C) | browser / GPU | see avatar doc |

### 1.4 What needs GPU acceleration

| Workload | GPU needed? | Verdict |
|---|---|---|
| Stylized 3D avatar animation + writing | **No** — WebGL in the browser | MVP path |
| Board rendering, KaTeX, diagrams | No | — |
| Whisper large-v3 real-time | Yes (or int8 CPU at 1.5–3 s latency) | ship CPU-tiny / GPU-large |
| Bengali TTS (IndicF5) | Yes (flow-matching model) | stream or pre-render per sentence |
| Explanation LLM | Yes if served locally | low concurrency |
| Neural photoreal avatar (Tier C) | Yes, ~1 GPU per 4–8 concurrent streams *(assumption — benchmark)* | optional upgrade |
| MetaHuman + Unreal Pixel Streaming (Tier D) | Yes, ~1 GPU per 2–6 concurrent streams *(assumption)* | Enterprise only |

### 1.5 What can run on CPU only

Auth, classroom, board, sync, command registry, math engine, speaker verification, VAD, intent
classification, Tier B avatar rendering (client-side), playback of pre-rendered TTS audio.
**A classroom with a stylized avatar needs no server GPU at all.** Live Bengali speech + live cloned
voice TTS needs one modest GPU.

### 1.6 What can run offline (local network, no internet)

Everything except (a) federated login, (b) payment, (c) cross-site sync. The offline node is the same
Docker Compose stack with `OFFLINE_MODE=true`, local models on disk, local object storage, and an
outbox table that syncs when connectivity returns. See `docs/05-infrastructure/offline-deployment.md`.

### 1.7 Bengali support status per component

| Component | Bengali support | Evidence / caveat |
|---|---|---|
| Whisper large-v3 | present in training data; **materially worse than English** | benchmark before claiming |
| IndicConformer-600m | purpose-built for Indic | preferred bn candidate, head-to-head benchmark |
| Silero VAD | language agnostic | safe |
| ECAPA speaker verification | language agnostic | safe |
| IndicF5 TTS | Bengali included | MIT (verified), gated repo |
| English TTS | many options (Kokoro, Piper) | verify Bengali availability before assuming |
| Text rendering | Noto Sans Bengali / Hind Siliguri | test conjuncts + maths mixing |
| Math term lexicon | **must be authored** (bn academic vocabulary) | BUILD task; largest single accuracy lever |
| LLM explanations in Bengali | open-weight quality varies widely | quality gate required |

### 1.8 Licences that restrict commercial use

| Item | Licence | Consequence |
|---|---|---|
| `facebook/mms-tts-ben` | CC-BY-**NC**-4.0 | **rejected** for commercial product |
| `coqui/XTTS-v2` | Coqui Public Model Licence | non-commercial terms; **rejected** |
| InsightFace pretrained models (used by most face pipelines) | non-commercial weights | blocks commercial use of LivePortrait/SadTalker-style pipelines unless replaced |
| Wav2Lip / SadTalker weights | research/non-commercial | cannot ship commercially as-is |
| Unreal Engine | royalty + seat terms | Enterprise tier only, legal review |
| MinIO | AGPL-3.0 | prefer SeaweedFS (Apache-2.0) |
| Grafana / Loki | AGPL-3.0 | acceptable as internal ops tooling |

Full matrix with sources and verification dates: `docs/01-discovery/licensing-matrix.md`.

### 1.9 Hardware a customer/school may need

- Teacher: laptop/Chromebook + wired headset mic, ≥2 Mbps stable uplink.
- Classroom: projector/smartboard for the student view.
- Server: 4 vCPU / 8 GB / 80 GB SSD for a GPU-less node; add one 16–24 GB GPU for live Bengali
  speech + cloned TTS; add per-stream GPU only for photoreal tiers.
- Offline node: same, plus local Wi-Fi AP.

### 1.10 Where operational cost concentrates

1. **Video egress** — linear in student-minutes. Dominant at scale on hyperscalers; ~100× cheaper on
   bandwidth-inclusive hosts (see cost model).
2. **GPU-minutes** for speech/TTS/photoreal avatar.
3. **Storage** for recordings — retention policy is a cost lever.
4. **Humans** — moderation, consent handling, support, incident response.

---

## 2. Requirements that are feasible exactly as written

- Teacher/student/admin accounts, organisations, classrooms, join codes, permissions.
- Real teacher is authority; students cannot trigger board operations (**enforced architecturally**:
  student media never enters the command pipeline).
- Three operating modes with explicit "stop writing" commands.
- Object-based whiteboard with IDs, selective erase, undo/redo, history, snapshots.
- Deterministic maths engine with step-by-step demonstration and clarification on ambiguity.
- Bengali + English + mixed speech, explicit language switching.
- Live class with SFU video, board sync, recording, reconnect, adaptive bitrate.
- Consent-gated avatar creation, revocation, deletion, audit trail.
- Offline classroom node.
- Global topology, regional media, backups, DR.

## 3. Requirements that must change shape

| As written | Problem | Recommended shape |
|---|---|---|
| Photoreal teacher walking in 3D, writing with a marker, in real time | needs per-stream GPU + licence-clear assets; per-second cost exceeds what a school pays | **Tier B stylized 3D avatar** in MVP (walk, point, write, gaze, lip-sync); Tier C neural head as paid add-on; Tier D MetaHuman Pixel Streaming as Enterprise SKU priced per stream |
| "Understands everything", 14 domains × many sub-fields | unbounded scope | MVP: **Mathematics + Physics** command packs; registry designed so a domain = data, not a rewrite |
| Voice identification as authority | spoofable; shared devices | voiceprint = **second factor**; primary = authenticated session + authorised device + classroom control token |
| Perfect Bengali recognition | not achievable today | per-mode acceptance thresholds, measured (`docs/06-delivery/test-and-eval-plan.md`) |
| Avatar from a few photos and walking videos | neural full-body from sparse input is unstable | guided capture protocol (consent + 20+ photos + 3 videos); stylized rig from measured proportions; identity applied as texture/hair/colour, not unlicensed photoreal synthesis |

## 4. Cost verdict

Zero paid external AI API is achievable — every essential model above is self-hostable under
MIT/Apache/BSD. **Zero-cost infrastructure is not achievable** at real scale (bandwidth, GPU, storage,
humans). `docs/05-infrastructure/cost-model.md` is parameterised so unit prices are refreshed, not guessed.

## 5. Go / No-Go

| Gate | Status |
|---|---|
| Technically buildable end to end | **GO** |
| Legally clean MVP (no non-commercial models) | **GO** — MVP model set is MIT/Apache only |
| Photoreal personalized avatar at school-friendly cost | **NO-GO** for MVP — Enterprise SKU only |
| Bengali accuracy claims | **Conditional** — must pass the benchmark before any marketing claim |
| Global launch readiness | **NO-GO today** — nothing is built; Phase 1 produces plans only |

## 6. Explicit non-claims

- No component described here has been implemented, tested, benchmarked, or deployed.
- All accuracy, latency, and capacity figures are **targets** or **stated assumptions**, never measurements.
- All prices are dated snapshots; refresh before quoting a customer.
