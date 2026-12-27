# Roadmap

| Field | Value |
|---|---|
| Date | 2026-12-27 |
| Status | Plan. Elapsed estimates assume a small team (2 engineers + 1 part-time designer) and are **estimates**, not commitments. |
| Principle | Every phase ends with evidence, not a demo. A phase that cannot be verified does not "complete". |
| Where we actually are | Not this table. [`../../PROJECT_STATUS.md`](../../PROJECT_STATUS.md) records the ten milestones built so far in `apps/web` + `crates/vclass-server`, each with its verified commit; this roadmap stays the multi-service plan (API, realtime, AI services) those milestones are working toward. |

---

## Phase 0 — Decisions (this document set) ✅ done

Deliverables: feasibility, licensing matrix, risk register, PRD, roles, modes/registry, acceptance
criteria, architecture, DB design + applied schema, API spec, AI pipeline, avatar tiers, whiteboard,
security, privacy, infrastructure, cost model, roadmap, test plan.

**Exit criteria:** all of the above reviewed; the two open product questions answered (launch
jurisdictions; B2B vs B2C first). Cost model accepted as a *model*, not a quote.

---

## Phase 1 — Foundation (est. 3–4 weeks)

| Work | Evidence |
|---|---|
| Monorepo scaffold (`apps/web`, `crates/vclass-server`, `crates/vclass-core`, `services/gateway`, `services/ai`), CI, licence/SBOM gate | green CI on a trivial PR |
| `docker compose up` full local stack | works on a clean machine in ≤ 15 min |
| Auth: register/login/MFA/refresh rotation/devices, Argon2id | auth test suite |
| Org + classroom CRUD + membership + RBAC | API tests, permission matrix tests |
| Session lifecycle + control token + LiveKit token issuance | a teacher can start a session and a student can join (no board yet) |
| Observability baseline (metrics, traces, structured logs, redaction) | one trace across web→api→db |

**Exit:** AC-OPS-1 passes; a student cannot obtain a teacher token (negative test in CI).

---

## Phase 2 — Board & realtime (est. 4–6 weeks)

| Work | Evidence |
|---|---|
| Board object model + event append + snapshots + replay | replay equality property test |
| `rt` gateway: auth frame, seq-ordered fan-out, resync, backpressure | soak: 50 clients, 2 h, zero divergence |
| Teacher board UI (2D Konva), text/equation/geo/stroke objects, KaTeX | manual + visual diff tests |
| Selective erase, undo/redo, history panel | AC-BOARD-2/3 |
| Student view (read-only, zoom/pan, reconnect) | AC-RT-2/3 |
| Board export (SVG/PDF) | export matches screen |

**Exit:** E2E-01 steps 6, 7, 15–18 pass **without voice** (manual/text input driving the board).
This proves the sync spine before any AI is involved — deliberately.

---

## Phase 3 — Speech pipeline (est. 6–8 weeks, includes the benchmark)

| Work | Evidence |
|---|---|
| Corpus build (5 h in-domain, consented) | corpus manifest + licence record |
| ASR benchmark: Whisper large-v3 vs IndicConformer (bn/en/mixed/noisy) | report with WER/CER per subset **against the gates** |
| Speaker enrolment + verification + anti-replay nonce | FAR/FRR measurements |
| Bengali lexicon + normaliser pack (≥ 800 entries, teacher-reviewed) | unit tests + coverage |
| Command registry loader + resolver (exact→fuzzy→embedding→LLM fallback) | intent accuracy ≥ 90 % top-1 |
| Three modes + stop commands + confirmation flows | mode test matrix |
| `POST /commands` end-to-end into the board | latency histogram |

**Exit gate:** the §4.2 thresholds in `ai-pipeline.md`. **If Bengali fails, do not proceed to
marketing — proceed to domain adaptation or model change.** This gate exists to prevent shipping a
product that cannot hear its users.

---

## Phase 4 — Avatar (Tier B) (est. 6–8 weeks)

| Work | Evidence |
|---|---|
| Guided capture flow + consent gate + liveness | negative test: no consent → cannot activate |
| Parametric body build + rig + glTF export pipeline | reproducible build from a test capture set |
| Three.js runtime: idle/walk/turn/point/write/erase/gaze/lip-sync | behaviour checklist AC-AV-1 |
| Animation state machine (shared server/client) | state-machine unit tests + transition table |
| Stroke plan generation + hand IK sync | ≤ 2 px endpoint error |
| Perf tiers + fallback (no WebGL) | ≥ 30 fps on reference laptop, ≥ 24 fps on Android |
| Disclosure badge + revocation + deletion jobs | AC-AV-4/5/6, AC-SEC-7 |

**Exit:** a real teacher records a class with their own stylized avatar and calls it "not embarrassing".

