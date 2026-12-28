# Gap report — what is missing, against the documents that define "done"

Date 2026-12-27, commit `6f99b9f`. Evidence column = a file, a grep or a test, not an opinion.
Rule followed: a row says "done" only when code **and** a test exist; everything else is a gap.

> **Current addendum (2026-12-27, after milestone 58):** current `main` has 537 web tests in 42 files,
> 49 Python, 43 Rust and 28 Go tests; multi-page PDF import (up to 12 pages), text visemes in `SpeechCard`,
> both-sides algebra, optional whisper.cpp `POST /asr` with an 8-second teacher recording, direct PNG
> export, quiet command sync on a static host, and exact GCD/LCM/percentage helpers now exist. No model
> weights are bundled. This audit is retained as a commit-era gap record. Since it was
> written, Electron's microphone permission and a model-free VAD have shipped, and `speechSynthesis`
> plus a 2D mouth animation now provide host/browser-dependent spoken explanations. This is **not**
> bundled offline ASR/TTS: no recognizer or voice model ships, Bengali quality is unmeasured, and
> Electron can expose the engine differently from a regular browser. Browser Web Speech recognition is
> wired to final classroom transcripts when available. Launcher share definitions now persist beside the
> classroom DB; process restart closes live streams/invalidates tickets, but valid original links can rejoin.
> **Addendum (milestone 41):** the Go gateway now carries online classes, WebRTC two-way media, quizzes,
> a room feed for teacher messages/links/PDFs, private student messages/photos, a client-asserted exam
> camera gate and local teacher-side recording (ADR-050/051/052). Still missing: accounts/identity,
> TURN/SFU for strict NATs, full-class/student recording, PDF/image objects on the board, self-hosted ASR,
> a bundled TTS/voice model, persistence for quizzes/feed across a gateway restart, virus scanning/image
> re-encode, and a measured 100,000-teacher load. The old rows below are kept as the commit-era record.

Sources read for this report: `Instructions.md` (1915 lines), `Languages.md` (1218), `vclass.md` (985),
`VClass_Complete_Bangla_Requirements.md` (771), `PROJECT_STATUS.md`, `KNOWN_LIMITATIONS.md`,
`ARCHITECTURE.md`, `docs/00`–`docs/07` (PRD, roles, operating modes, acceptance criteria, system
architecture, AI pipeline, avatar engine, whiteboard engine, database design, security, privacy, cost,
deployment, offline, roadmap, test plan, audit).

---

## 1. The MVP acceptance scenario (E2E-01, 18 steps)

`docs/02-product/mvp-acceptance-criteria.md` says all 18 steps must pass in **one session on real
hardware with real speech**. Status today:

| # | Step | Status | What exists / what is missing |
|---|---|---|---|
| 1 | Teacher signs in with MFA | **missing** | No accounts at all; `mfa` appears only in `infrastructure/database/schema/0001_init.sql`, which nothing runs |
| 2 | Create a classroom | partial | A lesson file is created; no classroom row, no join code table |
| 3 | Upload 20 photos + 3 videos, consent first | **missing** | No upload path, no media storage, no consent record |
| 4 | Build an avatar from them | **missing** | The avatar is a fixed 2D drawing (ADR-036); no photo→avatar pipeline |
| 5 | Enrol the voice | **missing** | No embeddings, no enrolment |
| 6 | Start the live classroom | partial | LAN share with a ticket works; no media room, no control token |
| 7 | Student joins, cannot publish | done | Share ticket + read-only student view (ADR-016/017, 22 tests) |
| 8 | "আমি লিখতেছি" → walk to board | **missing** | Typed commands can walk/pick up the marker; speech cannot drive them |
| 9 | Board enters DICTATION | done | Modes exist in `engine/commands.ts`, `types.ts`, `classroom.ts` |
| 10 | Dictate an equation verbatim | **missing** | No ASR; typing works |
| 11 | "উভয় পাশে ২ দিয়ে গুণ করো" | partial | The command and the maths exist; the speech front end does not |
| 12 | "ABC মুছে দাও" selective erase | done | Selective erase with tests (ADR-011) |
| 13 | Language lock flips to `en` | partial | `SET_LANG` intent exists (`intent.ts`); locked only for typed input |
| 14 | "Stop writing" halts | partial | Writing state machine exists (`writing.ts`); no voice |
| 15 | Student sees identical board | partial | Board hashes match over SSE snapshots; never measured under load |
| 16 | End session, persist snapshot | done | Snapshot + schema-3 store (31 Rust tests) |
| 17 | Reload and reconstruct | done | Restore + replay |
| 18 | 20 s Wi-Fi drop, converge, no duplicates | **not tested** | `relay.ts` reconnects and keeps `seq`; no fault-injection test exists |

**Result: 5 of 18 steps pass today.** The blockers are concentrated in steps 1, 3–5 and 8–11 — all of them
need accounts, media/AI infrastructure or speech.

