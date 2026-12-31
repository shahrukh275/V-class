# Gap report — what is missing, against the documents that define "done"

Date 2026-12-27, commit `6f99b9f`. Evidence column = a file, a grep or a test, not an opinion.
Rule followed: a row says "done" only when code **and** a test exist; everything else is a gap.

> **Addendum (2026-12-31):** this file is a commit-era record and its counts are not current. The
> current document-by-document audit is `FULL_GAP_ANALYSIS_2026-12-31.md`. Since this report was written,
> the tree gained a real coturn loopback relay test with short-lived HMAC credentials, a per-publisher
> stale-snapshot guard in the Rust relay, `/api/gateway/shards` health probes, a language-boundary CI gate,
> CodeQL/gitleaks/dependency/SBOM CI, Dependabot, and a KaTeX 0.19 upgrade that clears the only npm advisory.
> Still open: accounts/MFA, Bengali WER, TTS, a public-NAT media tier, a shared fleet store, a measured
> 100-student class, code signing, a real phone run and accessibility.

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
9. **Packaging** — unsigned NSIS installer; CI now silently installs it and starts the server, but no GUI
   window is opened, no code signing, no
   auto-update, no crash reporting, no repair/uninstall drill, no macOS/Linux installer, Python not bundled.
10. **Delivery and security gates** — no CodeQL, no Dependabot, no SBOM, no secret scan, no Trivy, no
    Playwright E2E, no `docker-compose.yml`, no OpenTelemetry trace, no load test.

---

## 4. What is genuinely built (so the gaps above have context)

13.6k lines at that commit: board engine with 37 tests, exact maths (rationals, linear/quadratic/simultaneous,
factoring, statistics, polynomial plots), command registry with Bengali+English aliases and history,
intent parser for typed Bengali/English/mixed, writing state machine, LAN share with tickets and
revocation, Rust SQLite store with schema 3 + migrations + chain checksums, hardware probe with profiles,
model requirements table, lesson filing and search, replay, backup. Suites at that commit: web 436, launcher 82, Rust 31,
Python 29. (Today: 760 web tests in 56 files, 37 Go, 43 Rust, 49 Python — the launcher is gone, ADR-048.)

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

## 6. What does not work at all in the installed app (re-checked 2026-12-29)

The first version of this section was written on 2026-12-27, when the desktop app was an Electron shell.
That shell was deleted in ADR-048 and most of its rows are now false — audio commands, two-way media, the
quiz API, image upload and the class feed all exist. The rows below are the ones that still hold; each has
the reason next to it, so nothing here is a wish.

| Feature | Why it cannot work today | Where |
|---|---|---|
| Voice input **offline** | the only recogniser is the browser Speech API, which needs Chrome/Edge with Google's key; no model ships. `POST /asr` accepts a 16 kHz WAV but only calls a whisper.cpp model the operator installs. | `TeacherView.tsx` mic, `engine/offline-asr.ts`, `crates/vclass-server/src/asr.rs` |
| Bengali accuracy | never measured: the benchmark harness exists, the model and corpus do not. Do not claim Bengali ASR. | `services/ai/vclass_ai/benchmark.py`, `docs/06-delivery/mvp-verification.md` |
| Text-to-speech | removed on purpose (ADR-041). The only voice is the real teacher's; the mouth follows that voice by an energy envelope, not visemes. | `engine/lipsync.ts` |
| The teacher's own face | no photo or video upload and no consent record, because every "one photo → talking head" pipeline here is licence-trapped. Five coded presets only (ADR-061). | `engine/look.ts`, licensing matrix |
| Internet audio/video on a strict NAT | WebRTC runs as a mesh with host candidates and a free STUN server; there is no TURN and no SFU, so symmetric NATs fail. | `engine/rtc.ts`, `services/gateway/README.md` |
| Accounts, MFA, per-student identity | none. Teacher authority is a token and a UI boundary; a share link is a capability; student names are self-declared. | `share.rs`, gateway `assessment` |
| ~~Attendance~~ — **closed 2026-12-29** | the gateway now keeps a per-room register (open/close, student check-in, teacher correction, CSV) and the teacher panel folds a paper's answers into a per-student mark sheet; ADR-062. It is a roll call with self-declared names, not identity. | `services/gateway/attendance.go`, `src/attendance.ts`, ADR-062 |
| Assignments, term reports, a subject gradebook | still nothing: a paper produces one mark sheet, and there is no assignment object, no per-subject aggregation and no report card. | `services/gateway` |
| A PDF page **on the board** | a PDF can be sent to students through the class feed, but nothing rasterises a page onto the board; images can be placed, PDFs cannot. | `components/TeacherView.tsx` feed, `BoardLayer.tsx` |
| Calculus and cubics offline | the offline engine stops at polynomials, linear/quadratic and pairs of linear equations; the rest needs the SymPy sidecar running. No graphs of functions. | `engine/math/`, ADR-018/019 |
| Auto-update, crash report, repair | no updater, no crash reporter, no repair step. | `packaging/windows` |
| Code signing | the NSIS installer is unsigned, so SmartScreen warns. | release notes |
| Linux/macOS installers | none; the Windows zip/NSIS is the only packaged build, and Tauri is not built. | `packaging/`, ADR-019 |
| 100 students in one class | never loaded: the relay was exercised with two windows, the gateway with unit tests. The missing tier is SFU/TURN plus persistent stores, not a rewrite. | `docs/03-architecture/language-and-stack-matrix.md` §4 |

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

