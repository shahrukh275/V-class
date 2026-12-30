# Product Requirements Document — V-Class

| Field | Value |
|---|---|
| Product name | V-Class |
| One line | A live classroom where a real teacher speaks, and an AI-generated virtual teacher performs the teaching on a shared board. |
| Version | 1.0 (Phase 1 baseline) |
| Date | 2026-12-26 |
| Status | Requirements baseline. A subset is implemented; see `PROJECT_STATUS.md` for the current truth. |

---

## 1. Problem

A teacher teaching a class with a board cannot also be in ten places: fixing a mic, drawing a
diagram, writing the next step of a derivation, watching chat, and repeating the explanation for
absent students. Recorded video does not adapt. Text-only AI tutors lose the *presence* that makes a
classroom work, and they cannot write a legible step-by-step derivation in Bengali on a board while
explaining it.

## 2. Goal

Give an authorised teacher a **virtual performer**: the teacher speaks naturally in Bengali, English
or a mix, and a virtual teacher — modelled on that teacher, with consent — writes, erases, draws,
points, gestures, and speaks on a shared live board that every student sees in sync.

The real teacher remains the authority at all times. The virtual teacher never does anything the
teacher did not authorise.

## 3. Non-goals (MVP)

- Photoreal MetaHuman-class rendering (Enterprise tier only, see avatar doc).
- Automated grading, plagiarism detection, exam proctoring.
- Student-facing free-form AI chat that writes on the board (students cannot touch the board).
- Course marketplace, video-on-demand library, mobile-native apps.
- Teaching domains beyond Mathematics and Physics (registry is designed to extend, but not shipped).
- Fully autonomous teaching with no human teacher.

## 4. Personas

| Persona | Context | Needs | Fears |
|---|---|---|---|
| **Rehana, private tutor** (Dhaka, 1-to-1..1-to-30) | teaches maths at home, phone hotspot, old laptop | fast setup, Bengali commands, board she can trust, cheap | "AI will write something wrong and embarrass me" |
| **Mr. Karim, school teacher** (institution) | 45 students, smartboard, shared staffroom PC | admin-managed accounts, attendance, recordings | "students will hijack my class" |
| **Rumana, student** (class 9, mid-range Android) | joins on phone, weak 3G | clear board, readable Bengali, low data, reconnect | "I missed a step" |
| **Org admin** (school IT) | 200 teachers, 40 rooms | roles, retention, audit, cost control | "no visibility, no control" |
| **Platform operator** (us) | global, multi-region | observability, abuse handling, predictable cost | "a viral class bankrupts us" |

## 5. The core loop (the thing that must work)

```
teacher speaks ─► authorised? ─► mode? ─► intent ─► validated operation
                                                      │
                        ┌─────────────────────────────┴──────────────┐
                        ▼                                            ▼
              board mutates (object model)                 avatar performs it
                        │                                            │
                        └────────────► live session (ordered) ◄──────┘
                                             │
                                    every student, in sync
```

Everything else in this PRD serves that loop.

## 6. Functional requirements

### 6.1 Identity and authority

| ID | Requirement | Priority |
|---|---|---|
| FR-101 | Email + password (Argon2id) and passkey/TOTP MFA; sessions with rotating refresh tokens | P0 |
| FR-102 | Roles: platform_admin, org_admin, teacher, student. Classroom-scoped membership | P0 |
| FR-103 | Teacher control requires an **authorised device** bound to the account | P0 |
| FR-104 | Voiceprint enrolment per teacher (opt-in, consent recorded); verification is the **second** factor for command acceptance | P0 |
| FR-105 | Student audio/video is architecturally excluded from the command pipeline — not merely classified as "not teacher" | P0 |
| FR-106 | Teacher can revoke device, voiceprint, and avatar at any time; revocation is effective within one session | P0 |

### 6.2 Classroom lifecycle

| ID | Requirement | Priority |
|---|---|---|
| FR-201 | Create classroom (title, subject, language default, board theme, capacity) | P0 |
| FR-202 | Join via code/link; waiting room optional; capacity enforced | P0 |
| FR-203 | Start / pause / end session; pause stops board and avatar but keeps media | P0 |
| FR-204 | Session recording (audio + board, optional camera) with private-by-default access | P1 |
| FR-205 | Reconnect within 60 s restores exact board state and in-flight session | P0 |

### 6.3 Speech → action

| ID | Requirement | Priority |
|---|---|---|
| FR-301 | Streaming partial transcription (bn / en / mixed) shown only to the teacher | P0 |
| FR-302 | Language auto-detect + explicit lock commands ("এখন থেকে বাংলায় লেখো" / "write in English") | P0 |
| FR-303 | Three modes: DICTATION, COMMAND, DEMONSTRATION; mode is explicit, visible, and switchable by voice or click | P0 |
| FR-304 | Explicit stop commands stop writing without discarding committed content | P0 |
| FR-305 | Dictation never auto-solves, translates, or completes a sentence | P0 |
| FR-306 | Ambiguous command → clarification prompt, never a guess (especially maths) | P0 |
| FR-307 | Every accepted command is logged with transcript, mode, resolved command ID, params, result | P0 |

### 6.4 Whiteboard

| ID | Requirement | Priority |
|---|---|---|
| FR-401 | Object-based board: every element has a stable ID (`WB-######`) | P0 |
| FR-402 | Operations: write, draw, erase, select, move, resize, rotate, copy, paste, replace, undo, redo, highlight, underline, colour, size, label, diagram, maths notation | P0 |
| FR-403 | Selective erase by reference ("ABC মুছে দাও") removes only matched objects | P0 |
| FR-404 | Handwriting animation synced to virtual teacher's hand; erasing uses duster animation | P0 |
| FR-405 | Full history: per-object version + ordered session event log + snapshots | P0 |
| FR-406 | Export board (PDF/SVG/PNG) and save to lesson | P1 |