---

## 2. Per-area gates (AC sections 2.1–2.8)

| Area | Gates met | Missing |
|---|---|---|
| 2.1 Authority | AC-AUTH-1 (student cannot write: transport + API refusals tested) | AC-AUTH-2 (student speech ⇒ zero commands) impossible without ASR; AC-AUTH-3/5 voiceprint; AC-AUTH-4 300 ms cancel not implemented |
| 2.2 Speech | none | Everything: AC-SPEECH-1…6 need an ASR model, a 300-utterance set and 3 speakers. No model ships and no Bengali WER has ever been measured |
| 2.3 Board | AC-BOARD-1 (stable ids), AC-BOARD-3 (undo/redo, snapshot-based) | AC-BOARD-2 (20 erase trials), AC-BOARD-4 (4-browser Bengali/KaTeX rendering), AC-BOARD-5 (hand within 2 px) |
| 2.4 Maths | AC-MATH-1 partly (unit tests, no 200-item golden set), AC-MATH-4 partly (parser rejects junk) | Golden set, step-equivalence checker, 20-ambiguity set, 500-input fuzz, 3 s timeout proof |
| 2.5 Avatar | AC-AV-1 poses, AC-AV-5 badge present in both views | AC-AV-2 fps unmeasured, AC-AV-3 lip-sync (no voice at all), AC-AV-4 consent gate, AC-AV-6 kill switch |
| 2.6 Realtime | AC-RT-2 partly (hashes, no 30 checkpoint run) | AC-RT-1 latency, AC-RT-3 reconnect fault test, AC-RT-4 100 concurrent students, AC-RT-5 48 kbps audio |
| 2.7 Security | AC-SEC-4 partly (ticket, origin, role checks) | trufflehog/secret scan, dependency scan, IDOR probes, upload safety (no uploads exist), biometric access, deletion proof |
| 2.8 Operations | none | `docker compose up` (no compose file exists), restore drill, one trace across ASR→board (no OpenTelemetry), runbook drill |

`docs/06-delivery/test-reports/` is named by the Definition of Done and **does not exist**.

---

## 3. Feature gaps by area (with the reason each is hard)

1. **Speech in and out** — no ASR runtime (`whisper|sherpa|onnx` appear only as text in `models.ts`), no
   VAD, no TTS (`speechSynthesis` = 0), no lip-sync, no model download/manager. Electron has no Web Speech
   API, which is why the installed app has no voice at all today.
2. **Media classroom** — no WebRTC/`RTCPeerConnection`, no LiveKit, no STUN/TURN, no recording, no
   presence, no reconnection buffer for frames.
3. **Identity** — no teacher accounts, no student identity, no roles beyond one token, no audit of joins,
   no session expiry/refresh rotation.
4. **Curriculum and assessment** — no course→chapter tree (three free-text labels), no question bank, no
   quiz/assignment/attendance/report (`quiz|attendance|assignment` = 0 files), no PDF/image import, no
   slides.
5. **Maths and science breadth** — no trigonometry, vectors, matrices, probability, geometry construction,
   numerical methods; SymPy is not bundled so cubics/calculus need a system Python; no subject modules
   (physics/chemistry/biology/engineering/CS-visualisation).
6. **Board** — no group/ungroup, alignment, tables, matrices, number lines as objects, image/PDF objects,
   multi-object drag, marquee adding to a selection. (Turning, colour, copy, resize, rubber band are done.)
7. **Avatar** — 2D only; no 3D, no visemes, no gesture library, no walking path planning, no teacher
   likeness pipeline, no consent record.
8. **Hardware adaptivity** — a profile probe exists (`system-info.mjs`, budgets in `system.ts`) but no
   resource manager (load/unload on memory pressure), no measured frame times or startup times on real
   i3/8 GB/16 GB/32 GB hardware, no model-size ladder actually applied.
9. **Packaging** — unsigned NSIS installer, never launched on Windows by this project, no code signing, no
   auto-update, no crash reporting, no repair/uninstall drill, no macOS/Linux installer, Python not bundled.
10. **Delivery and security gates** — no CodeQL, no Dependabot, no SBOM, no secret scan, no Trivy, no
    Playwright E2E, no `docker-compose.yml`, no OpenTelemetry trace, no load test.

---

## 4. What is genuinely built (so the gaps above have context)

13.6k lines: board engine with 37 tests, exact maths (rationals, linear/quadratic/simultaneous,
factoring, statistics, polynomial plots), command registry with Bengali+English aliases and history,
intent parser for typed Bengali/English/mixed, writing state machine, LAN share with tickets and
revocation, Rust SQLite store with schema 3 + migrations + chain checksums, hardware probe with profiles,
model requirements table, lesson filing and search, replay, backup. Suites: web 436, launcher 82, Rust 31,
Python 29.

---

## 5. Order of work worth doing next