---

## Phase 5 — Teaching intelligence (est. 4–6 weeks)

| Work | Evidence |
|---|---|
| SymPy sandbox (allow-list, timeouts, isolation) | fuzz suite, 0 escapes |
| Maths command pack (algebra/calculus/geometry, ~25 commands) | 200-item golden set, 100 % |
| Demonstration mode with step validation | every step equivalence-checked |
| Physics pack (mechanics slice) | golden set |
| Narration from step metadata (+ optional LLM paraphrase discarded on contradiction) | no step contradicted by narration |
| Diagrams: geometry, function plots, free-body | visual regression set |

**Exit:** a full maths lesson (equation → multiply both sides → factorise → graph) runs hands-free.

---

## Phase 6 — Live classroom hardening (est. 4–6 weeks)

| Work | Evidence |
|---|---|
| LiveKit integration: simulcast, audio-only fallback, reconnect, device selection | AC-RT-5 |
| Recording (with consent banner) + private access + retention job | recording E2E |
| Chat / raise hand / screen share | feature tests |
| Load test: 100 students in one session, 20 concurrent sessions | AC-RT-4 report |
| Latency tuning to hit p95 ≤ 2 s | latency report |
| Network fault injection (20 s drop, 300 ms RTT, 1 % loss) | converge every time |

**Exit:** E2E-01 fully passes with real speech, on real devices, with the fault-injection step.

---

## Phase 7 — Security & compliance (est. 4 weeks, overlaps 6)

| Work | Evidence |
|---|---|
| ASVS L2 self-assessment; fix gaps | checklist with evidence |
| IDOR/authorisation suite (50 probes) | 0 successes |
| Upload pipeline hardening | malicious-file suite |
| Break-glass procedure + audit chain verifier | 2-person approval demo |
| Backup restore drill | DR report with measured RTO/RPO |
| ToS, Privacy, AUP, AI Transparency, DPA, consent texts (bn+en) | published drafts |
| DPIA for the first market | signed off |
| External penetration test | report, no open critical/high |

**Exit:** launch checklist §24 of the brief satisfied with documents, not assertions.

---

## Phase 8 — Pilot (est. 6–8 weeks, calendar time)

| Work | Evidence |
|---|---|
| 10–20 teachers, 2–3 institutions, ≤ 200 students | weekly usage report |
| Measure: command acceptance, corrections/10 min, latency, egress, GPU minutes | replaces assumptions A1–A5 in the cost model |
| Support workflow + runbooks | AC-OPS-4 drill by a second engineer |
| Pricing validated against measured cost | unit economics table with real numbers |

**Exit:** cost model contains measured values; the top 3 UX complaints are fixed; no P1 incident in
30 days.

---

## Phase 9 — Public launch (est. 4 weeks + ongoing)

| Work | Evidence |
|---|---|
| Production infra (region-pinned), GeoDNS, CDN, monitoring, alerts | SLO dashboards live |
| Status page, support channels, incident response plan | published |
| Marketing site + docs (bn/en) | published |
| Store/PWA listing if applicable | live |
| Launch checklist signed | checklist artefact |

**Not included in launch:** mobile-native apps, photoreal tiers, non-maths/physics subjects,
marketplace. Each has its own gate.

---

## Sequencing rationale

1. **Board before voice** (Phase 2 before 3) — the sync spine is the highest-risk *engineering*, and it
   can be tested without any model. If the board can't stay consistent, no amount of ASR helps.
2. **Benchmark before avatar** (Phase 3 gate before Phase 4) — the avatar is the expensive, visible
   part; it must not distract from the question "can it hear Bengali?"
3. **Security before pilot** (Phase 7 overlaps 6) — a pilot with real teachers' faces cannot start
   without consent, deletion, and audit working.
4. **Pilot before launch** (Phase 8) — the cost model is a model until a bill arrives.

## Effort summary (estimate)

| Phase | Weeks (elapsed) |
|---|---|
| 0 | done |
| 1 | 3–4 |
| 2 | 4–6 |
| 3 | 6–8 |
| 4 | 6–8 |
| 5 | 4–6 |
| 6 | 4–6 |
| 7 | 4 (overlap) |
| 8 | 6–8 |
| 9 | 4 |
| **Total to public launch** | **≈ 9–12 months** with a small team, assuming no licence surprises |

Anyone who quotes 8 weeks to "MetaHuman teacher in Bengali, live, worldwide" is quoting a demo, not a
product.

## Cross-phase invariants (never traded away)

- One writer per session; no split-brain board.
- Maths truth from SymPy; LLM never executes.
- Student audio never enters the command pipeline.
- No non-commercial model or asset ships.
- No user-facing string without bn+en.
- Every claim in the UI has an acceptance criterion behind it.
