# Gap audit — what is missing, what is partial, what is unverified

Audited on **2027-01-02** against the tree at commit `34a6f44`, then re-read and re-run after ADR-156 on the same day,
by reading the source and by running every suite that this container can run. This file is the honest answer to "what is
still not there", and it is meant to be edited as gaps close — a gap that has closed must not stay on this list. The
ADR-156 pass closed four defects: a wrong `∫√(x²−1)` answer, the two archyperbolic integrals, the roll's absence from
the room trail, and 44.1 kHz being resampled in JavaScript.

## How each claim was checked

| Suite | Command | Result on 2027-01-02 |
|---|---|---|
| web | `npm test` in `apps/web` | **149 files, 1548 tests, 0 skipped** (the nine `session-store` cases run against `target/debug/vclass-server`) |
| gateway | `go test ./...` in `services/gateway` | **93 tests**, `go vet` clean (local Go 1.24.6) |
| Rust | `cargo test --workspace` | **103 tests** (core + server) |
| Python | `python3 -m pytest -q` in `services/ai` | **102 passed, 1 skipped** — all of them run now that `sympy` and `pytest` are installed here |

Every row below names the file that decides it. Where a claim was checked by running something, the test file is named
too: a claim without a test or a run is either listed under **(গ)** or not made at all.

## (ক) Not built — the feature does not exist

| # | Missing | What exists instead | Effect | What it needs |
|---|---|---|---|---|
| ক১ | **Accounts, MFA, RBAC** | PostgreSQL tables in `infrastructure/database/schema/0001_init.sql` that no runtime reads; authority is a teacher token plus a room link | "who is the teacher" cannot be proven and no school-level permission exists | an ADR first, then an identity service — a product decision, not a coding gap |
| ক২ | **Bengali neural TTS** | `SpeechCard` speaks through the OS/browser `speechSynthesis` (`engine/speech.ts`) | a robotic voice that differs per device, and no voice at all on a device without one | a licence-clean Bengali voice model and ~200 MB of bundle; check `docs/01-discovery/licensing-matrix.md` before choosing one |
| ক৩ | **Real proctoring** | `submitAnswer(..., camera)` sends a `camera: true` flag the client sets itself (`assessment.ts`) | an exam cannot detect a second person or a second screen | identity server-side (ক১) plus a signed proctor session; today the flag is a reminder, not a check |
| ক৪ | **Payment automation** | `scripts/issue-license.mjs` (`issue`, `renew`, `expiring`, `invoice`, `remind`, `fingerprint`) — run by hand | invoicing and reminders work but nobody is billed automatically | a payment gateway and an account system (ক১); money and accounts are the owner's decision |
| ক৫ | **Live lesson sync** (partly closed) | **ADR-131 closed the one-shot case**: `PUT/GET/DELETE /api/gateway/store/{room}` keeps one class book per room. There is still **no** continuous sync | a lesson moves when the teacher saves and fetches it; two devices editing the same lesson at once do not converge | a server-side document store with change tracking — much bigger than ADR-131 |
| ক৬ | **Fleet store (Postgres at runtime)** | the schema exists and has been applied to `pgvector/pgvector:pg17`; **no Go or Rust code opens a database** (`grep -rn postgres services/*/*.go crates/*/src` is empty) | two gateways keep two separate quiz/register/feed/class books | a store interface plus a Postgres implementation (and `sqlc`-style generated access) |
| ক৭ | **CRDT / concurrent teachers** | the relay keeps a per-publisher high-water mark and refuses a stale snapshot (ADR-079); the gateway gives every teacher token the same publisher id | last snapshot wins: two teachers writing at once lose one of the two lessons | a CRDT layer in the board model, which changes `Board` and every command that writes |
| ক৮ | **iOS app, Play listing, code signing** | `apps/android` builds a debug APK; `.github/workflows/android.yml` builds a **school-signed** release only when a keystore secret exists, and none exists | SmartScreen warns on the Windows installer; Play needs an upload key, a release build and a listing | certificates, a developer account and a store listing — the owner's accounts |
| ক৯ | **Penetration test and a formal WCAG audit** | 109 `aria-label`/`role` attributes in `apps/web/src`, `title` on the icon buttons, and **board contrast measured at WCAG AA or better on all four themes** (ADR-133, `docs/06-delivery/accessibility.md`); no screen-reader run, no axe in CI and no external audit | a school's procurement questionnaire can be answered on contrast and keyboard, not on conformance | axe-core in CI, a screen-reader pass and an outside assessor; see (গ) |

