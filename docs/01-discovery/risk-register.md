# Risk Register

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Scale | Probability / Impact: 1 (low) – 5 (high). Score = P × I. |
| Owner | Named roles until people are assigned: `CTO`, `AI`, `SRE`, `Design`, `Legal` |

Anything scoring ≥ 12 has a named mitigation with a phase and a decision gate. A risk without a gate
is an opinion, not a plan.

---

## 1. Product / scope risks

| ID | Risk | P | I | Score | Mitigation | Gate |
|---|---|---|---|---|---|---|
| R-P1 | Photoreal personalized avatar promised in MVP; cost and licence block delivery | 5 | 5 | **25** | Ship Tier B stylized avatar in MVP; Tier C/D behind SKU + licence gate; communicate tiering in UI and marketing | Phase 4 review |
| R-P2 | "Teach every subject" scope sprawl | 4 | 4 | 16 | MVP = Mathematics + Physics packs; registry schema stable, domain packs additive | Phase 5 |
| R-P3 | Customer expects a real human on camera | 3 | 4 | 12 | Persistent "AI-generated instructor" badge; disclosure in terms; avatar cannot be enabled without recorded consent | Phase 4 |
| R-P4 | Teachers' own likeness used without permission by a third party | 3 | 5 | 15 | Consent record per avatar, revocation, watermarking, access log, deletion proof | Phase 4 |
| R-P5 | Platform abused to impersonate a person who never consented | 3 | 5 | 15 | Identity verification for enrolment; manual review before first avatar activation | Phase 4 |

## 2. AI quality / accuracy risks

| ID | Risk | P | I | Score | Mitigation | Gate |
|---|---|---|---|---|---|---|
| R-A1 | Bengali ASR WER too high for dictation of maths | 4 | 5 | **20** | Benchmark 2 models on 5 h in-domain Bengali lecture audio; domain lexicon + number normaliser; constrained decoding for commands; publish per-mode thresholds | Phase 3 benchmark |
| R-A2 | Mixed bn-en code-switching degrades both models | 4 | 4 | 16 | Train/tune code-switch handling; segment by language ID; teacher-selectable language lock | Phase 3 |
| R-A3 | Command misclassification writes something wrong on the board | 3 | 4 | 12 | Deterministic alias matching first; confidence threshold + explicit confirm for destructive ops; full command log with undo | Phase 3 |
| R-A4 | LLM invents maths | 3 | 5 | 15 | Maths truth only from SymPy; LLM output never applied to board without passing the engine; step validation | Phase 5 |
| R-A5 | Speaker verification false-accept (student passes as teacher) | 3 | 5 | 15 | Architecture: student audio never reaches the command pipeline. Voiceprint is second factor, not sole gate | Phase 3 |
| R-A6 | Voice spoofing / replay attack on enrolment or command | 3 | 4 | 12 | Liveness challenge phrase, session nonce, replay detection, per-session embedding drift check | Phase 3 |
| R-A7 | Latency above the "natural teaching" threshold | 4 | 4 | 16 | Latency budget per stage (see AI pipeline); speculative animation start on partial transcript is **not** allowed for board commits; measure p50/p95 | Phase 6 |

## 3. Technical risks

| ID | Risk | P | I | Score | Mitigation | Gate |
|---|---|---|---|---|---|---|
| R-T1 | Board divergence between teacher and students after reconnect | 3 | 4 | 12 | Single-writer lease, monotonic `seq`, snapshot + replay, client-side `last_seq` handshake | Phase 2 |
| R-T2 | SFU egress cost overrun at scale | 4 | 4 | 16 | Bandwidth-inclusive hosts, regional media, per-classroom bitrate caps, audio-only fallback, egress alarms | Phase 6 |
| R-T3 | GPU starvation with live Bengali TTS + ASR | 3 | 4 | 12 | Queue with admission control; sentence-level TTS streaming; CPU int8 fallback mode | Phase 3 |
| R-T4 | Browser WebGL performance on school hardware / smartboards | 3 | 3 | 9 | Quality tiers (auto-detect), 2D fallback board, avatar off-switch | Phase 4 |
| R-T5 | Four-language stack (TS/Go/Py/Rust) slows the team | 4 | 3 | 12 | Rust only where a benchmark proves the need; MVP is TS+Go+Python only | Phase 2 |
| R-T6 | Premature microservices | 3 | 3 | 9 | Modular monolith (`api`) + one AI service + one realtime gateway; split only on measured need | Phase 2 |
| R-T7 | Model/licence drift (a dependency changes licence) | 3 | 4 | 12 | Pinned revisions, `models.lock.yaml`, CI licence check, quarterly review | ongoing |