### 6.5 Virtual teacher

| ID | Requirement | Priority |
|---|---|---|
| FR-501 | Avatar from guided capture: consent → photos → videos → rig + look → preview → activate | P0 |
| FR-502 | Behaviours: idle, walk, stand, turn, point, write, erase, look-at-board, look-at-students, gesture, lip-sync while speaking | P0 |
| FR-503 | Animation is driven by **structured intents**, never by raw LLM output | P0 |
| FR-504 | Animation state machine rejects impossible/conflicting transitions | P0 |
| FR-505 | Avatar can be disabled per classroom (audio + board only) | P0 |
| FR-506 | Photoreal neural head (Tier C) as opt-in add-on; MetaHuman Pixel Streaming (Tier D) Enterprise only | P2 |

### 6.6 Teaching intelligence

| ID | Requirement | Priority |
|---|---|---|
| FR-601 | Command registry with bn/en aliases, parameters, validation, permission, engine | P0 |
| FR-602 | Maths engine (SymPy) — solve, factor, expand, simplify, differentiate, integrate, plot, geometry | P0 |
| FR-603 | Demonstration mode produces step-by-step derivations, each step validated by the engine | P0 |
| FR-604 | Diagrams: geometric figures, graphs, free-body diagrams (physics pack) | P1 |
| FR-605 | Explanation text in the teacher's chosen language, generated from engine output only | P1 |

### 6.7 Live classroom

| ID | Requirement | Priority |
|---|---|---|
| FR-701 | SFU media (LiveKit): teacher audio (+optional camera +avatar stream), student audio on request | P0 |
| FR-702 | Board sync over an ordered, authoritative channel with `seq` + idempotency | P0 |
| FR-703 | Adaptive bitrate, audio-only fallback, network quality indicator | P0 |
| FR-704 | Chat, raise-hand, device selection, screen share | P1 |
| FR-705 | Recording with consent notice at session start | P1 |

### 6.8 Admin and billing

| ID | Requirement | Priority |
|---|---|---|
| FR-801 | Org management, teacher/student provisioning (CSV + SSO later) | P0 |
| FR-802 | Usage analytics: sessions, minutes, storage, GPU minutes | P1 |
| FR-803 | Plans & quotas (free / teacher / institution / enterprise) with modular payment provider interface | P1 |
| FR-804 | Audit log with hash-chained entries, exportable | P0 |
| FR-805 | Abuse reporting and content takedown workflow | P1 |

## 7. Non-functional requirements

| ID | Requirement | Target |
|---|---|---|
| NFR-1 | Speech→board commit latency | p50 ≤ 1.2 s, p95 ≤ 2.0 s |
| NFR-2 | Board event propagation to students | p95 ≤ 150 ms in-region |
| NFR-3 | Avatar animation frame rate (Tier B) | ≥ 30 fps on a 2020 mid-range laptop; ≥ 24 fps on mid-range Android |
| NFR-4 | Session availability | 99.5 % monthly (MVP), 99.9 % (paid tiers later) |
| NFR-5 | Reconnect restore | ≤ 3 s to consistent board state |
| NFR-6 | Concurrent students per session | 100 (MVP), 500 (institution), 2 000 (enterprise, load-tested) |
| NFR-7 | Data at rest | AES-256 (disk/KMS); biometrics additionally envelope-encrypted |
| NFR-8 | Accessibility | WCAG 2.2 AA: keyboard, screen reader, contrast, reduced motion |
| NFR-9 | Bandwidth | student downlink ≤ 1.5 Mbps at 720p board+audio; audio-only ≤ 48 kbps |
| NFR-10 | Internationalisation | bn + en complete; strings externalised; no hard-coded copy |

## 8. Success metrics (define before measuring)

| Metric | Target for beta |
|---|---|
| Command acceptance rate (teacher-spoken commands executed correctly without correction) | ≥ 90 % on the MVP command set |
| Board corrections per 10 minutes of teaching | ≤ 1 (baseline: measure first week, then cut in half) |
| Teacher session completion without support contact | ≥ 95 % |
| Student "I lost the board" incidents | 0 unexplained divergences |
| p95 speech→board latency | ≤ 2.0 s |
| Cost per teaching-hour at beta scale | tracked and published internally |

## 9. Business model (shape, not prices)

| Plan | Includes | Constraint |
|---|---|---|
| Free | 1 classroom, 40 min sessions, stylized avatar, 1 GB storage, CPU speech | watermark on recordings |
| Teacher | unlimited sessions, avatar capture, recordings, 20 GB, GPU speech | per-seat |
| Institution | multi-teacher orgs, admin, retention policy, SSO, audit export | per-seat + platform fee |
| Enterprise | region-pinned, dedicated media, photoreal tier, custom retention, SLA | contract |

Prices are **not** set in this document. They are derived from `docs/05-infrastructure/cost-model.md`
once unit costs are benchmarked; any price quoted before that is a guess.

## 10. Dependencies and open questions

| # | Question | Needed by |
|---|---|---|
| Q1 | Which launch countries first (drives data residency + payment rails)? | Phase 1 exit |
| Q2 | Is the first customer an institution (B2B) or individual tutors (B2C)? Changes the entire onboarding | Phase 1 exit |
| Q3 | Does the teacher want their own face, or an "alternate persona" avatar? Consent flow differs | Phase 4 |
| Q4 | Is live student audio required in MVP (costs SFU capacity) or is teacher-only audio acceptable? | Phase 2 |
| Q5 | Recording retention default (30 / 90 / 180 days)? | Phase 6 |
| Q6 | Bengali academic maths vocabulary — who authors the lexicon? | Phase 3 |