## (খ) Built, but partial — the limits that ride with each feature

### খ১ Identity, roll and gradebook
- **The roll with a six-character join code exists on both servers** — `services/gateway/roster.go` and
  `crates/vclass-server/src/local_roster.rs` answer the same contract (ADR-116/120/127/129), and
  `GradebookPanel.tsx` + `gradebook.ts` join it against quiz, homework and marks (`tests/roster.test.ts`, the
  "the gradebook joins on the roll, not on a typed name" block).
- **The limits that are real:** a code is a bearer key — whoever knows it is that student, and a reissued code ends the
  old device's authority instead of recovering an account; the roll is not attendance evidence and not a gradebook of
  record; the gateway keeps its signing key at `<data>/student-secret`, so a restart keeps tokens **only** when
  `--data` is set; without it, every student rejoins with their code.
- **No password reset**: a lost code is a reissued code, which is what `rotateEveryRosterCode` does.

### খ২ Classroom data
- **Quiz** is link-scoped; names are self-declared in a room with no roll; there is no score — `check` means "the
  teacher read this paper".
- **Attendance** is a roll call. A check-in into a closed roll is a 409; a teacher-added row is written with
  `firstAt = 0` so the sheet never claims a check-in that did not happen.
- **Homework** is typed text and a tick; the CSV is the record.
- **Class feed** caps a file at 5 MB by magic bytes and a room at 64 MB, but it does **not** virus-scan, re-encode or
  strip metadata server-side. `cleanPhoto` strips EXIF in the browser before upload — the guarantee is "the app does not
  upload metadata", not "the server strips it".
- **Recordings** are link-scoped, 512 MB per file, 40 per room, 4 GB per room (oldest dropped), and swept by
  `POST /api/metrics/sweep?days=N`. There is no remux, no transcode and no fleet store.

### খ৩ Voice and media
- **Offline Bengali ASR is real but not shipped in the repo**: `services/ai/vclass_ai/asr.py` has an int8 ONNX path
  (`model_int8.onnx`, 357 MB) built by `scripts/build-asr-onnx.py` from `arijitx/wav2vec2-xls-r-300m-bengali`, and a
  whisper.cpp path for English. **Neither model file is committed**; a fresh install has no offline Bengali voice until
  the model is fetched or the Windows build bundles it (`continue-on-error`).
- **The browser recogniser is the default** and usually calls a vendor cloud; it is the wrong choice offline.
- **Teacher voice** is PCM16 (ADPCM optionally), not Opus; it is a fan-out over SSE, and it needs TURN on a strict NAT.
- **Camera/microphone** fall back from LiveKit to a mesh. A public coturn, a browser LiveKit join and a 10–30 student
  media load are **unmeasured**; a phone student cannot cast a screen (no `getDisplayMedia` in the Android WebView).
- **Present screen** is desktop-only, captures no window audio, and is not recorded.

### খ৪ Board and documents
- **PDF**: page images plus a local word index (`engine/book-text.ts`) and selectable line boxes (ADR-100 amendment).
  A scanned page has no text layer and the box says so.
- **PPTX**: a chart is drawn only from its cached numbers (no cache → refused); SmartArt is a numbered stack of its
  points; transitions, animations and embedded video are not reproduced.
- **DOCX**: a reading view — styles, headers, footnotes, equations and tracked changes are not reproduced, and a table
  arrives as its paragraphs rather than a grid (`docxBlocks` walks `w:p` in document order).
- **Board**: groups nest inside the id path; a group with a locked member refuses to move; a rubber band replaces the
  selection unless Shift adds (ADR-095); a connector is a straight, elbow or curved arrow (ADR-112/124/148).