## 4. Security risks

| ID | Risk | P | I | Score | Mitigation | Gate |
|---|---|---|---|---|---|---|
| R-S1 | Classroom hijack (student gains control channel) | 3 | 5 | 15 | Control token bound to teacher session+device; server-side role check per event; LiveKit token is read-only by default, teacher `roomAdmin`, and a student publish grant needs `publish=1` | Phase 2 |
| R-S2 | Biometric data breach | 3 | 5 | 15 | Encrypt embeddings at rest (KMS/pgcrypto), no raw voice retention beyond window, access log, minimisation | Phase 2 |
| R-S3 | Recording of minors leaked | 3 | 5 | 15 | Private-by-default recordings, signed URLs, retention defaults, org-level policy, no public links | Phase 6 |
| R-S4 | Malicious upload (SVG/PDF/zip) | 4 | 4 | 16 | Type allow-list, re-encode images, scan, serve from separate origin, never render user SVG inline | Phase 2 |
| R-S5 | Auth bypass via WebSocket (query-param token) | 3 | 4 | 12 | Token in first message, origin check, per-message authorisation | Phase 2 |
| R-S6 | Prompt injection via uploaded material to the LLM layer | 3 | 3 | 9 | Materials are data, never instructions; tool allow-list; no filesystem/network tools for the explanation LLM | Phase 5 |

## 5. Legal / compliance risks

| ID | Risk | P | I | Score | Mitigation | Gate |
|---|---|---|---|---|---|---|
| R-L1 | Biometric consent insufficient in some jurisdiction | 3 | 5 | 15 | DPIA per launch region, jurisdiction matrix, opt-out path (no voiceprint → device-bound control only), local counsel | Phase 7 |
| R-L2 | Minors' data (COPPA-like) mishandled | 3 | 5 | 15 | School-as-controller model, parental consent flows, data minimisation, no ad tracking, age gates | Phase 7 |
| R-L3 | AI transparency obligation (EU AI Act-style disclosure) | 3 | 4 | 12 | Always-on disclosure badge + recording metadata + C2PA-style provenance | Phase 7 |
| R-L4 | Copyright claim on generated diagrams/animations | 2 | 3 | 6 | Deterministic generation from teacher input; provenance metadata | Phase 5 |
| R-L5 | Data residency demand from a buyer | 3 | 3 | 9 | Region-pinned deployments; media + DB per region | Phase 8 |

## 6. Operational risks

| ID | Risk | P | I | Score | Mitigation | Gate |
|---|---|---|---|---|---|---|
| R-O1 | Solo/small team bus factor | 5 | 4 | **20** | Everything in repo docs; ADR log; no undocumented infra; IaC from day one | continuous |
| R-O2 | Cost surprise from a viral class | 3 | 4 | 12 | Quotas per org, budget alerts, hard caps on GPU concurrency | Phase 6 |
| R-O3 | Backup that has never been restored | 4 | 5 | **20** | Monthly restore drill as a release gate; documented RTO/RPO | Phase 7 |
| R-O4 | Support load from teachers during live class | 4 | 3 | 12 | Pre-class self-check ("mic, camera, board, avatar"), in-class health indicator, fast reconnect | Phase 6 |

## 7. Top five (act first)

1. **R-P1** photoreal avatar cost/licence — decide tiering now, not later.
2. **R-O1** bus factor — this document set *is* the mitigation; keep it current.
3. **R-O3** untested backups — a restore drill is a release blocker.
4. **R-A1** Bengali accuracy — benchmark before any promise.
5. **R-S2/R-S3** biometrics and minors' recordings — design privacy in from the first table.