| # | Item | Why now | Verify by |
|---|---|---|---|
| 1 | New `GITHUB_TOKEN`, then release 0.1.4 | The teacher can finally see the new board and avatar | CI run + installer |
| 2 | Install on the real Windows laptop, record 4 numbers | Every performance decision waits on this | the numbers themselves |
| 3 | Energy VAD + whisper.cpp harness (no model) | Voice is the largest promise; a harness is testable without a model | VAD state tests, a 16 kHz fixture |
| 4 | Bundle Whisper tiny (quantised) + model manager with consent | First real offline voice | Bengali WER on 50 sentences |
| 5 | SymPy bundled via PyInstaller | Cubics/calculus without a system Python | CI build + offline run |
| 6 | Course→chapter tree + PDF/image import | Daily use of the board | migration + UI tests |
| 7 | TTS + viseme timeline | The teacher speaks | 80 ms offset test |
| 8 | Accounts + per-student identity + audit | Unblocks E2E steps 1, 7, and AC-SEC-3 | negative tests |
| 9 | WebRTC audio, then video, then TURN | Remote classes | two-network test |
| 10 | Code signing, auto-update, CodeQL/SBOM | Release readiness | CI gates |

---

## 6. What does not work at all in the installed app (verified 2026-12-27)

These are not "partial" — with the current code they cannot work, and each has the reason next to it.

| Feature | Why it cannot work | Evidence |
|---|---|---|
| Voice input / voice commands | The only speech path is the browser Speech API (`TeacherView.tsx:307`). Electron ships Chromium without Google's speech key, and the Electron main process installs **no microphone permission handler** (`main.mjs` has no `setPermissionRequestHandler`), so the app has neither a working recogniser nor a mic grant. Nothing else reads audio: `getUserMedia` appears nowhere. | grep: 1 hit, browser API only; `engine/vad.ts` exists but is not wired to any stream |
| The teacher speaking | No TTS (`speechSynthesis` = 0) and no viseme data, so the avatar's mouth never moves with sound. | grep |
| Teacher's own face/voice as the avatar | No photo/video upload, no consent record, no embedding store; the avatar is a fixed drawing. | `planResident`/ADR-036 |
| Audio/video in class | No WebRTC, no LiveKit, no TURN. The student receives board snapshots over SSE only. | code=0 hits for WebRTC/LiveKit |
| Accounts, MFA, per-student identity | `mfa` exists only in an unused SQL schema file. | `infrastructure/database/schema/0001_init.sql` |
| Quiz, attendance, assignments, reports | No table, no screen, no test: `quiz|attendance|assignment` = 0 files. | grep |
| PDF or image on the board | No PDF.js, no image object, no upload path. | grep |
| Remote classrooms | LAN only; no internet media. Restart closes live streams, but persisted links can rejoin. | `KNOWN_LIMITATIONS.md` #5 |
| Auto-update, crash report, repair | No `autoUpdater`, no crash reporter, no repair step in the installer. | grep |
| Code signing | Installer unsigned; SmartScreen warns. | release notes |
| Linux/macOS installers | `install.mjs` launchers only, not installers. | `KNOWN_LIMITATIONS.md` #14 |
| Anything at 100 students in one class | Not tested; the relay was never loaded beyond two windows. | `TESTING.md` |

## 7. Verification of this report (CI, checked 2026-12-27 with the maintainer's token)

| Commit | Workflow | Result |
|---|---|---|
| `465ea9f` (HEAD) | verify `52110282980` | **success** |
| `465ea9f` | release-windows `52110282883` | **success** |
| `c5cc066` | verify `52109789593` | success |
| `c5cc066` | release-windows `52109789519` | success |
| `6f99b9f` | verify `52109571840` | success |

Releases on GitHub: `v0.1.3` (Latest), `v0.1.2`, `v0.1.1`, `v0.1.0` (broken, labelled). **Everything built
after v0.1.3 — turning, colour, copy, multi-select, rubber band, the board-height avatar, the VAD and the
free-model planner — is in `main` and in CI, but not in any installer the teacher can download.**

## 8. Documentation that describes software which does not exist

| Claimed in docs | Files mentioning it | Code |
|---|---|---|
| LiveKit | 20 | 0 |
| PostgreSQL | 20 | 0 |
| WebRTC | 13 | 0 |
| Tauri 2 | 10 | 3 (only in prose/comments) |
| pgvector | 9 | 0 |
| Redis/Valkey | 8 | 0 |
| `docker compose` | 6 | 0 |
| OpenTelemetry | 5 | 0 |
| Playwright | 4 | 0 |

Those documents are design proposals, not descriptions of this build; `README.md` and `ARCHITECTURE.md` say
so, but `Languages.md` and `vclass.md` do not, which is why a reader can come away believing the app is
Tauri + Postgres + LiveKit when it is Node + Electron + SQLite + SSE.