- **Offline maths** covers polynomials, linear/quadratic/cubic-with-rational-root, pairs and triples of linear
  equations, exact calculus through its own table (now including `sin²u`, `cos²u`, `sec²u`, `csc²u`, `1/(1+u²)` and
  `1/√(1−u²)`), 0/0 limits by cancellation, an infinite GP, and since ADR-134 the five Maclaurin series a school asks for.
  ADR-156 closed the two archyperbolic roots (`√(u²±a²)`, answered with the log pair) and added the logarithmic
  derivative (`1/(x ln x)`, `ln x / x`) and `ln((ax+b)^k)`; every printed antiderivative is now differentiated back by
  `tests/integral-correctness.test.ts` and by `services/ai/tests/test_integral_parity.py`.
  ADR-157 closed the *bracket* gap that made several of those unreachable: a function name inside a run of letters is its
  own token, so `x ln x`, `sin²x`, `ln x / x` and `1/(x ln x)` are read as the textbook writes them, and the same reading
  gives `∫x² ln x dx`, `simplify sin²x + cos²x = 1`, `1 − cos²x = sin²x` and the series limits
  `(sin x − x)/x³ = −1/6`, `(tan x − x)/x³ = 1/3`, `(x − sin x)/x³ = 1/6` offline.
  ADR-158 answers the three equations a Class 9 class asks: a **rational** equation (`1/(x-2) = 3` → `x = 7/3`, which
  used to answer `1/5` because the extractor had dropped the brackets), a **radical** equation (`√(x+3) = x−3` → `x = 6`,
  with the extraneous `x = 1` printed and rejected) and a **biquadratic** (`x⁴−5x²+4 = 0` → `x = ±1, ±2`).
  ADR-161 adds three measurement/combinatorics answers that were missing or wrong: a triangle's area (Heron from three
  sides, `½ab sin C` from two sides and the angle — it used to answer Pythagoras and ignore the third side), an AP read
  from the sequence the teacher lists (`2, 5, 8, … 10তম পদ` → `t₁₀ = 29`, general term → `t_n = 3n − 1`) and `nCr`
  notation (`5C2` → 10).
  Still escalated to the SymPy sidecar: `e^{x²}`, a shifted `ln` inside a product, a repeated irreducible quadratic, a
  general trig identity (`sin²x − cos²x`), a shifted expansion (`e^{x+1}`), a rootless cubic, a quartic with an odd power
  (`x⁴ − x + 1`), a rational equation with two fractions per side, a radical equation with two roots, a log equation with
  an irrational root or `ln` beyond `ln x = 0`, a log of a variable base, a triangle given by two sides and a
  non-included angle, and an area in a named unit (the answer carries no `cm²`). A word in a
  calculus sentence is dropped, not multiplied into the expression (ADR-157).

### খ৫ Features added late in this cycle
- **Page sorter** (`PageSorterPanel`): a row drags onto another row to move a page, `↑`/`↓` move one step, 🗑 deletes
  with a confirm and the board's own undo returns it, `✕` drops a seam, and **🖼 প্রতি পাতা PNG · Each page** saves one
  PNG per page with "পাতা n / N" in the corner (ADR-132). Pages are break lines (ADR-110), so there is no separate page
  storage; a page cannot be dragged onto a position it would swap past more than one page at a time, and a page has no
  title of its own.
- **Read aloud** uses the host voice at four rates, with no highlight-while-reading.
- **Manipulatives**: a dice roll and a spinner run a short animation through `rollFrames`/`spinFaces` (ADR-123); the
  result is written as an ordinary board object.
- **Shape fill** takes a local PNG/JPEG/WebP under 3 MB; no SVG, no crop or zoom.
- **Roster**: reissue one code, or every code in one press (ADR-127/129); a card can be printed with a QR that carries
  the child's code. Deleting a single student is a rebuild of the roll, not a per-row delete.
- **Handwriting** reads one glyph: `0`–`9` (ADR-119) and a capital `A`–`Z` (amendment). It is a $P point-cloud match
  against built-in shapes plus the teacher's own taught strokes — it is not a handwriting recogniser, and no accuracy on
  real hands is measured.