Re-checked 2026-12-29 against the tree. Two rows of the original table no longer hold and have moved to
their own list below; the rest still describe nothing that exists.

**No longer true (code exists since this report was written):**

| Claimed in docs | Code today |
|---|---|
| LiveKit | `apps/web/src/engine/sfu.ts` joins a room when the gateway hands out a token and falls back to the mesh; `deploy/media` + `/api/gateway/sfu/token` are started and smoke-tested, never joined by a real browser pair |
| WebRTC | `apps/web/src/engine/rtc.ts`, `TeacherCamera`, `StudentVideo` — a mesh that works on a LAN; no TURN/SFU on a strict NAT |

**Still documentation only:**

| Claimed in docs | Files mentioning it | Code |
|---|---|---|
| PostgreSQL | 20 | 0 (the schema applies, nothing runs it) |
| Tauri 2 | 10 | 0 (prose only; the shell is the Rust server) |
| pgvector | 9 | 0 |
| Redis/Valkey | 8 | 0 |
| `docker compose` | 6 | 0 |
| OpenTelemetry | 5 | 0 |
| Playwright | 4 | 0 |

Those documents are design proposals, not descriptions of this build; `README.md` and `ARCHITECTURE.md` say
so, but `Languages.md` and `vclass.md` do not, which is why a reader can come away believing the app is
Tauri + Postgres + LiveKit when it is a Rust local server + SQLite + SSE, with an optional Go gateway and an
optional LiveKit tier.

---

## Addendum — 2026-12-30 (commit `61a916a` + Windows smoke test)

This addendum supersedes the counts and "still missing" list above where they differ. It is a status
map, not a claim that every product requirement is finished.

### What now exists (the old report said missing or partial)

| Area | Current state | Evidence |
|---|---|---|
| Offline/APK password gate | `TeacherEntry` gates the packed APK copy (`vclass.local`), a static build, the Vite dev server and `?offline=1`; only the SHA-256 digest ships; unlock is per-tab `sessionStorage`; wrong password opens nothing | `engine/offline-lock.ts`, `OfflineLock`, `tests/offline-lock.test.ts`, `offline-gate.test.ts` |
| Move one line / a chosen block | a drag on an unselected painted line detaches it; a rubber band over part of a paragraph splits it first; a selected block drags whole; one undo step | `Board.splitLine`, `Board.moveMany`, `board-line-drag.test.ts`, `board-selection-move.test.ts` |
| Fit a 50–100-line page | up to four columns at ≥ 18 px, one undo step, spoken `সব দেখাও` / `fit the board` | `engine/fit.ts`, ADR-074 |
| Class register / quiz / marks / feed / homework | link-scoped online features with CSV; `--data` snapshots; not identity or proctoring | `attendance.go`, `assessment.go`, `feed.go`, `assignments.go` |
| Raise hand | per-room student cue on the gateway and the Rust LAN relay, teacher-only read/lower, 100/room cap; gateway `hands.json` | `hands.go`, `relay.rs`, `hands.test.ts`, ADR-077 |
| Android APK | installs and opens on an Android 34 x86_64 emulator; debug-signed; no KVM in this container | `docs/06-delivery/mvp-verification.md` |
| Windows installer | CI silently installs it, checks the installed files, starts the server and calls `/api/health`; **runs `52832052420` and `52877380568` passed** (`{"ok":true,...}`; installed page rendered at 1280×800) | `.github/workflows/release-windows.yml` |
| TURN / LiveKit start | short-lived TURN credentials and SFU token endpoint exist; coturn/LiveKit not run for a real browser pair | `turn.go`, `sfu.go`, `deploy/media` |
| PostgreSQL schema | applies to `pgvector/pgvector:pg17`; idempotency/lease tested; **not the shipped runtime** (SQLite) | `0001_init.sql`, `database-design.md` |
| VPS compose | Caddy + Go gateway + classroom image + coturn, optional SFU profile | `deploy/vps` |