### খ৬ The class book (ADR-131, this cycle)
- One JSON book per room on **one** gateway's disk; last save wins; 8 MB cap; the student share ticket can never read
  it. It is a deliberate save and fetch — not a live sync, not a fleet store.

## (গ) Unverified — these are the real blockers on any claim

| Question | State | Effect |
|---|---|---|
| **Bengali WER on real speech** | only synthetic sentences were measured; `vclass_ai/report.py` is the harness and no corpus exists (`--min-hours` refuses to publish without one) | "a Bengali voice classroom" cannot be claimed |
| APK on a **real phone** | Android 11 **emulator** only | echo cancellation, the document picker and the camera on real hardware are unknown |
| Real Windows **touch/pen** | never run | palm rejection and pen latency are unknown |
| A cheap laptop's frame time | never measured | the ≤16 ms target is unproven |
| Public **coturn**, real TLS, LiveKit join | coturn was measured on **loopback** (20/20 packets); TLS only inside the containers | video across a strict NAT is unproven |
| 10–30 student **media** load | no test; the board fan-out is measured separately (1000 viewers, p99 8.3 ms) | do not quote the board numbers as "students on video" |
| Latency, capacity, price | every number is a target or an assumption | no figure can be promised to a school |
| A whole lesson on a phone | not run | a long lesson on a small screen is unknown |
| Accessibility and penetration | never run | procurement may block (ক৯) |
| Windows installer **GUI** | CI installs it silently and reads `/api/health`; no interactive window was opened; it is unsigned | SmartScreen will warn a school |

## (ঘ) Documentation that was wrong, and is now fixed

| Claim that was stale | Truth on 2027-01-02 | Where it is fixed |
|---|---|---|
| "1014 / 1188 / 1295 tests" in `AGENTS.md` and `apps/web/README.md` | **1304 tests in 124 files** | both files, this commit |
| "The LAN Rust server has no roll" | `crates/vclass-server/src/local_roster.rs` answers the gateway contract (ADR-120) | `AGENTS.md`, this file |
| "There is no gradebook UI" | `GradebookPanel.tsx` + `src/gradebook.ts`, with its cases in `tests/roster.test.ts` | this file |
| "A gateway restart rotates the student secret" | `Roster.loadSecret` keeps `<data>/student-secret`, so tokens survive a restart when `--data` is set | this file, `AGENTS.md` |
| "No QR scanner / no notification / no PDF search / no PPTX chart" | all four exist: `engine/scan.ts`, `engine/notify.ts`, `engine/book-text.ts`, `chart-import.ts` | `KNOWN_LIMITATIONS.md`, this file |
| "No push notification" | a **browser** notification is shown for a new quiz, an exam, the roll and a new task while the page is open (`engine/notify.ts`, `NotifyBell`); there is no server push (no VAPID, no service-worker push) | `KNOWN_LIMITATIONS.md` |
| "The APK is debug-signed, full stop" | the workflow builds a **school-signed** release when a keystore secret is present; none is present, so what ships is debug-signed | `KNOWN_LIMITATIONS.md` |
| "Hindi/Marathi…" style language claims | not made anywhere; the ASR table refuses an unsupported script | — |

## What can still be developed without the owner

1. A **CRDT or operational-transform layer** for the board (ক৭) — the largest remaining engineering item that needs no
   outside input.
2. A **Postgres-backed store** behind the existing `--data` interfaces (ক৬), verified against `pgvector/pgvector:pg17`.
3. **DOCX tables as a grid** and PPTX transition *timings* (informational only).
4. **The rest of a WCAG self-audit**: an axe-core CI job over the four views, a keyboard-only walkthrough script and a
   screen-reader pass on the student view (`docs/06-delivery/accessibility.md` records what is measured today).

## What needs the owner

1. **10–15 minutes of real class audio** (`lesson.wav` + `lesson.txt`) → the Bengali WER number, one command.
2. **A VPS with a domain** → real TLS, a public coturn relay, and a media load test.
3. **One phone and one Windows touch display** → the device rows in (গ).