### The gaps that still block "finished"

1. **Identity, accounts, MFA and RBAC are not implemented.** Teacher authority is a token; student
   authority is a room link; attendance and quiz names are self-declared. The register must not be sold
   as attendance evidence, and the quiz is not proctoring.
2. **Bengali ASR quality is unmeasured.** The optional 357 MB int8 ONNX graph returns Bengali script and
   is fast on the synthetic sentence, but no real-speech WER/CER corpus exists; browser recognition needs
   the vendor network. This is the largest offline gap.
3. **No neural TTS.** The virtual teacher is silent and mimes the teacher by energy envelope; no lip-sync
   model ships.
4. **No measured TURN/SFU path.** The code and tokens exist, but no public coturn relay, no two-browser
   LiveKit join and no strict-NAT test were run.
5. **No capacity proof.** No 100-student, 1,000-room or 100,000-teacher load test. One Rust shard caps
   rooms/viewers; the gateway's quiz/feed/hands snapshots are one directory per process, not a shared
   fleet store.
6. **Windows is install-smoke only; Android is emulator/debug only.** Windows run `52832052420` passed
   the silent install + `/api/health` smoke; Android run `52863293216` built and installed the current APK
   and rendered the role screen. Still missing: a Windows GUI launch, a physical phone, a signed installer,
   and a Play listing.
7. **The cloud data tier is design only.** PostgreSQL/pgvector/Redis/Valkey/SeaweedFS/OpenTelemetry are
   not in the shipped runtime; there is no object storage, virus scan or media moderation.
8. **Multi-teacher conflict.** Several teacher tokens share one publisher id; the last board snapshot
   wins, no CRDT merge.
9. **Offline maths is bounded.** Polynomials, linear/quadratic and linear pairs; calculus/cubics need the
   SymPy sidecar; no graphs.
10. **Accessibility and localisation are incomplete.** Most strings are bn/en, but there is no screen
    reader pass, keyboard-only board workflow, or high-contrast audit.

### Language division (keep it, do not rewrite working layers)

| Layer | Language | Why |
|---|---|---|
| C++ | `crates/vclass-server/cpp/audio_codec.cpp` PCM16→ADPCM hot loop | the only measured CPU hot path; browser WebRTC/Opus is already native C++ |
| Rust | local server, relay, share tickets, SQLite store, AI proxy, security boundary | memory safety for untrusted student input, one binary, predictable latency |
| Go | online gateway, shard routing, teacher-token/licence mapping, quiz/register/feed/hands | simple concurrency and a small static binary for the network edge |
| Python | `services/ai` SymPy sidecar and ASR (`wav2vec2`/whisper.cpp) | the ML/maths ecosystem; optional and replaceable |
| TypeScript | browser UI, board engine, intent/maths | the browser cannot run Rust/C++ in the UI without a rewrite that adds no measured speed |
| Java | Android shell (`apps/android`) | one `Activity` + `WebView`; no Kotlin/Compose/AndroidX |

The 100 / 100,000 / 1,000,000 targets need an SFU/TURN tier, persistent distributed stores and more
gateway/Rust shards — not a language swap. A new layer still needs a caller, a benchmark and a test.
