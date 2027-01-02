# AGENTS.md — repository memory

Persistent context for AI agents and humans working in this repo. Keep it short and current; move
detail into `docs/`.

## What this project is

**V-Class** — a live classroom where an authorised teacher speaks (Bengali / English / mixed) and an
AI-generated virtual teacher performs the teaching on a shared, object-based board that every student
sees in sync.

## Current state (update this section when it changes)

- **Phase 1 complete**: design documents in `docs/` + PostgreSQL schema.
- **Phase 2 in progress**: a **running local classroom** in `apps/web` (TypeScript + React + Vite),
  teacher view at `/`, student view at `/?view=student`, plus one **Rust local server** in
  `crates/vclass-server` (static app, SSE relay, share tickets, store API, AI proxy). No accounts,
  no bundled TTS. Offline Bengali speech is now optional but real: `scripts/fetch-asr-model.mjs
  --engine wav2vec2` fetches an Apache-2.0 Bengali model into `models/` and the release workflow tries to
  bundle it (ADR-070); stock Whisper is kept for English only because it mis-scripts Bengali. The Node launcher and Electron shell were deleted; the
  Windows release is a per-user NSIS installer plus a portable zip (Tauri is a later step).
- **Milestones delivered** (details and evidence in `PROJECT_STATUS.md`): classroom + speech control,
  sharing (link, QR, password, expiry), spoken mathematics, any single unknown, offline server, LAN
  relay, drawing and pointing, lesson replay, simultaneous equations in two unknowns, a saved class on
  disk (`crates/vclass-core` + `crates/vclass-server/src/store_api.rs`, ADR-017), crash-recovery autosave, the optional SymPy service (ADR-018), and the online
  gateway with sharded rooms, quizzes, a class register (attendance) and a derived mark sheet, class
  messages/materials and private student submissions (ADR-050/051/052/062), and the language/scale review that keeps the working stack and names SFU/TURN plus
  persistent distributed stores as the missing scale tier (milestone 42).
- **Offline quiz and exam** (ADR-090): the Rust local server now answers
  `/api/gateway/assessment/{room}` (publish/read/close), `/answer` and `/results`. Teacher calls use the
  local token; the active paper and a student answer use the room's share ticket, exactly like the board
  stream. The student payload has prompts and options only; a second answer replaces the first; an exam
  answer without `camera: true` is refused. With `--data` the paper and answers snapshot to
  `<data>.assessment.json` and survive a restart. `AssessmentPanel` picks the gateway when one is
  configured and the local server otherwise, so the same panel works online and offline. A local quiz is
  link-scoped, not identity or proctoring.
- **A 0/0 limit is cancelled, not refused** (ADR-130). `limits.ts` reads the expression as a pair of polynomials
  (`splitPolys`) and, while both sides vanish at the point, divides each by `x − a` with synthetic division on exact
  coefficients (`divideByRoot`, at most six times), then substitutes again — so `(x²−1)/(x−1) @ 1` is 2 and
  `x²/x @ 0` is 0. A reciprocal of a constant is a coefficient, not a factor. A non-polynomial pair (`sin(x)/x`) or a
  form that is still 0/0 is refused exactly as before, and a plain `1/x @ 0` has nothing to cancel and stays refused.
  `∫tan u du = −ln(cos u)/a` and `∫cot u du = ln(sin u)/a` are in the table (no modulus in the tree, the note says so),
  and `gp-inf:a=…,r=…` sums a geometric series to infinity with `অসীমে বিচ্যুত · diverges` when `|r| ≥ 1`;
  `fields`/`parseFields` read `r=1/2` as a fraction.
- **Limits are exact offline too** (ADR-128). `engine/math/limits.ts` answers a limit **at a point** by exact
  substitution (`Frac`, so `x^2+1` at `-1/2` is `5/4`) and **at ±∞** by comparing degrees (polynomial parity decides
  `±∞`; a rational is `0`, the leading ratio, or `±∞`). `1/x` is `x^-1`, so a product is split into top and bottom
  first. `limitFromSentence` reads bn/en/mixed ("x^2 + 1 এর লিমিট x = 2", "limit of x^2/x as x tends to infinity",
  "1/x এর সীমা x → 0") and the engine form is `"<expr> @ <target>"`. It **refuses** `0/0`, `π`/`e`, a fractional power
  and any `fn` node with a bilingual "SymPy লাগবে" and `runMathActionWithAi` escalates; never approximate. The intent
  claims a sentence only when a point is found, so "এর সীমা" in prose stays prose. `constantValue` in `symbolic.ts`
  returns `null` for a reciprocal power (it used to throw while printing `x^(1/2)`).
- **The offline engine writes series too, and knows more integrals** (ADR-134): `engine/math/series.ts` owns the Maclaurin
  table (`e^u`, `sin u`, `cos u`, `ln(1+u)`, `1/(1−u)`) with exact `Frac` coefficients in ascending order, counts *written*
  terms, and refuses a shifted argument (`e^{x+1}`) or anything off the table so SymPy still gets it. The verb
  (`series|maclaurin|taylor|ধারা|শ্রেণি`) is matched **before** the plain expand verb. `integrate()` also owns `sin²u`,
  `cos²u`, `sec²u`, `csc²u`, `1/(1+u²)` → `arctan` and `1/√(1−u²)` → `arcsin`, with the perfect-square scaled forms.
- **The public gateway has one ceiling** (`services/gateway/ratelimit.go`, ADR-135): a token bucket per client, 120/s
  burst 240 (`VCLASS_RATE_PER_SECOND`/`VCLASS_RATE_BURST`, `0` disables), keyed by the **teacher token** when present and
  by socket address otherwise. `X-Forwarded-For` is ignored on purpose — a client that reaches the gateway directly can
  set it. The map holds a short token hash, is capped at 4096 clients, and `/api/gateway/health` is exempt because it is
  what a dead-shard probe reads. A refusal is 429 + `Retry-After: 1`.
- **The offline engine differentiates and integrates beyond polynomials** (ADR-099):
  `engine/math/symbolic.ts` is an exact expression tree (`BigInt` `Frac`) with a Pratt parser and
  `differentiate`/`integrate`/`latex`; `calculus.ts` keeps the polynomial path and falls back to it. It owns
  sums, constant multiples, product, quotient, chain, powers, `e^u`, `ln u`, `sqrt u`, `sin/cos/tan u`, and
  integrates powers, `1/x`, `e^{au}`, `sin/cos(au+b)` and `ln u`; anything outside that table throws so
  `runMathActionWithAi` still escalates to the SymPy sidecar. A calculus verb is matched in `intent.ts`
  **before** the science pack (otherwise `differentiate sin(2x)` was read as a standard angle `trig:sin:2`)
  and the expression is read from the raw sentence, because normalisation drops the bracket `ln` needs.
- **A student device is told when a quiz opens** (ADR-099): `engine/notify.ts` (`noticesFor` pure,
  `showNotice` never throws, `announce` from an existing poll) fires a browser notification for a new quiz,
  an exam (with the camera reminder), the roll opening and a newly set task. `NotifyBell` in the student top
  bar is the tap that grants permission; a device without the Notification API shows no bell and the class is
  unchanged. It is a convenience over link-scoped data, not evidence of attendance.
- **Deterministic maths grew up** (ADR-091): `engine/math/solver.ts` solves a cubic with a rational root
  (synthetic division + exact quadratic factor), `engine/math/advanced.ts` gives 2×2/3×3 determinant and
  inverse, and `engine/math/three.ts` solves a three-unknown system and substitutes the answer back into
  all three equations before the green line. A cubic with **no** rational root is now answered offline and
  numerically (ADR-125): `engine/math/cubic.ts` depresses it, reads the discriminant as a `Frac`, uses Cardano
  or the trigonometric form, polishes with Newton and **substitutes every root back** before it is printed — a
  root that fails the check throws, so the class gets "start the SymPy service" rather than a wrong number. A
  singular or inconsistent system refuses.
- **Spotlight and random picker** (ADR-091): `Classroom.spotlight` is `{x, y, r}` in the snapshot and
  `Stage` paints a dimming mask, so teacher and students see the same lit area. The dock's **বাছাই · Pick**
  menu keeps a name list in `localStorage` and draws one at random; nothing is uploaded.
- **Optional AI sidecar** (`services/ai`, ADR-018/020): Python + SymPy for the mathematics the offline
  engine does not own (calculus, cubics, equation pairs) and a second opinion on speech the fast parser
  rejected. The Rust server starts it when Python and SymPy exist, proxies `/api/ai/*` for a loopback peer
  only, and teaching is unchanged when it is stopped (`--no-ai`).
- **Offline Bengali speech** (ADR-070): `services/ai/vclass_ai/asr.py` has two backends behind
  `transcribe_any` — a wav2vec2 model *directory* (Bengali default, `VCLASS_ASR_ENGINE=wav2vec2`) and a
  whisper.cpp `.bin` *file* (English). Measured on a synthetic Bengali sentence: whisper-tiny/base/small
  returned Latin letters or Telugu/Gurmukhi glyphs, the wav2vec2 model returned Bengali script
  (`দিকস জোভ ৫াসমান ৭`) in 1.0–1.5 s. The voice panel shows the active recogniser, switches with one tap,
  falls back to local automatically on `language-not-supported`, and posts each finished utterance from a
  9 s ring buffer with no button press. **No WER is measured on real speech** — `benchmark.py` has no
  Bengali corpus yet. The Windows step that bundles the model is `continue-on-error` (installer +1.7 GB).
- **Speech benchmark / voice / media foundation** (milestone 50): `services/ai/vclass_ai/benchmark.py`
  scores WER/CER (harness only; no model or corpus ships), `SpeechCard` uses browser/OS TTS, and
  `deploy/media` + `/api/gateway/sfu/token` are the TURN/LiveKit start. `engine/sfu.ts` joins LiveKit and
  falls back to the mesh; coturn now relays on loopback with short-lived credentials, but no browser LiveKit
  join or 100-student load test exists, so do not claim 100+.
- **Teacher commands** (`engine/commands.ts`, `command-store.ts`, `components/CommandsPanel.tsx`,
  ADR-021): aliases in bn/en/mixed bound to one allow-listed action, validated before storage, matched
  before the built-in phrases, ambiguous ties ask, destructive commands confirm, packs import/export with
  version rules. The book lives in this browser for now.
- **Offline Bengali speech ships as a 357 MB int8 ONNX graph** (ADR-070 amendment). `scripts/build-asr-onnx.py`
  exports `arijitx/wav2vec2-xls-r-300m-bengali` (1.26 GB fp32) and quantizes the MatMul weights;
  `vclass_ai/asr.py` `transcribe_onnx` needs only `onnxruntime` + numpy, never torch. Measured on the 4.4 s
  test sentence: int8 gives `এইক্সজোভ ৫সমান ৭` → repaired `এক্স যোগ ৫ সমান ৭` in 0.47 s, fp32 torch gave
  `দিকস জোভ ৫াসমান ৭` in 2.3 s. `engine_for` prefers `model_int8.onnx`; the file is a build artefact and is
  never committed. Bengali WER on real audio is still unmeasured.
- **Password shares use Argon2id** (`crates/vclass-server/src/share.rs`, ADR-078): a new password share
  stores a `$argon2id$…` PHC string; a saved 64-hex scrypt hash still verifies, so old links keep working.
  The salt stays a separate 16-byte field and the persisted share JSON shape is unchanged.
- **TURN uses short-lived credentials** (`services/gateway/turn.go`, `GET /api/gateway/turn`,
  `deploy/media/turn.md`): coturn runs `--use-auth-secret`, the gateway mints `<expiry>:<name>` + HMAC-SHA1
  and the browser (`loadTurnCredentials` in `rtc.ts`) asks for it after the share check. A static
  `VITE_TURN_CREDENTIAL` is only a fallback — it is visible to every student and never expires.
- **A late snapshot must lose.** `POST /api/classroom/{room}/state` accepts `x-vclass-revision`; the Rust relay
  keeps a per-publisher high-water mark and answers 409 `stale snapshot` for an older number. The browser
  numbers every POST and treats that 409 as "already old", not as another teacher (ADR-079). This is a
  stale-write guard, not a CRDT: two windows still share one publisher and the last accepted snapshot wins.
- **The gateway can show a dead shard.** `GET /api/gateway/shards` probes every shard's `/api/health` in
  parallel with a 900 ms timeout and returns `{id, ok, status}`; `/api/gateway/health` stays cheap.
- **Language ownership and security scans are gates.** `scripts/check-languages.mjs` fails CI for a `.cpp`
  outside `crates/vclass-server/cpp`, a `.rs` outside `crates`, a `.go` outside `services/gateway`, a `.py`
  outside `services/ai`/`scripts`, or a `.java` outside `apps/android`. `security.yml` runs CodeQL (TS+Go),
  gitleaks, `scripts/check-npm-audit.mjs`, `pip-audit`, `govulncheck` and publishes a CycloneDX npm SBOM;
  Dependabot watches npm/Cargo/Go/pip/Actions (ADR-080). RustSec advisories run through
  `rustsec/audit-check`; container image scanning (Trivy) is not wired. The npm gate allows an advisory
  only with a reason, a mitigation in the source and an expiry (`pdfjs-dist` 2.16 for the Android WebView,
  mitigated by `isEvalSupported: false`, ADR-093); a stale exception fails the build too.
- **Free-only gate** (`scripts/check-free.mjs`, CI job `free`): runtime/dev/Python/Rust dependencies must be on
  a reviewed free list, and shipped code must not mention a paid service host or provider credential. Adding a
  dependency without updating the list fails the build.
- **Language boundaries** (`docs/03-architecture/language-boundaries.md`, ADR-049/050/051): TypeScript owns the
  browser UI, Rust owns the local server/store/security boundary, **Go owns the online gateway, shard routing
  and quiz API** (`services/gateway`, stdlib only), and Python owns the optional SymPy sidecar. C++ is the
  browser's native WebRTC/Opus engine; a custom WASM audio kernel was benchmarked and was slower than
  TypeScript. The relay's PCM16→ADPCM sample loop is now custom C++ (`crates/vclass-server/cpp/audio_codec.cpp`,
  ADR-054); it is the only C++ hot path and stays behind Rust validation. The Node/Electron code was deleted
  in ADR-048. Do not "swap" a working layer just to match a language label. The 100+/100,000/1,000,000 target needs an SFU/TURN tier,
  persistent stores and more gateway/Rust shards, not a rewrite; see
  `docs/03-architecture/language-and-stack-matrix.md` §3–§4.
- **Two-way media** (`engine/rtc.ts`, `TeacherCamera.tsx`, `StudentVideo.tsx`, relay `rtc` endpoint): the
  teacher's camera goes out, each student's camera and microphone come back, and the teacher can mute either
  student track (`control` messages). The teacher's voice still uses PCM; the student's voice uses WebRTC.
  LAN peers use host candidates; a non-private gateway adds a free STUN server. TURN now has a loopback relay
  test (`deploy/media/coturn-smoke.sh`: HMAC credential accepted, 20/20 packets, 0 lost) and CI job `turn`;
  a public coturn, a browser LiveKit join and a 100-student load are still unmeasured, so a strict NAT can fail.
- **The whole lesson book has a backup** (ADR-089): `persist.ts` exports `{app:'v-class', version:1,
  exportedAt, sessions[]}` and the Session panel offers **ব্যাকআপ · Backup all** / **পুনরুদ্ধার · Restore**.
  `parseBackup` accepts only that shape, skips `__resume` and any record without an id, title or snapshot,
  and caps the file at 25 MB; a restore overwrites by id (it is not a merge), and the file is never uploaded.
- **Homework** (ADR-065, `services/gateway/assignments.go` + `apps/web/src/homework.ts`): a per-room book of
  assignments (title, instructions, optional deadline) and typed student answers, snapshotted to
  `assignments.json` with `--data`. `GET .../open` is the only student read (no names, no texts); a closed or
  past-due assignment is not offered and a submit answers 409; a second answer from one name replaces the first.
  There is no score anywhere — `check` is "the teacher read this paper", and the CSV is the record. Do not add
  marks without an identity and a rubric.
- **A phone joins by scanning, and a photo leaves its metadata at home** (ADR-094): `?view=join` is a
  student's entry page (`views/JoinView.tsx`) — it scans the teacher's QR with the browser's own barcode
  API where one exists and pastes the link everywhere else, so it needs no internet. `engine/scan.ts`
  treats the code as untrusted input: it validates the room and share id and **rebuilds** the student URL
  with `serverShareLink`, refusing `javascript:`/`data:`/`file:` and any non-http(s) `relay`, so a code
  chooses which classroom is joined, never what code runs. `engine/photo.ts` decodes every image about to
  be uploaded, redraws it at 1600 px and re-encodes it (JPEG, or WebP for WebP), so a student's photo
  arrives without GPS, device model or timestamp and a 7 MB phone photo fits the 5 MB feed cap. A file the
  browser cannot decode is sent untouched rather than lost. The server does not re-encode: the guarantee is
  "the app does not upload metadata", not "the server strips it".
- **The online gateway derives the same mark sheet** (ADR-098): `services/gateway/marks.go` answers
  `/api/gateway/marks/{room}` (`GET`, `POST` the rubric) and `/csv` with the **same JSON shape** as the Rust
  LAN server, so one browser panel serves both. It stores only the rubric (`<data>/marks.json`) and reads
  the register, the homework book and the live quiz through `Register.rollCopy`, `Homework.assignments` and
  `Assessment.tally` — each copies its book under its own lock, so the derivation never holds two books at
  once. `buildSheet` is the only place the rule lives; do not re-implement the weighting in a handler.
- **A mark sheet is derived, never typed** (ADR-097): `crates/vclass-server/src/local_marks.rs` answers
  `/api/gateway/marks/{room}` (`GET` the sheet, `POST` the rubric) and `/csv`. It adds no new record — it
  joins the register, the homework book and the live quiz into one row per name, weighed by a rubric the
  teacher sets (default quiz 50 / homework 50, pass 40). A category the room set carries its weight even
  when a student did nothing (skipping homework must cost marks); a category the room never set carries
  none; a name with no work of either kind has **no mark** rather than a zero. `AttendancePanel`,
  `MarkSheetPanel`, `HomeworkPanel`, `AssessmentPanel` and `ClassFeed` gate on
  `attendanceAvailable()`/`marksAvailable()`/… (`featureAvailable` in `assessment.ts`), not on
  `gatewayAvailable()` — the LAN server advertises its features in `/api/gateway/health`, so a panel shows
  exactly what the server in front can answer. `HandsPanel`/`StudentHand` still use `gatewayAvailable()`
  on purpose: there `false` means "use the relay endpoint", not "hide".
- **The roll call works offline too** (ADR-096): `crates/vclass-server/src/local_register.rs` answers
  `/api/gateway/attendance/{room}` (teacher `GET`, `POST` opens, `DELETE` closes), `/present` (student, share
  ticket), `/mark` (teacher), `/status` (student, counts only) and `/csv` (teacher). It is the same contract
  the gateway answers, so `attendance.ts` and `AttendancePanel` needed no change to work on the LAN server.
  A name the teacher types that never checked in is written with `firstAt = 0`, a check-in into a closed
  roll is a 409, and with `--data` the sheet snapshots to `<data>.register.json` and survives a restart.
- **Raise-hand queue** (`services/gateway/hands.go`, `crates/vclass-server/src/relay.rs` + `apps/web/src/hands.ts`): a student taps once, the
  teacher sees the self-declared name and lowers one or all; the waiting list needs the teacher token, the
  student write needs only the room link, and `hands.json` survives a gateway restart with `--data`. The
  Rust LAN relay has the same `/api/classroom/{room}/hand` endpoint with the share ticket, so a LAN-only
  class has the card too; the LAN list is in memory. It is a classroom cue, not identity.
- **Homework and the class feed work offline too** (ADR-092): `crates/vclass-server/src/local_homework.rs`
  and `local_feed.rs` answer the gateway's `/api/gateway/assignments/{room}` and
  `/api/gateway/room/{room}/{feed,inbox,upload,file}` contract on the LAN server. Teacher calls use
  `may_write` (token, or loopback + same origin), a student read/answer/upload needs the room's share
  ticket, uploads are decided by magic bytes and capped at 5 MB per file, and `--data` snapshots the book
  to `<data>.homework.json` and the feed to `<data>.feed/`. `/api/gateway/health` advertises
  `assessment`, `assignments` and `feed`; `homeworkAvailable()`/`feedAvailable()` in `assessment.ts` keep
  each panel closed when the server cannot answer it. The local quiz teacher check now accepts the same
  loopback rule, so the app window the server opens needs no pasted token.
- **Online gateway** (`services/gateway`, Go): public TLS listener in front of one or more loopback Rust
  shards, gateway teacher tokens mapped to a shard, HTTP+SSE proxy, `/api/gateway/health`, a quiz/exam
  API (`/api/gateway/assessment/*`) and a class feed that are in memory by default and snapshot to
  `assessment.json`, `feed.json` and `feed-files/` when `--data` is set. A route file maps teacher tokens to shards; student requests
  route by the `s_<shard>_` room prefix, so no global share-id registry exists. Multiple teacher tokens share
  one publisher id, so the last board snapshot wins; only one teacher should start the student-media link at
  a time. Assessment is link-scoped, not an identity/proctoring system; with `--data` the paper, answers,
  feed and private uploads survive a restart, otherwise they are cleared.
- **Relay lease** (`crates/vclass-server/src/relay.rs`, `relay.ts`): one publisher per room via `x-vclass-publisher` + a 10-second
  TTL; a second window gets 409, stops publishing, and the teacher sees why in the activity list.
- **Real-teacher voice only** (ADR-041, amended by ADR-082): with the mic on and a relay configured, the teacher's
  voice is downsampled to 16 kHz PCM16 and fanned out as `event: audio` on the board's SSE stream (PCM by
  default, C++-encoded ADPCM for `?codec=adpcm`); the
  student view has a one-tap "hear the teacher" control. Automatic browser TTS was removed, so the only
  voice is the real teacher's. The mouth/energy envelope (ADR-042) still exists in the unused avatar code,
  but no figure is painted.
- **The teacher's microphone keeps its own rate and C++ decimates it** (ADR-136): `vclass_decimate()` in
  `crates/vclass-server/cpp/audio_codec.cpp` box-averages an integer factor 2–8 to the relay's 16 kHz; the relay accepts
  `x-vclass-rate: 32000|48000|64000` on `/audio`, `/api/health` advertises `audioRates`, and the page sends its native
  samples **only when the server advertises the rate** (`supportedAudioRates()` in `relay.ts`, 1.2 s timeout, cached).
  `engine/audio.ts` `nativeRate()` refuses 44.1 kHz, which keeps the JavaScript resample. A server that does not answer
  gets 16 kHz, so an old server never reads 48 kHz as 16 kHz. The frame cap is unchanged: a 4096-sample block at 48 kHz
  is ~10.9 KB of base64, under the 24 000-char cap.
- **The SymPy sidecar reads the page's series sentence** (ADR-137): `math_engine.series` takes `"e^x; x=0; 5"`,
  `"e^x to 5 terms"` and `"sin x about x=1, 4"`, counts **written** terms (SymPy's order would stop `sin x to 4 terms` at
  `x³`) and prints ascending with `+ …`, so both engines write the same line. Keep the two term-count rules in step.
- **Bounded audio fan-out** (ADR-042): `/audio` refuses a frame over 24 000 base64 chars with 413 and a
  publisher over 40 frames/second with 429, before parsing — one POST fans out to every student, so an
  unbounded sender would be an amplifier.
- **Smart board** (ADR-060): four themes (white / black / green / navy) that the ink follows, a duster and
  free-hand chalk, "clear the board" (asks first by voice), and measured figures from spoken sizes
  (`engine/geometry.ts`, `FigureBody.tsx`): triangle (3 sides / SAS / ASA / right legs), rectangle, circle,
  with vertices, side labels, unit and a right-angle mark. `FigureBody` never guesses a missing side.
  The PNG export rebuilds KaTeX equations as SVG text+rules (`engine/latex-svg.ts`) because a
  `foreignObject` taints the canvas, and embeds the Bengali woff2 when the board holds Bengali — without
  it the exported lesson was a page of tofu.
- **Drawn teacher removed** (ADR-082): `Stage` paints only the board and an optional real `TeacherLive`
  camera; `AvatarLayer`/`Avatar3D`, the look/photo/3D controls and the avatar move panel are no longer
  rendered anywhere. `Classroom.look`, `Classroom.photo` and the avatar state still ride in old snapshots
  so an old class loads, but nothing draws them. Do not reintroduce a drawn figure as a default; the owner
  asked for its removal, not a toggle.
- **PDF/DOCX/PPTX book** (`BoardObject.type = 'book'`, `BookSpec`, ADR-082): one block holds page images,
  current page, dock and auto. `pdf-import.ts` renders PDF pages; `pptx-import.ts` opens the PPTX ZIP with
  the browser's own `DecompressionStream`, follows `presentation.xml`, reads slide text and PNG/JPEG/WebP
  media, and paints each slide to a canvas. `docx-import.ts` reuses that ZIP reader, reads
  `word/document.xml` paragraph order and image relationships, and lays text and pictures onto up to 12
  A4-shaped pages. DOCX is a reading view: styles, headers, footnotes, equations and tracked changes are
  not reproduced. The original document is never stored. The toolbar (**বই · PDF/DOCX/PPTX**) imports,
  turns pages, auto-advances every 5 s, parks the book left/right/top/bottom/**center** or `free`, and
  removes it. A new import opens in the middle (`center`: 760×640) and every other dock keeps the writing
  side free; `Board.writingSpot(w)` returns the opposite side (left book → right writing, right → left,
  top → below, bottom → above, center → below; below the book when the side is too narrow), and every
  dictated line, figure, table, plot and glossary card uses it. Dragging a docked book makes it `free`.
  Page turns are presentation state, not undo steps; limits are 24 pages, 3.5 MB/page and 14 MB total
  (DOCX caps at 12 rendered pages).
- **A PDF page's words are selectable, not only searchable** (ADR-100 amendment): `groupTextLines` turns
  PDF.js text runs into line boxes in page units, the local index keeps `{v:2, pages, boxes}` (700 KB for
  boxes, 900 KB total; past that the words stay searchable and the boxes are dropped), and `BookBody` paints
  them as transparent `<text>` over the picture with the same `xMidYMid meet` fit. Only PDF; the words never
  ride the snapshot. A press on a line selects text instead of starting a stroke — the book body is not
  draggable, so nothing else regresses.
- **A recorded class is kept beside the classroom** (ADR-101): `crates/vclass-server/src/local_recordings.rs`
  streams a WebM/MP4 upload to `<data>.recordings/<room>/<id>.webm` (teacher token; 512 MB per file, 40 per
  room, 4 GB per room, oldest dropped), lists it for the room's share ticket, and streams it back with
  `content-disposition`. The name travels percent-encoded in `x-vclass-name` because a header is visible
  ASCII only. The index is `recordings.json`; a row whose blob is gone is dropped on load. `src/recordings.ts`
  is the client, `RecordingPanel` has **ক্লাসে রাখুন**, and `StudentRecordings` is the student's "past
  classes" list. The gateway's `needsTeacher` covers POST/DELETE only — a student reads with the ticket.
  Link-scoped like the board: not a private archive, and not a fleet store.
- **A book is searchable, and the index stays on the device** (ADR-100): each importer takes an optional
  `sink?: string[]` and pushes the text of every page it renders (`pdfPageImages` reads `getTextContent()`
  in the same loop, `docxPageImages` appends each drawn line, `pptxPageImages` pushes the slide outline).
  `engine/book-text.ts` stores it in `localStorage` under `vclass.booktext.<bookId>` (512 KB cap) and
  `searchBookText` is pure; `BookSearch` in the Book menu jumps to a hit with `setBookPage`. The index is
  **not** in `BookSpec` — it must never ride the snapshot to students. A scan has no text layer, so the box
  says so. `Classroom.removeBook` drops the index; `Classroom.bookId` is the key.
- **Teacher board shell** (ADR-083): the teacher page is one full-width board with a classified menu
  above it (history/duster/chalk quick keys, **Tools**, **Geometry**, **Writing**, **Write here**,
  **Board**, **Book** when a book is open) and a dock below it (page range, scroll thumb, full screen,
  minimize, and selection tools only while a block is selected). The header carries only class name/subject, state, offline lock, language,
  the **Lesson** menu (file/open/export/print/image) and the student/panels links; the sidebar is a
  panel grid below the board, not a second column beside it. `BoardNavigator` is a minimap rail with a
  visible-window thumb and one mark per object; it appears only when the written page is taller than the
  window. Full screen is the real Fullscreen API where present and a viewport-filling CSS mode where it
  is not; minimize folds the stage away and leaves the menu/dock. On tablets and short Windows windows the
  header wraps, the brand steps aside, the board reserves room for the dock, and the object tools row
  appears only after a selection, so the board and the dock stay in one viewport. Geometry text gets 64 units of padding
  and `drawFigure`/`drawShape`/`addTable` clamp their x, so a shape tapped at the edge is never cut off.
- **Student presentation** (ADR-063): the student view is a room — top bar with the class name, subject
  chip, live pill and clock; the board keeps 16:9 inside the window (a wide screen letterboxes into a dark
  room); the "waiting for the teacher" curtain
  appears only while the board is empty. A ⛶ button switches to a **full-board** view that hides the
  room chrome and gives the board the whole viewport (a CSS mode; the Fullscreen API is best-effort
  because the Android WebView may refuse it). `Classroom.title` / `Classroom.subject` (60/40 chars) travel in
  the snapshot and are restored with a saved class.
- **Windows build**: the portable zip and NSIS installer carry an embeddable Python 3.12.10 + SymPy and
  `services/ai`; `AiService` prefers `python/python.exe` beside the server. CI artifact run
  `52233584861` contains `python/python.exe`, SymPy and `services/ai/vclass_ai/server.py`. CI run
  `52832052420` silently installed the NSIS setup on a `windows-latest` runner, found the bundled files,
  started the installed server and read `{"ok":true,"ai":"offline engine","share":"ticket"}` from
  `/api/health`. A later run (`52877380568`) also rendered the installed page with headless Edge at
  1280×800 (269 846-byte PNG). The installer is still unsigned and no interactive GUI window was opened.
- **Class 9 science pack** (`apps/web/src/engine/science.ts`, ADR-058/059): 28 formula entries (17 physics
  incl. momentum, heat and lens, 9 general/higher maths, and chemistry numerics for moles and molarity) each solved for
  every symbol with SI units; the separate `chem` op owns the gas law (PV = nRT, with atm/L/°C converted
  to SI) and percentage composition; a single-balance integer
  chemical-equation balancer, a molar-mass calculator, and a ~130-entry bilingual glossary. It is wired
  into `intent.ts` (bn/en/mixed, before the generic maths verbs) and `classroom.ts` (`SCIENCE` action →
  `writeOutcome`/text object). The optional Python sidecar mirrors balance/molar mass at `/science`;
  the Rust proxy allows that route explicitly. English/Bangla grammar tasks (synonym, antonym, degree,
  সন্ধি, সমাস) live in `engine/grammar.ts` and reuse the `define` op in bn/en/mixed; an unknown word is
  refused. Higher/General Maths calculators (standard-angle trig, exact integer logs, AP/GP term and
  sum, nPr/nCr, probability) live in `engine/higher.ts`. Deterministic and offline; it refuses anything
  outside its table. Voice/narration/বাচ্য/উক্তি come from the curated `engine/transform.ts` table;
  literature essays are not attempted.
- **Every solution is written as an answer script** (`writeOutcome`): a প্রশ্ন/Question header, then
  "আমরা জানি,"/"We know," followed by the formula, its rearranged form, and `=` substitution lines down
  to the answer. Formula outcomes (physics, higher maths, gas law, molar mass, percentage) take that
  chain; equation solving keeps its full lines with a উত্তর/Answer label. Physics rearrangements live in
  the `SOLVED` map in `science.ts`; `SOLVED_PLAIN` plus a small arithmetic reducer print each operation
  (`= 6/5` → `= 1.2`), and the last line is the sentence `f-এর মান 1.2 cm` / `the value of f is 1.2 cm`.
  Re-saying a solved question writes nothing new. Factorisation has its own script: দেওয়া আছে/Given,
  the expression, the middle-term split, the grouping, the factors, the roots, then
  উত্তর a এর নির্ণেয় মান 2, 3 / Answer: a = 2, 3 (`factorPolynomial` + `writeOutcome`).
- **A solution can be written one line at a time.** `ধাপে ধাপে লিখো` / `step by step` sets `stepwise`;
  the solution is built as a queue and only the first line is written. `পরের লাইন` / `next line` writes
  the next, `সব লিখো` / `write it all` flushes the rest. Stepwise off (the default) writes the whole
  chain. Do not reuse `পরের ধাপ` for this: `এবার পরের ধাপে যাই` means continue/resume (intent tests pin it).
- **A dictated maths line is written as mathematics.** `math/dictate.ts` renders fractions, products and
  leading `=` lines (`1/f = 1/v + 1/c`, `f = v*c/(v+c)`, `= 2*3/(2+3)`) as LaTeX; prose stays text and
  prose lines still merge into one text block (acceptance tests pin both).
- **A spoken system keeps all three equations** (ADR-155). `extractSystem` returns up to three parts; it used to
  return only the first two, so `solve x+y+z=6, x-y+z=2, 2x+y-z=1` lost `z` and **threw out of `say()`**. `runMathAction`
  now catches every engine throw and answers `maths engine: …` — a new engine that throws must ask, never break the
  window. `plotFunction` reads the `y = …`/`f(x) = …` form of a function and still refuses any other equation.
- **An integral is checked by differentiating it back** (ADR-156). `∫√(x²−1) dx` printed `arcsin(x)/2` because the
  `√(a²−u²)` branch of `integrateTable` never read `split.a2First` — only the `1/(a²−u²)` branch did. The arcsin form is
  now gated on the constant being first, and `√(u²+a²)`/`√(u²−a²)` answer with the archyperbolic log pair. The table also
  owns the **logarithmic derivative** (`1/(x ln x)`, `1/(x ln²x)`, `ln x / x`, `1/(3x·ln 3x)`, via `factorPowers` +
  `logDerivative`) and `∫ln((ax+b)^k) = k[(ax+b)ln(ax+b) − (ax+b)]/a`. `apps/web/tests/integral-correctness.test.ts`
  differentiates every printed answer back at sample points, and `services/ai/tests/test_integral_parity.py` carries the
  same rows for SymPy (the `ln(x²)` row compares under `logcombine(force=True)`: the answer holds for `x > 0`).
- **The room trail covers the roll, not only the quiz** (ADR-156). `Roster` and `Register` hold the same `*auditLog` as
  `Assessment`; `roster.publish`, `roster.rotate` (name + reason), `roll.open` and `roll.close` (count present) are
  appended after the book is saved, and a failed append is a 500. A student check-in is deliberately not written. Read
  with `/api/gateway/assessment/{room}/audit` (teacher token only) — one chain per room, no fleet read. The LAN server
  keeps no audit at all.
- **The C++ kernel resamples 44.1 kHz** (ADR-156). `vclass_resample_to_16k` is a 64-tap Blackman-windowed sinc at the
  16 kHz Nyquist, positioned at the exact rational `k·rate/16000`; the passband is flat to 5 kHz, 9 kHz is −26 dB and
  8/10/12/16 kHz are −76 dB or better on generated tones. Each frame's first and last ~12 output samples are cosine-tapered
  (a block cannot see its neighbours; without the taper a 12 kHz input spiked 20 % at every 20 ms edge). `audioRates` is
  now `audio_codec::supported_rates()` and `nativeRate(44100)` returns 44100, so a laptop microphone sends native samples.
  Not claimed: real-microphone or listening tests, and the resampler is stateless per frame (no history).
- **Physics refuses a value it cannot use** (ADR-154). `solvePhysics` answers nothing when an `x=value` in the
  sentence is not a variable of the matched formula, or when the word after "find/calculate" is not one of them:
  `find v u=30 f=10` used to answer `T = 0.1 s` while ignoring `u`. `d` is transferred to the work formula's `s`.
  The standard-angle table carries 0/30/45/60/90/120/135/150/180/270/360 with the sign **written down** (never derived
  at run time), and `tan 90`/`tan 270` print `undefined`. A percentage is read from the raw sentence (a normalised one
  loses the decimal point) and accepts `of`/`এর`/`er`.
- **A chemistry value needs its unit** (ADR-153). `P`, `V` and `T` are never guessed: `P=1 V=2 T=27` refuses and
  names the fields, because reading them as SI answered `0.0089 mol` for `0.0812 mol`. `n` keeps `mol`. The volume unit
  class accepts `m3`/`m^3`/`m³`. A percentage composition with no element named reports every element, and
  `chemFormula` maps ten chemical names (bn + en) to their formulas — never add a silent default for a unit.
- **`x·ln(ax+b)` answers; `√x·eˣ` refuses on purpose** (ADR-152). The by-parts ln entry takes a shifted argument by
  substituting `u = ax + b`, but only for the **first power** of `x`; `x²·ln(ax+b)` still refuses because the honest
  answer is a long sum. `∫√x·eˣ` is not elementary (SymPy: `√x·eˣ + i√π·erf(i√x)/2`) — never "fix" that refusal.
- **Three equations ride in front of the polynomial path** (ADR-158): `engine/math/algebra.ts` answers a **rational**
  equation (cross-multiply, then reject a root that zeroes a denominator *before* evaluating it), a **radical** equation
  (square the side that *is* the root — `sqrt u` is `u^(1/2)` in the tree — then keep only a root that satisfies the
  original two sides exactly, printing the extraneous one and why) and a **biquadratic** (`u = x²`, `x = ±√u` only for an
  exact square). `solveEquation` tries radix → rational → radical → biquadratic → polynomial. A root that is not rational
  or a printed surd throws so SymPy answers. The reader refuses a function name in an equation with "this equation needs
  the maths service" and `lettersOf` does not count the letters of `sqrt`/`sin`/`ln` as unknowns.
- **A solve sentence is read from the raw text** (ADR-158). `extractExpression` runs on the normalised sentence, which has
  no brackets left: `1/(x-2) = 3` became `1/ x-2 = 3` and the engine answered `x = 1/5` — a wrong green number. The solve
  op now tries `extractSystem(raw) ?? extractCalculusExpression(raw) ?? …`. `rationalRoots` lives in `poly.ts`, not
  `solver.ts`, so `algebra.ts` does not import in a circle.
- **A sum of logarithms is one logarithm** (ADR-159). `solveLogEquation` in `engine/math/algebra.ts` combines
  `c·log(arg)` terms (a coefficient becomes a power, a sum a product, a difference a quotient) and answers
  `log x + log(x−3) = 1` as `x = 5`; a root is kept only when every log argument is **positive** at it and the combined
  argument is exactly `10^k`, and both rejections are printed. The offline `log` is base 10 — sympify in the Python parity
  test maps it explicitly, because SymPy's bare `log` is natural. Only an integer right-hand side is answered
  (`log(x+1) = 1/2` escalates) and `ln` beyond `ln x = 0` is refused. The single-log form is still the radix reader's job.
- **Every offline equation answer is checked by SymPy** (ADR-158/159). `services/ai/tests/test_equation_parity.py` asks
  SymPy to confirm each printed root really solves the line *and* each rejected root really does not; add a row there
  when a new equation shape is answered offline.
- **A triangle's area is Heron or ½ab sin C** (ADR-161). `higher.ts` owns `tri3:a:b:c` (Heron) and `tri2:a:angle:b`
  (`½ab sin C`, standard angles kept exact through a `[coefficient, radicand]` table, so `5, 60°, 4` is `5√3`); a value
  that is not exact is written `\approx` to four decimals. `detectTriangleArea` runs **first** in `detectHigher`, because
  the physics pack used to read "sides 6, 8, 10 … area" as Pythagoras and answer `c = 8.4853` while ignoring the `10`.
- **An AP/GP is read from the sequence it lists** (ADR-161): `2, 5, 8, … এর 10তম পদ` gives `a` and `d` from the list
  (`apFromList` refuses an uneven gap), `সাধারণ পদ`/`general term` answers `t_n = 3n − 1` through `ap-general`, and `5C2`
  is a combination while `6 cm` is a length (the rule needs a digit after the letter). `extractSystem` requires the parts
  to **share an unknown**, so `a=2, d=3` is not a simultaneous pair.
- **A function written without a bracket is a function** (ADR-157). `symbolic.ts` `tokenize` splits a run of letters only
  when it *contains* a function name, so `xlnx` is `x·ln x` and `sinx` is `sin x`, while `foo` and `xy` still refuse as
  `unknown name`; `Reader.parseLooseArgument` reads the argument as the product of atoms after the name, stops at the next
  function (`sin x cos x`) and at `/`, and a power after the name binds to the call (`sin²x` is `sin(x)²`, `sin x^2` is
  `sin(x²)`). With that, `∫x ln x dx`, `∫x² ln x dx`, `∫ln x/x dx`, `∫1/(x ln x) dx`, `simplify sin²x + cos²x`,
  `1 − cos²x` and `lim (sin x − x)/x³ = −1/6` all answer offline. A calculus sentence also drops its prose: "with respect
  to x"/"এর সাপেক্ষে" is stripped and any word of 3+ letters that is not a function name is removed, because those letters
  used to be multiplied into the board. `tests/loose-functions.test.ts` pins it.
- **A square asked for by name answers, and a spoken name+number is a value** (ADR-157). The science pack has
  `square-area` (A = a², `বাহু`/`side`, m², both directions); `namedValues` reads "বাহু ৫", "side 5", "radius 3" for the
  **matched formula's own variables only** (`key=value` wins), and `detectPhysics` accepts keyword + a spoken value with no
  find verb. `area of a square with side 5` used to be dictated as `areaofa²withside5` because the word "square" was
  rewritten to `^2`; that rewrite is now skipped before a preposition or `root`.
- **A spoken power is a power** (ADR-151). `spokenPower` in `spoken.ts` rewrites `x এর ২/৩ ঘাত`, `x এর পাওয়ার ২`,
  `x এর বর্গ`, `x এর ঘন`, `x এর বর্গমূল`, `x squared`, `x cubed`, `x to the power 2` and `x power 3` before the maths
  extractor runs, and only behind a maths token so `বর্গক্ষেত্রের ক্ষেত্রফল` is untouched. Keep it out of
  `spokenMath`: that function also serves sizes, plot expressions and dictation, where a power rewrite is wrong.
- **A negated sum keeps its brackets** (ADR-150). `latex`'s `add` case and `latexProduct` wrap a lone negated sum, so
  `−(2x+1)` never prints as `−2x+1`. That defect made `∫ln(2x+1)` show a wrong sign — the rule was right, the printer
  was not. Any new rule that subtracts a sum inherits this; the test is `tests/negated-sum.test.ts`.
- **A fractional power is exact, reduced and integrable** (ADR-149). `1/2` parses as `1 · 2^-1` and `constantValue`
  refuses a negative power on purpose, so `exactNumber` is the reader that **does** fold one; `shiftExponent` uses it in
  the power rule (no `x^{1/2 − 1}`), `mul` uses it for the coefficient (no `6/3`), and `integrate` has
  `∫(ax+b)^n = (ax+b)^{n+1}/(a(n+1))` for an exact `n ≠ −1`. `n = −1` still goes to the log. Do not make
  `constantValue` accept a reciprocal power: `1/x` and the printer depend on it refusing.
- **A connector has three routes: straight, elbow and curve** (ADR-148). A curve reuses the elbow's three stored
  points — the corner becomes the control point of one quadratic `Q` — so `connectorPlan`, `refreshConnectors` and the
  route switch need no new geometry, and a move refreshes all three routes. `curveMidpoint`/`curveEndAngle` are the
  caption's place and the head's tangent; the painter uses the same formulas, so a label cannot drift. The object
  tools' button cycles straight → elbow → curve. `tests/connector-curve.test.ts` pins the plan, the bow, the tangent
  and the `Q` path; `spoken-calculus.test.ts` renders the student board to prove a limit answer is painted.
- **A rational integrand is split into partial fractions** (ADR-147, `engine/math/partial.ts`): the denominator is
  factored by the rational root theorem (repeated on what is left, because a zero root hides the rest), the tail must
  be a constant or an **irreducible** quadratic, and the coefficients come from one exact Gaussian elimination over
  `Frac`. `integrate` keeps the table first and only decomposes a refusal, so `1/(x²−a²)` keeps its textbook log
  form. A discriminant is split into `k√b`, and a `½` power now prints as `\sqrt{…}`, so the board shows
  `√3·arctan((2x−1)√3/3)/3` rather than `8^{1/2}`. Refused, deliberately: a repeated irreducible quadratic, an
  irrational root, a cubic with no rational root, a non-rational integrand.
- **The accessibility audit is a test** (ADR-146): `apps/web/tests/a11y.test.ts` renders 21 panels with a real
  `Classroom` and fails on an unnamed `button`/`a`, an unlabelled `input`/`select`/`textarea`, an `<img>` without
  `alt`, or a positive `tabindex`; it carries a canary so a green run means the checker saw something, and a source
  scan covers the components it cannot render. A new icon-only control needs `title` or `aria-label`. It is not a
  WCAG certificate: contrast, focus order, live regions and a screen-reader walkthrough are still unmeasured.
- **A card link is untrusted, even from `localStorage`** (ADR-146 amendment): `withCode` throws for a non-http(s)
  base, so `rosterCardLink` returns null and the sheet prints the code without a QR. The round trip card →
  `parseShareTarget` → same room/share/code is pinned by `tests/roster-card-qr.test.ts`.
- **The calculus a board writes is read literally** (ADR-145): `x sin x` → `x*sin(x)`, `sin x` → `sin(x)`,
  `cos 2x` → `cos(2x)` (never `sin x^2`), and `lim x→0 f(x)` is read with the arrow first. `symbolic.ts` answers by
  parts for `x^n e^{au}`, `x^n sin/cos au`, `x^n ln(ax)` (a `ln(ax+b)` shift is refused), plus the `e^u sin u`,
  `e^u cos u` and `sin u cos u` products. `differentiate` cancels only a factor with its own reciprocal (`ln x + 1`,
  not `ln x + x/x`). The expression for every maths op is read from the **raw** sentence: normalisation drops
  brackets, and `sin(x)^2 + cos(x)^2` became `sin x ^2`. The Bengali `এর` is stripped inside the calculus extractor
  only — putting it in `MATH_NOISE` broke `৮০ এর ২৫%`. `plainFromLatex` maps `\int`/`\infty`/`\to`/`\lim` and the
  function names, so no activity message shows LaTeX source.
- **An inequality is a plot with one extra field** (ADR-144): `plotFunction('y < x^2 - 1')` keeps the sampled boundary
  curve and stores `inequality`, `PlotBody` fills the half-plane and dashes a strict boundary, and the caption prints
  `≤`/`≥` while the stored op stays ASCII. Do not add a `region` object type and do not evaluate the inequality in the
  renderer: the points ride the snapshot, so a restored lesson draws the same region. `x < 3` (a vertical boundary) is
  refused on purpose.
- **The integral table is checked by differentiating it back** (ADR-143): `∫ sec u`, `∫ csc u`, `∫ √(a²−u²)` and the
  difference-of-squares logarithm live in `integrate` (`symbolic.ts`); `squareWithConstant` now returns `a2First` because
  `a² − u²` and `u² − a²` differ by the sign of the log, and it **absorbs** a coefficient (`9 − 4x²` = `a=3, u=2x`)
  instead of dropping it. Do not "simplify" that branch back to one ratio: it printed the reciprocal for `9 − x²` for two
  ADRs. `services/ai/tests/test_integral_parity.py` differentiates every offline answer with SymPy.
- **Three trigonometric identities are answered offline** (ADR-142): `engine/math/trig.ts` rewrites the exact tree
  (`sin²+cos² → 1` with equal coefficients, `1 − cos² → sin²` only when the constant matches, `sin/cos → tan`,
  `tan·cos → sin`) and `simplifyExpression` calls it **only** after the polynomial parse throws; when it shortens
  nothing, the original polynomial error is rethrown so the line still escalates to SymPy. Keep the pair rule
  (equal, non-zero coefficients) and the same-argument rule, or `sin² − cos²` and `sin²x + cos²y` will be "simplified"
  into nonsense. `services/ai/tests/test_trig_parity.py` confirms every offline answer against SymPy.
- **Mixed spoken maths is normalised before dictation.** `spoken.ts` maps `by`/`বাই` to `/`, `into` to `*`,
  bracket words, square, and English/Bengali letter names (`ef`/`এফ` → f, `vee`/`ভি` → v). A symbolic
  candidate with no digit is accepted when it contains `=`, `/`, `^` or a digit; prose is left untouched.
- **The board palette is engine data and its legibility is measured** (`engine/board-palette.ts`, `engine/contrast.ts`,
  `tests/board-contrast.test.ts`, ADR-133). Every surface/ink pair and every answer green must stay at WCAG AA (4.5:1) —
  the three dark boards reach AAA — so a palette tweak that makes a blackboard unreadable fails the build. An answer is
  written in a **role** (`ANSWER_INK.paper`/`.board`), never a raw hex, because a green that reads on paper does not
  read on the board. `docs/06-delivery/accessibility.md` holds the measured table and the honest list of what has never
  been audited (no screen-reader run, no axe in CI, no VPAT).
- **The board opens as a school blackboard.** `boardTheme` defaults to `black` (deep-green surface,
  chalk-white ink, chalk dust, wooden frame) and a snapshot without a theme restores to black;
  `সাদা বোর্ড`/`whiteboard` switches to white and `কালো বোর্ড`/`blackboard` back. Lines still stack in
  one left column, so it reads like a normal board.
- **Wallpaper is a separate setting from the theme.** `BoardWallpaper` (`grid | ruled | dots | plain`)
  draws the printed pattern; `Classroom.WALLPAPERS` is the cycle order and the value is saved in the
  snapshot. The surface group is keyed by `theme-wallpaper` so a change replays a 460 ms wipe; keep the
  animation off under `prefers-reduced-motion` and the low profile.
- **A side note is a `text` object with `style.note: true`.** `Board.addNote` wraps at word boundaries
  into a 300-unit card and `Classroom.placeNote` slides a second note down instead of stacking it. Do not
  add a `note` object type: move, duster, undo, save, replay and export all work because it is text.
  Ink is forced dark on the card, whatever the board colour is.
- **The board's surface rect must accept the pointer.** A press on empty board targets the surface
  `rect`, not the `svg` that holds `onPointerDown`; the handler therefore also accepts
  `[data-board-surface]`. Removing that check (or dropping the attribute) silently kills the duster,
  chalk, rubber band and the note click — `tests/board-tools.test.ts` pins it.
- **Discussion and Write are one action each.** `DISCUSSION` pauses writing *and* turns dictation off;
  `WRITE_MODE` turns dictation on and starts/resumes. Do not re-implement them as two separate clicks in
  the UI: the toolbar pair and the spoken forms both go through `Classroom.apply`.
- **The student board prints mathematics, not LaTeX.** `BoardLayer` renders `obj.latex` through KaTeX in
  `displayMode`, so `1/f = 1/v + 1/c` reaches a student as stacked fractions like an NCTB page. The activity
  list shows `obj.text` (the line the teacher said); never put LaTeX source in a user-facing message, and keep
  an equation line 96 tall so a display-mode fraction cannot collide with the next line. `writeOutcome` therefore
  writes `plainFromLatex(resultLatex)` into the answer object's `text` **and** `label` (ADR-160) — an answer of
  `x = \frac{7}{3}` used to reach the activity list as source. A test renders `BoardLayer` and asserts no live
  object's `text` holds a backslash.
- **A dictation verb is not board content.** `লিখো`/`লেখো`/`write`/`note down` at the start of a sentence is
  stripped before dictation (`লিখো আমরা জানি` → `আমরা জানি`); without that the verb itself was written.
- **Monthly licence + one VPS** (`services/gateway/licence.go`, `deploy/vps/`, ADR-071/072): a licence is a
  row in `routes.json` under `licences` (`name`, `shard`, `expiresAt`); a live one is a teacher token on that
  shard, an expired one answers **403 `licence_expired`** with the last valid day in bn+en. The gateway re-reads
  the file, so `scripts/issue-license.mjs renew` restores a classroom with **no restart**. `deploy/vps` is
  `docker compose` (Caddy, distroless Go gateway, one classroom image = web bundle + Rust release + `python3-sympy`,
  coturn with `--use-auth-secret`, optional `sfu` profile); `install.sh` writes the secrets, the routes file and
  the data dirs. Verified: 200 → 403 → 200 through the real gateway, both images built, the shard container
  started the SymPy sidecar, and a minted TURN credential matched an independent HMAC. Not verified: real TLS, a
  public coturn relay, a LiveKit run, any load test.
- **Android app** (`apps/android`, ADR-073/087): one APK, two roles. The teacher enters the school address and the
  monthly token once and opens `https://<school>/#token=<token>` (the fragment never reaches a server); the
  student pastes the share link. One Java `Activity` around a `WebView`, **no AndroidX/Compose/Play Services**,
  camera and microphone through Android runtime permissions, a 3.8 MB debug APK (1.8, versionCode 9) built by
  `.github/workflows/android.yml`. The classroom is **sticky immersive and landscape**: the status and
  navigation bars are hidden, the board owns the screen, and the role chooser returns to portrait. A
  `VClassHost` bridge saves board/lesson/CSV/recording blobs to `Downloads/V-Class` (MediaStore on API 29+),
  hands printing to Android `PrintManager`, and opens the document picker for PDF/DOCX/PPTX import; a normal
  browser keeps the blob-anchor path. PDF pages use the platform `PdfRenderer` through `PdfBridge`; PDF.js
  2.16 is the browser fallback because Android 11's WebView decoded ASCII85 pages to an empty operator list.
  The token contract is pinned by
  `apps/web/tests/teacher-token.test.ts`. The 1.9 APK installed on an Android 11 (API 30) x86_64 emulator:
  full-screen landscape board, top tools, bottom taskbar, offline unlock, a bridge-written file in
  `Downloads/V-Class`, and a Bengali DOCX imported through the picker were checked. It is not run on a real phone, and debug-signed,
  so there is no Play listing.
- **A board toolbar, a scrolling page and blocks that move** (ADR-081): `BoardToolbar` draws a line,
  arrow, number line, square, rectangle, circle, triangle, parabola, hyperbola, ellipse or table without
  speech; the wheel and ↑/↓ slide `Board.scroll`, and `Board.moveBy`/`resize` clamp against the written
  page, not one screen. **এখানে লিখব · Write here** sets `Classroom.writeAt`, so the next dictated block
  starts at a tapped point (a caret marks it). New figures, shapes and tables start below `nextBottom()`
  in a left column, clear of the teacher. A table is a normal `BoardObject` (`TableSpec`), so drag,
  rotate, erase, undo, save, replay and export already work. `solveSquare`/`solveParabola`/
  `solveHyperbola`/`solveEllipse` solve or sample in `engine/geometry.ts`; `FigureBody` paints stored
  `curves`/`guides` and never evaluates a function.
- **Fitted page and presented screen** (ADR-074/075): `engine/fit.ts` + `Classroom.fitBoard()` lay the written
  page into up to **four columns** at the largest font ≥ 18 px (50 lines → 35 px, 100 lines → 18 px), one undo
  step, spoken as **সব দেখাও**/**fit the board** (`FIT_BOARD`) or the toolbar's **এক পাতায় · Fit all**;
  `present screen` publishes `getDisplayMedia()` over the camera's peer link and `presenting` rides the
  snapshot, so the student stage shows it full width — even when the silicon teacher is hidden.
- **The board zooms and pans without moving the lesson** (ADR-084): `Board.zoom` (0.5–4), `Board.panX` and
  `Board.scroll` form a `BoardView`; `BoardLayer` uses it as its `viewBox`, and `viewPoint`/`viewDelta`
  convert every pointer and drag with the visible scale. Ctrl/Cmd+wheel zooms at the pointer, Shift+wheel
  pans sideways, the dock has `−`/percentage/`+`, and the **হাত · Pan** tool drags the surface. The view is
  saved in the snapshot. Never rescale text or wrap the stage in `transform: scale()`: the saved board
  coordinates and the pointer maths would disagree. `maxScroll` and `reveal` must use `viewHeight`.
- **A lesson sheet is ordinary objects in one undo step** (`engine/templates.ts`, `Board.addMany`,
  `Classroom.applyTemplate`): the toolbar's **টেমপ্লেট · Templates** writes a lesson/geometry/science sheet
  below the existing writing, and one undo removes it. Do not add a `template` object type; move, erase,
  save, replay and export already work because every part is a normal object.
- **Device probe** (`engine/device.ts`, `views/DeviceView.tsx`, `?view=device`, and the APK chooser's third
  button): every row is a live feature test in the page (WebRTC, mic, screen share, speech API, storage,
  WebGL2, wake lock) with a bilingual "what you lose" line. The honest matrix is
  `docs/06-delivery/device-capabilities.md`: a phone learns and can teach, but cannot present a screen and
  usually has no browser recogniser.
- **The teacher screen is a full-window smart board** (ADR-086): the top strip carries undo, redo,
  duster, pen, highlighter and laser plus the named menus; the middle is the writing surface and the
  PDF/DOCX/PPTX page; the bottom is a Windows 11-style taskbar of compact flyouts (Page, Zoom, View,
  Selection, Menu), never a horizontal scrolling row. `ClassTimer` is a floating 1/3/5/10-minute timer;
  `protractor` and `ruler` are real board shapes with degree/cm marks. Highlighter strokes are ordinary
  `stroke` objects (width 22, translucent yellow), so undo/erase/export work; the laser is a transient
  SVG mark and is never written to the board or the lesson. On a phone the header is one row (class/state
  chips hidden, the offline chip becomes `🔒 অফলাইন`) and the toolbar wraps to two rows; the header must
  stay `overflow: visible`, because `overflow-x: auto` clips the Lesson flyout.
- **A band can add, and a block can turn** (ADR-095): a rubber band replaces the selection, or **adds** to it
  when Shift is held as the band starts (`Classroom.selectInRect(rect, additive)`; `BoardLayer` reads
  `e.shiftKey` at the press, because the release path has no event). The rotate handle now paints for the
  whole selection, draws the bounding box, and turns a block by the **delta** from the grab angle
  (`Classroom.rotateSelectionBy`), so a line already tilted keeps its tilt; one drag is one undo step. A
  single object still turns to the absolute pointer angle (`setRotation`), which is what keeps its top
  under the finger.
- **A block of lines moves as one, and one line comes out of a paragraph** (ADR-076): a rubber band
  selects every object it touches; dragging any member moves the whole selection (bounding box clamped, a
  locked member refuses), the arrow keys or the ObjectTools arrows nudge it, and one drag is one undo
  step. A dictated prose paragraph is still one text object with `\n`; dragging a painted line of an
  **unselected** paragraph detaches that line (`Board.splitLine`, the `lineOffset` rhythm shared with
  `BoardLayer`) and moves it alone, while dragging a **selected** block moves the whole block. **ভাঙো · Split
  lines** turns the paragraph into one object per line so any subset can be rubber-banded. The detach + drag is one history entry, so one undo returns the paragraph. **এখানে সরাও · Move here** puts the selected block's centre at the next board tap (`Classroom.beginMoveSelection`/`placeSelectionAt`), so a phone teacher can move chosen lines without a drag; one undo restores every line.
- **The offline copy opens on a password** (ADR-076, hardened by ADR-088): the packed copy (`vclass.local`), a static build with
  no classroom server, the Vite dev server (it has no classroom API), and `?offline=1` show `OfflineLock`;
  `engine/offline-lock.ts` stores only a **PBKDF2-SHA-256 digest** (16-byte salt, 210,000 rounds); one correct entry writes a **30-day deadline** in
  `localStorage`, a wrong password opens nothing, the Lesson menu can lock immediately, and an uninstall
  clears the deadline so a fresh install asks again. The password is deliberately not in any
  `.md`/`.txt` file or the shipped source; the plaintext fixture was removed, and the tests compare a
  disposable passphrase through `verifyOfflinePasswordAgainst` instead of holding the real one. It is a
  teacher lock, not encryption (the digest ships in the bundle). The UI checks through native
  `crypto.subtle` (`verifyOfflinePasswordSecure`); the pure-JS PBKDF2 fallback is kept for a host without
  WebCrypto, because the Android x86_64 emulator's WebView mis-compiled the JS hash and returned
  `0x7fffffff` words for every input. The fifth wrong entry starts a 30-second pause, doubling to 15 minutes.
- **A hand-written digit can become a digit** (`engine/handwriting.ts`, ADR-119): $P point-cloud matching of 0–9 against
  ten built-in shapes plus `vclass.handwriting.taught.<room>` templates the teacher adds with **✎ শেখাও · Teach…**.
  `Classroom.readHandwriting(id)` swaps the chalk for a Bengali digit in **one** history entry and refuses an ambiguous
  stroke; `teachHandwriting` records the teacher's own hand. Single digits only — this is not handwriting recognition and
  no real-hand accuracy is measured.
- **A hand-written capital can become a capital** (`engine/handwriting.ts`, ADR-122): the matcher is now
  `pickGlyph` with two thin callers — `recogniseDigit` (the ten digits, unchanged thresholds) and `recogniseLetter`
  over `BUILTIN_LETTERS`, 26 plain capitals. The alphabets stay **separate** because one upright stroke is a `1` in one
  list and an `I` in the other. Letters weigh a stroke-count penalty (`0.02`, which is what tells a ring `O` from a `Q`
  with its tail) and a closer ambiguity margin (`0.012`) than the digits use. `Classroom.readLetter(id)` swaps the chalk
  for the capital in one history entry, `learnLetter`/`loadTaughtLetters`/`clearTaughtLetters` keep the teacher's own
  hand in `vclass.handwriting.letters.<room>`, `teachHandwriting(id, symbol)` takes a digit **or** a capital, and
  `ObjectTools` has **🅰 অক্ষর পড়ো · Read letter**. One capital at a time, no lower case, no words, and **no real-hand
  accuracy is measured** — the built-in shapes and the tests were drawn by the same hand.
- **A page can be dragged to another row, and thrown away** (`engine/pages.ts`, `PageSorterPanel`, ADR-121):
  `movePagePlan(breaks, from, to, bottom)` keeps the page heights and only changes the order, `Classroom.movePage`
  applies its `shift(y)` to every object in one `updateMany` (one undo, not one per row), and `Classroom.deletePage`
  erases the page, drops its two seams and pulls the pages below up — also in one step. Deleting the only page is
  refused (that is "clear the board"). Seams are **not** part of the board's history, so `Board.historyDepth` and a
  `{depth, before, after}` journal in `Classroom` keep undo/redo honest: without them an undone page move left a seam
  cutting through a block. The sorter is a drag-and-drop list with `↑`, `↓` and `🗑` for the same moves without a
  pointer.
- **The die tumbles before it answers** (`engine/manipulatives.ts`, `ManipulativesPanel`, ADR-123): `rollFrames` and
  `spinFaces` give the frames the class watches, and `diceRandom`/`spinRandom` hand the builder exactly the randomness
  that writes the **last** frame, so the face on the board is the face the class saw (never a second invisible roll).
  The panel plays ~1 s of frames, disables both buttons while it plays, clears its timers on unmount, and
  `prefers-reduced-motion` keeps the frames but drops the shake. Presentation only: a reloaded class shows the result,
  not the roll.
- **The class book can live on the teacher's own server** (ADR-131). `crates`' store API is the LAN copy; the **gateway**
  answers `PUT`/`GET`/`DELETE /api/gateway/store/{room}` for the teacher token and keeps one JSON class book per room
  (`<data>/store/<room>.json`, 8 MB cap, atomic write), holding exactly the document the Lesson menu writes
  (`{app:'v-class', version:1, exportedAt, sessions[]}`) so `importSessions` stays the only validator. A room without a
  book answers 404 and a server with no store answers 404/405, which `cloud-store.ts` reads as "no server store" rather
  than an error. It is a deliberate save/fetch — **not** a live sync, not a fleet store, last save wins — and the
  student share ticket can never read it.
- **A printed card joins *and* names the child** (ADR-129). `rosterCardLink` puts the six-character code in the
  class link's **query** (`withCode`), and `parseShareTarget` re-applies it after rebuilding the link — validated against
  the roll alphabet with **exactly** six characters, because `normaliseCode` would otherwise accept a seven-character
  prefix and name the wrong child. `StudentView` passes the query's `code` to `JoinCard`, which claims it **once** and
  only while the device has no name for that class. The card sheet's QRs come from the class link `SharePanel` last made
  (`rememberShareLink`/`lastShareLink`, `vclass.sharelink.v1`, a 24-hour window); with no link it prints the codes and
  says why. `rotateEveryRosterCode(names)` reissues a whole class as **one rotate call per student**, stopping at the
  first refusal with `{roster, done, error}` — there is deliberately no bulk endpoint.
- **A reissued code says why it was reissued** (ADR-141): `rotate` takes an optional `reason` in all three homes —
  `cleanRotateReason` in `services/gateway/roster.go` and `src/roster.ts`, `clean_rotate_reason` in
  `crates/vclass-server/src/local_roster.rs` — and stores it as `rotateReason` with `rotatedAt` on the entry
  (`omitempty`/`serde(default)`, so an old roll file still loads). All three collapse whitespace and cap at **80 runes**;
  keep them in step or a card and a CSV will disagree. A plain rotate clears the note; a republish keeps a kept child's
  own history. `rotateEveryRosterCode` writes "every code reissued" once for the class.
- **An offline class has a roll too** (`crates/vclass-server/src/local_roster.rs`, ADR-120): the Rust server answers the
  gateway's `/api/gateway/roster/{room}` contract with six-character codes (`ABCDEFGHJKMNPQRSTUVWXYZ23456789` — no
  `0/O/1/I/L`), local tokens `HMAC-SHA256(secret, room|id|code)` (the code joined the token in ADR-127, so a reissue
  revokes the old one), a secret at `<data>.roster-secret` and a snapshot at
  `<data>.roster`. The LAN check-in, quiz answer and homework paper take their name from `x-vclass-student` and answer
  401 in a room that has a roll without it; a room with no roll keeps the typed-name path, so an old class is not locked
  out. Keep both writers (`Roster.nameFor` in Go, `LocalRoster::name_for` in Rust) on the same rule.
- **Gap closure in every layer** (ADR-085): the C++ ADPCM codec returns the RMS level from the same sample
  loop (no second Rust scan); teacher tokens use constant-time comparison and every response carries
  `no-store`, `nosniff`, `no-referrer`, `DENY` framing, same-origin resources and a camera/mic/display
  permissions policy; the Go gateway writes a hash-chained audit line for publish/answer/close with a
  teacher-only `/audit` read; the Python sidecar owns exact matrix/vector (`det`, `inverse`, `rank`, `dot`,
  `cross`, `magnitude`, `unit`, `angle`) and `limit`, `series`, `trig` operations, wired through bn/en/mixed
  intent; and offline ASR returns a CTC peak `confidence` with a low-confidence marker in the voice panel.
  The confidence is a hesitation cue, not a WER; the audit log is a local file, not a remote sink.
- **Verified**: **1538 web tests in 148 files, none skipped** (`target/debug/vclass-server` is built on this machine, so
  the nine `session-store` cases run against the real server too), **102 Python tests passed, 1 skipped**, **93 Go gateway
  tests** (`go test ./... -count=1` in `services/gateway`, `go vet` clean) and **103 Rust workspace tests**
  (`cargo +stable test --workspace`, core + server) — all green here on 2027-01-02, after ADR-160; teacher→student
  sessions in two live windows over the SSE relay; solve → autosave → full reload → restore with the
  board intact; selective erase by the name the teacher spoke (`ABC মুছে দাও`, `3x + 4y = 12 মুছে দাও`);
  narration writing nothing while dictation writes; Bengali → English switch inside one lesson; the class
  register end to end in two windows through the gateway (open roll → student check-in → teacher marks
  absent → close → the student card goes away, and the sheet survives a gateway restart); the NSIS
  installer silently installed on `windows-latest` and its server answered `/api/health` (run
  `52832052420`); the current 1.9 APK installed on an Android 11 emulator, rendered the full-screen
  landscape board, rejected a wrong offline password, and saved a bridge file into `Downloads/V-Class`. Evidence,
  and the defects each run found: `docs/06-delivery/mvp-verification.md`.
- **Verified (schema)**: `infrastructure/database/schema/0001_init.sql` applies to
  `pgvector/pgvector:pg17`; event idempotency and the single-writer session lease were tested (see
  `docs/03-architecture/database-design.md` §9).
- **Not verified**: all accuracy, latency, capacity, and price numbers. They are targets/assumptions.
- **Honest gaps in `apps/web`**: classes reach a second device through the LAN relay or the Go gateway;
  same-browser windows also share a `BroadcastChannel`. Teacher authority is a token/UI boundary (no accounts),
  the microphone uses the browser Speech API (not self-hosted), the virtual teacher stays silent and lip-syncs
  only by energy envelope, the 3D figure is a low-poly beta, internet media still needs TURN/SFU on strict NATs,
  the gateway shards rooms across Rust processes but its quiz/register/feed snapshot is one directory per
  gateway, not a shared fleet store (a LAN class keeps its own book and feed beside its classroom file); the register and the quiz answers are link-scoped with self-declared
  names, so neither is identity, proctoring or a subject gradebook; the offline maths engine covers polynomials, linear/quadratic equations, pairs of linear equations and
  exact calculus through its own table including by parts (cubics, matrices, vectors, limits, series and general
  trig identities are offline too; `x/(1+x^3)`, `e^{x^2}` and a shifted `ln` still need `services/ai` running), graphs are polynomials only (an inequality shades a half-plane, but a vertical boundary and a two-line region are refused), the offline integral table now covers by parts and partial fractions but still not a repeated irreducible quadratic, an irrational root or a shifted `ln`, and Tauri is not built
  (ADR-019). The exam camera gate and local teacher recording are UI/device features, not proctoring or a
  cloud recording store. Keep this list in `apps/web/README.md` current whenever a gap closes.

## Working in `apps/web`

```bash
cd apps/web
npm install
npm run dev      # vite, host 0.0.0.0, strictPort 12000
npm test         # vitest — 1538 tests: engine, intent, maths (incl. two-unknown pairs and polynomial calculus), science (physics/maths/chemistry/molar/glossary), board, smart-board tools, handwriting (digits and capitals), pages, manipulatives, replay, share, relay, lipsync, visemes, rig3d, rtc, sfu, assessment, room feed, session store
npm run build    # production build + TypeScript service worker (sw/sw.ts → public/sw.js) + manifest
```

- `src/engine/classroom.ts` is the single source of truth; views call methods, never mutate state.
  `useSyncExternalStore` subscribes by a monotonic revision counter (a timestamp identity re-renders
  forever).
- Any new board write goes through `Board.add/update/eraseIds` so undo, labels, and the sliding
  surface keep working. Never compute a `y` by hand.
- A prose paragraph is one `text` object with `\n`. `Board.splitLine`/`Board.splitText` are the only
  supported way to move a line out of it; they keep the painted y and push one history entry. The
  painted line rhythm is `lineStep`/`lineOffset` in `board.ts`; `BoardLayer` calls the same helpers, so
  change it in one place and keep the two in step. A multiline text's `geometry.h` is `textBoxHeight`
  (all lines plus the last descender), recomputed when its text or font size changes and grown on
  `Board.load` for an old one-line box; without that a band, a clamp or the selection box saw only the
  first line.
- A drag that detaches a line is one gesture: `Classroom.selectLine` checkpoints before the split and
  sets `moving`, so the following `moveObject` does not open a second undo step. Undo must return the
  paragraph, and `board-line-drag.test.ts` pins it.
- A drag on a member of a multi-selection must not collapse the selection. `BoardLayer` selects the
  object only when it is not already selected; moving the whole block is pinned by
  `board-selection-move.test.ts`.
- The offline gate asks `/api/health` and requires `{"ok":true}`; a static host (or the APK's
  `/api/*` with no answer) is offline, so a 200 HTML page must not count as a classroom. Never store
  the password, only its digest, and keep it out of `.md`/`.txt` files (`offline-lock.test.ts`).
- The writing/pointing arm is aimed by `gestureArm()` (planar two-bone, near-side arm); a target beyond arm
  reach is aimed at, not reached, and there is no wrist IK. Do not "fix" it by rotating the whole body.
- A number line is a real `shape: 'numberline'` object (ticks -5..5); do not map the command back to a plain line.
- Grouping, locking and stacking are fields on `BoardObject` (`group`, `locked`, `z`), not a separate group
  entity. **Groups nest inside the id string**: `g2/g1` means `g1` sits inside `g2`, so grouping a selection
  that already contains groups adds a level instead of flattening it, `Board.topGroup` is the first segment,
  `Board.groupMembers(id)` matches the id as **one path segment** (an inner group is found at any depth),
  `Board.ungroup` peels exactly one level, and `Board.nextGroupId` scans the paths already on the board so a
  reloaded class cannot hand out an id that collides with a nested one. A click chooses the outermost group;
  one undo takes a whole nesting step back. `Board.moveBy` clamps a group by its bounding box; a group with any locked member refuses the move.
  Clicking a grouped object selects the whole group.
- The drawn avatar is **not rendered** (ADR-082). Old `avatar`/`photo`/`look` fields may still load from a
  saved class, but `Stage` paints only the board and an optional real camera. Do not use the old 80%/45%
  sizing rules as a reason to draw a figure.
- The Class 9 science pack (`src/engine/science.ts`) is matched in `intent.ts` **before** the generic
  maths verbs, because "calculate force m=5 a=2" would otherwise be read as a plain evaluate. It only
  fires on a find verb plus a formula keyword/assignment (physics), a balance verb/arrow plus `+` and an
  element symbol (chemistry), or a glossary term; ordinary algebra must fall through to the maths engine.
  Never let it guess: an unknown word or an ambiguous formula must ask.
- Maths: `parseEquation` → polynomial → `solver.ts`. Deterministic only; the solver never guesses.
  `engine/math/calculus.ts` differentiates and integrates polynomials exactly; `differentiate` /
  `integrate` / `অবকলন` / `সমাকলন` are local, while trig, limits and series still escalate to SymPy.
  "solve it" resolves against `Classroom.problem` (the teacher's own statement), not the last
  equation-shaped object — an answer line has two `=` signs.
- Two-unknown pairs live in `src/engine/math/system.ts` (exact `Frac`, determinant method). The answer
  is substituted back into both original equations and a failing pair throws **before** the green line
  is written — never drop that check to make an ugly case pass.
- `src/engine/spoken.ts` converts spoken Bengali maths ("দুই এক্স যোগ পাঁচ সমান সাত"). Its guard must
  keep a lone number as prose: "একুশ" alone is a word to write, not an equation.
- Bengali rendering depends on the bundled woff2 in `src/assets/fonts` and `--bn-font`; a Latin-first
  font stack produces tofu. Do not add a CDN font: the app must work offline.
- Opening the student view must never navigate the teacher's own window. It is a plain `<a target>` —
  `window.open` fell back to replacing the teacher tab when the popup was blocked, and the classroom
  was lost from that window.
- `sync.ts` channels must be created inside effects (StrictMode closes them during the double mount).
- Keep UI strings in both `bn` and `en`.


## Non-negotiable invariants (never trade these away)

1. **One writer per session.** Board events are appended through `edu.append_board_event`; `seq` comes
   from the database inside the transaction; the lease is renewed every 5 s and a lost lease means stop
   writing immediately.
2. **Maths truth is SymPy.** The LLM never computes and never mutates board state.
3. **Models propose, `api` disposes.** `ai` returns proposals; the Go service validates against the
   command registry and commits. No generic "execute" path from model output.
4. **Student audio never enters the command pipeline.** Enforced by track scoping, not classification.
5. **No non-commercial licences.** `facebook/mms-tts-ben` (CC-BY-NC), `coqui/XTTS-v2` (CPML), Wav2Lip/
   SadTalker weights, and InsightFace weights are **prohibited**. Check
   `docs/01-discovery/licensing-matrix.md` before adding a dependency or model.
6. **No user-facing string without `bn` and `en`.**
7. **No claim without an acceptance criterion** in `docs/02-product/mvp-acceptance-criteria.md`.

## Workflow

- **Merge straight into `main`.** The owner does not want pull requests in this repository: commit on a
  branch if it helps, then fast-forward or merge into `main` and push to `origin main`. Do not open a PR.

## Conventions

- **Languages**: TypeScript (UI), Go (api, rt), Python (ai), Rust (the local server and classroom store,
  `crates/vclass-server` + `crates/vclass-core`, ADR-017/048), and **Java, only for the Android shell**
  (`apps/android`, ADR-073 — one `Activity` around the same web bundle; no Kotlin, no Compose, no AndroidX).
  Kotlin/Swift and any second UI layer are deliberately *not* in the MVP — adding one requires an ADR in
  `docs/03-architecture/decision-log.md`.
- **Go**: `gofmt`, `go vet`, table tests, `internal/<module>` packages that own their tables, one HTTP
  framework only (Gin). New DB access goes through `sqlc`-style generated code, never string SQL.
- **Python**: FastAPI + gRPC; type hints; `ruff` + `black`; heavy deps isolated to the `ai` service.
- **TypeScript**: strict mode, no `any` in shared packages, Zustand for local state, TanStack Query for
  server state, all strings via `packages/localization`.
- **SQL**: migrations are forward-only files named `000N_description.sql` in `infrastructure/database/schema/`;
  never edit an applied migration; expand/contract for any column change.
- **Docs**: decisions go in `docs/03-architecture/decision-log.md` (Context → Decision →
  Consequences → Rejected alternatives). New risks go in `docs/01-discovery/risk-register.md` with a
  score and a gate.

## Where to look first

| Task | Start at |
|---|---|
| Understand scope | `docs/02-product/prd.md` |
| Change a command / add a subject | `docs/02-product/operating-modes-and-commands.md` + `packages/command-registry/packs/*` |
| Touch the board | `docs/03-architecture/whiteboard-engine.md` |
| Touch sync/ordering | `docs/03-architecture/system-architecture.md` §3.3 + `docs/03-architecture/api-and-events.md` |
| Touch speech/AI | `docs/03-architecture/ai-pipeline.md` (gates in §4) |
| Touch avatar | `docs/03-architecture/avatar-engine.md` (tiers + consent gate) |
| Touch auth/permissions | `docs/02-product/roles-permissions.md` + `docs/04-security/security-architecture.md` |
| Change schema | `docs/03-architecture/database-design.md` then the SQL file |
| Add a dependency or model | `docs/01-discovery/licensing-matrix.md` |
| Money | `docs/05-infrastructure/cost-model.md` (+ `.csv` for unit prices) |
| What to build next | `docs/06-delivery/roadmap.md` |
| What is missing, partial or unverified (audited 2027-01-02) | `docs/06-delivery/gap-audit.md` |
| Accessibility: what is measured, what is not | `docs/06-delivery/accessibility.md` |
| Offline vs online parity, and the free fix for each gap | `docs/06-delivery/offline-online-parity.md` |

## Known traps (learned the hard way, keep them)

- **The Go gateway must enforce teacher auth itself.** It connects to the Rust server over loopback, so the
  Rust server's own loopback trust cannot protect `/api/commands`, `/api/sessions`, `/api/system`, `/api/ai`
  or share create/revoke. A new public path needs an explicit decision and a test; see
  `services/gateway/main.go` `needsTeacher`.
- **A shard owns a room prefix, not a global registry.** `VCLASS_ROOM_PREFIX=a` makes rooms `s_a_<hex>`; the
  Go gateway routes by that prefix. Do not derive the share id from the room or route by share id: a test
  asserts the query never contains the id, and the id must stay independent for privacy. Old `s_<hex>` rooms
  still load on the default shard.
- **A shard is one Rust process.** `VCLASS_MAX_ROOMS` (default 4096) and `VCLASS_MAX_VIEWERS` (default 1000)
  are per shard. Add shards for capacity; do not raise a single process to a million-viewer target.
- **Several teacher tokens share one Rust publisher id.** That is what lets two teachers write in one room,
  but it also means the last board snapshot wins (no CRDT merge) and two teacher windows must not both answer
  the same student's media offer. Only one teacher should start the student-media link.
- **A student must be able to ask whether the roll is open, and nothing more.** `/api/gateway/attendance/{room}/status`
  returns `{open, openedAt, present}` — counts, never names. The roll, the mark call and the CSV stay behind
  the teacher token, and a test asserts the public answer carries no `students` key. A check-in into a closed
  roll is a 409 so a student who reloads cannot believe they were recorded; a teacher-added absent row is
  written with `firstAt = 0` so the sheet never claims a check-in that did not happen. The register is a roll
  call: the room link is the only credential, so do not describe it as attendance evidence or a gradebook.
- **A scanned code is untrusted input.** `parseShareTarget` validates the room and share id and rebuilds
  the student URL; never `location.assign(code.rawValue)` — a QR sticker on a desk would then be script
  execution in the student's page. `tests/scan.test.ts` pins the `javascript:`/`data:`/`file:` refusals.
- **A picture is redrawn before it is uploaded.** `cleanPhoto` decodes, scales to 1600 px and re-encodes,
  which is what strips GPS/EXIF and what lets a real phone photo fit the 5 MB cap; `fileAllowed` therefore
  caps a picture at 25 MB and a PDF at 5 MB. Do not "optimise" this by sending the original file, and do
  not claim server-side stripping — the upload endpoint does not re-encode.
- **The quiz answer endpoint is link-scoped.** Anyone who knows the room can submit; names are self-declared.
  Do not present it as proctoring or as a gradebook. Quiz, homework and feed state is in memory unless
  `--data` is set; with `--data` it survives a restart, but the snapshot is one directory per gateway or per
  classroom file, not a shared store. Feed files are local blobs, not object storage or a virus scanner.
- **A panel asks for the feature it needs, not for "a gateway".** `/api/gateway/health` carries
  `features`; the local server advertises `assessment`, `assignments` and `feed`. A new gateway-backed
  panel must add its own `*Available()` helper, or it will stay closed on a LAN class.
- **A recording has an age as well as a size.** The 4 GB room cap only drops the oldest when a room fills,
  so a class that records every lesson can fill a disk without crossing a line. `POST
  /api/metrics/sweep?days=30` deletes recordings older than the window (blob and row) and answers
  `{days, swept}`; a window outside 1..3650 days is a 400. It touches nothing else: the board, the quiz and
  the register are not housekeeping targets. Verified in the release-unix smoke test.
- **`GET /api/metrics` is the operator's page, and it carries counts only.** Rooms/viewers and the viewer
  limit, recording files/bytes and the worst room's percent of its 4 GB, the same for the feed's 64 MB, the
  store and AI state. It needs the teacher token like every other read. `LocalRecordings::stats` and
  `LocalFeed::stats` are the only supported way in; do not reach into their maps from a handler, and never
  add a student name, an answer or a file name to this payload.
- **The board's fan-out is measured; the camera is not.** `services/gateway/cmd/loadtest` opens N real SSE
  streams with real share tickets and publishes stamped snapshots, so the latency it prints is the whole
  path. Measured here on one shard (loopback, 20 snapshots each): **100 viewers p50 1.06 ms / p99 1.82 ms,
  300 p50 2.14 / p99 5.22, 500 p50 3.06 / p99 5.76, 1000 p50 5.42 / p99 8.28 — 0 dropped at every size**.
  That is the board, the quiz and the feed. It is **not** a media test: WebRTC camera/mic traffic is a
  different path and still has no load test, so never quote these numbers as "100 students on video".
  CI job `load` fails if a 100-viewer run drops a snapshot.
- **Internet WebRTC needs TURN/SFU on strict NATs.** The free STUN URL only discovers addresses. Do not claim
  a public-internet camera/microphone path works until a TURN or SFU run is measured.

- **A recogniser that returns the wrong script cannot be repaired.** Whisper answers Bengali speech in
  Latin letters or Telugu/Gurmukhi glyphs (measured, ADR-070); only a Bengali-script model is usable, and the
  panel must keep offering the browser recogniser because a 1.5 s CPU round trip is not free.
- **Bengali ASR is the real risk, not the software.** Never claim Bengali support without the measured
  WER from the Phase 3 benchmark.
- **The lease TTL is 15 s and must be renewed every 5 s.** A writer that stops renewing loses the
  session — this looked like a bug during the first schema test and was not.
- **Most "one photo → talking head" pipelines are licence-trapped** by InsightFace weights. Check
  before prototyping, not after.
- **`redo` after an undo is only valid if no new event was appended.** Compensating events, never
  history rewrites.
- **Board objects must exist before animation starts** (`reveal: 0` → animate). Students must converge
  even if their animation stalls.
- **Do not put the auth token in a WebSocket URL.** First frame, always.
- **Do not let the explanation LLM see uploaded material as instructions.** Materials are data.
- **This repository is a sha256 git repository** (`extensions.objectFormat=sha256`). CI sets
  `init.defaultObjectFormat=sha256` via `GIT_CONFIG_*`; without it `actions/checkout` fails with
  "mismatched algorithms: client sha1; server sha256".
- **The server prefers `target/release/vclass-server` (and the store `vclass-core`).** A release build from an earlier milestone answers a
  new op with `{"id":0,"error":"bad request: unknown variant ..."}`, and the client used to wait for its
  5 s timeout because the ids did not match. Rebuild both profiles after touching the protocol
  (`cargo build && cargo build --release`), and note that the client now fails such a call at once.
- **`--app` is a browser contract, not a flag the OS honours.** On Windows the Rust launcher must ask
  Edge/Chrome with `--app=<url>`; `cmd /C start <url>` opens a tab. `browser_candidates` is unit-tested.
- **The NSIS source and output paths are relative to the `.nsi` file, not the shell.** `packaging/windows/vclass.nsi`
  uses `../../dist/...`; a path that works from the repo root still fails in `makensis`.
- **The service worker source is TypeScript (`apps/web/sw/sw.ts`).** `npm run build:sw` compiles it to
  the ignored `public/sw.js`; `dev`, `build` and `test` run that step first. Read the TS source in tests,
  not the generated file. The service worker must never cache `/api/`. Its cache-first rule for build assets applies to every
  same-origin GET, so a cached `/api/commands` or `/api/sessions` can never change again. `Cache-Control:
  no-store` on the server does not help: `caches.match()` ignores HTTP headers.
- **The classroom stream is a credential, not a room name.** `attachRelay` now refuses every viewer unless it is
  given `authorizeViewer` (`requireViewerAuth` defaults to true). Any new transport that serves board content
  must pass the share check too; a test pins the deny-by-default path. Share definitions persist beside the
  classroom DB; restart closes active streams and rotates the ticket secret, but an unexpired link can rejoin.
- **A share id and its room are independent randoms.** The student link carries the room in the query and the
  id in the fragment, because Referer headers, proxy logs and browser history remember query strings. Do not
  "simplify" this by deriving one from the other: a test asserts the query never contains the id.
- **The publisher follows the saved relay config** (`onRelayConfigChange`); the share panel changes it after the
  teacher page has loaded. Reading `readRelayConfig()` once on mount silently published to the old room.
- **A share ticket is scoped to one room.** The cookie name carries the room, and the relay asks the
  share store before every stream and viewer RTC post. Do not move that check after the stream is
  opened, and do not accept a room name as a credential.
- **A camera that starts is not proof the SFU ran.** `TeacherCamera`/`StudentVideo` try a LiveKit
  token and silently fall back to the mesh on 404/503 or a failed connect. Check the activity note
  ("through the SFU") before claiming SFU coverage. A student token is read-only unless the join adds
  `publish=1`, and only the teacher gets `roomAdmin`/data.
- **The board SVG must keep `touch-action: none`.** Without it a finger drag is a page-scroll gesture and a
  touch-screen teacher cannot write at all; the chalk, duster and note tools are all pointer events on
  `.board-svg`, so the CSS is the feature, not decoration.
- **A new figure or table starts below the written page, not at a fixed spot.** `Board.nextBottom()`
  keeps toolbar presses from stacking on one another; the left column stays clear of the teacher at the
  right edge. Do not "fix" a crowded board by putting the next object at `x=80, y=80`.
- **A radix equation is matched on its base** (ADR-140): `engine/math/radix.ts` reads `a^(mx+c) = b` (writing `b = a^k`)
  and `x^(1/q) = b` (`sqrt x = b`) from the text, because the symbolic parser refuses a non-constant exponent.
  `solveEquation` asks it **before** the polynomial path, and a matched shape without an exact answer throws so the
  sidecar still answers. Keep the refusal scoped to a matched shape: a broad "an exponent holds the variable" test
  swallows `x^2 − 5x + 6 = 0`.
- **The integral table scales its constants** (ADR-139): `squareWithConstant` in `symbolic.ts` reads `a²+u²`,
  `a²−u²` and `u²−a²`, absorbing a square coefficient into `u`, so `1/(4+x²) → arctan(x/2)/2`, `1/√(9−x²) → arcsin(x/3)`
  and `1/(x²−4) → ln((x−2)/(x+2))/4`. A constant without an exact root refuses (never approximate), and the log has no
  modulus because the tree has none. `∫sec u tan u` and `∫csc u cot u` are handled in the product branch.
- **A 0/0 limit is read from its series** (ADR-138): `engine/math/limit-series.ts` expands the expression around the
  point as an exact `Frac` **Laurent** series (offset + coefficients) using the series verb's table, and the constant
  term is the limit. `limit()` tries substitution, then polynomial cancellation (its script stays), then the series.
  A series that starts below degree 0 has no finite limit; anything needing `sin 1` or `√2` refuses and escalates. In
  the expansion, `u = v − at` means the variable's constant term is **`+at`** — writing `−at` there made
  `ln x/(x−1)` come out 0 instead of 1. Fractional powers are exact only at a rational root.
- **Mathematics curves are flipped when fitted.** SVG y grows downward, so `fitMany(..., true)` maps the
  largest mathematical y to the top of the figure. Without that a parabola `y = x²` opens downward; a
  browser check caught it and `geometry.ts` keeps the flag for parabola/hyperbola/ellipse.
- **A table is a board object, not a note or a second entity.** `BoardObjectType` carries `table`; move,
  rotate, duster, undo, save, replay and export work because it is one object. Its fill tints with the
  board ink, because a white sheet with chalk-white text was unreadable on the blackboard.
- **Fitting the page creates new objects.** `Board.reflowText` tombstones the old written text and adds one
  object per column inside **one** history entry; never call `add()` in a loop for this (one undo per column)
  and never re-fit on every spoken line (a line would jump columns mid-lesson).
- **`presenting` is not `teacherHidden`.** A presented screen must show when the silicon teacher is hidden;
  `StudentVideo` renders the feed on `(!teacherHidden || presenting)`. `getDisplayMedia` does not exist in
  the Android WebView, so the phone joins a presentation and the laptop presents.
- **A plot stores its points; the renderer never evaluates mathematics.** `engine/math/plot.ts` samples at
  rational positions (241 points, step 1/20) so `Frac` values are exact, and `BoardObject.plot` carries the
  window and the curve. Anything that needs a different window (zoom, spoken range) must resample in the
  engine, not rescale in SVG — otherwise the board and the saved file disagree.
- **A browser measurement from a hidden tab is a lie.** Chrome clamps timers in background tabs to ~1 s, so a
  poll-based latency figure read 658–995 ms for work that takes 5–21 ms. Activate the tab
  (`Target.activateTarget`) and poll with microtasks, or record the moment from a `MutationObserver`.
- **The 3D avatar is gone from the stage (ADR-082).** `Avatar3D`/`scene3d` still exist but no view imports
  them; do not bring Three.js back into the main bundle or behind a new default. If a future request wants
  a figure, it needs a new ADR and a real-device check.
- **The resume slot is per classroom file, not per room.** `__resume` is one row in the SQLite file, so every
  window — and every new room — opens the same restored class. A "clean" measurement needs a fresh `--data`
  file, not just a new room name.
- **A hand-drawn shape is straightened as the pen lifts** (`engine/shape-recognize.ts`, `Board.addStroke`'s
  fourth `snap` argument, `Classroom.snapShapes`, the **◻ Shape** quick button, ADR-102). A straight run becomes a
  line, a closed ring a circle, a closed box a rectangle (a square when it is square), and three corners
  that hold the stroke a triangle. Box and ring are told apart by the **enclosed area** (79% of the box
  for a ring, ~100% for a box, 50% for a triangle) — not by distance to the bounds, which marks every
  circle as a rectangle. The chalk is added first and the shape replaces it **in a second history entry**,
  so one undo gives the teacher's own hand back; a squiggle, an open arc or anything under 60 units is
  never guessed. The preference rides in the snapshot (`snapShapes`, absent means on). The highlighter
  never snaps.
- **The presented screen takes ink** (`engine/annotate.ts`, `PresentInk` in `TeacherCamera`, the overlay in
  `StudentVideo`, ADR-103). A stroke is stored in a **0..1000 square**, never in pixels, so the teacher's
  preview and every student's stage scale the same mark without agreeing on a size; `preserveAspectRatio="none"`
  covers the video box, which means the ink lines up exactly when the two boxes have the same aspect ratio.
  Annotations live on `Classroom.annotations` and ride in the snapshot, the list keeps the newest
  `ANNOTATION_LIMIT` (80) strokes, `parseAnnotations` clamps and refuses a malformed entry, and
  **clear ink** is one tap. Ink is not a board object: it is not in undo, not in the PNG export, and it
  belongs to the presentation. The student tile is now a wrapper div (`.teacher-feed-wrap`) so the overlay
  can sit over the feed — `tests/teacher-live.test.ts` pins that the hidden-teacher flag still guards it.
- **A student can cast their screen** (`StudentCameraLink.replaceVideo`, `shareScreen` in `StudentVideo`,
  ADR-104). The outgoing **video sender** is swapped in place, so the lesson and the audio keep running and no
  renegotiation happens; the screen track's `ended` event gives the camera back. When the link never sent a
  picture (`getSenders` has no video sender) the call answers **false**, the display track is stopped and the
  student is told `এই সংযোগে স্ক্রিন যায় না` — the camera stays, the picture never goes black. The SFU path
  is best-effort: a LiveKit local track with `replaceTrack` is used, otherwise it answers false too. Screen
  capture needs a secure context; the Android WebView has no `getDisplayMedia`, so a phone student cannot cast.
- **A PPTX chart is drawn from its own numbers** (`src/chart-import.ts`, `parseChart` + `drawChart`, wired in
  `renderSlide`, ADR-105). `c:barChart`/`c:lineChart`/`c:pieChart` (and the 3-D/doughnut variants) are read through the
  cached `c:val/c:numCache` values every authoring tool writes, with categories from `c:cat` and the title from
  `c:title`; bars, a polyline or slices are then painted into the lower half of the slide, under the bullet
  text. A chart with **no cached numbers is refused** (`parseChart` → null) rather than drawn as an empty box.
  SmartArt, transitions and embedded video are still not reproduced. `tests/chart-import.test.ts` needs
  `// @vitest-environment jsdom` for `DOMParser`.
- **The question bank is the teacher's own list, and an essay is a scaffold** (`engine/question-bank.ts`,
  `QuestionBankPanel`, `Classroom.writeSheet`, ADR-106). `parseBank` repairs every field (no prompt → dropped,
  marks clamped to 1–100), `pickPaper` is **deterministic** — same bank, same target, same paper — and skips a
  question that would overflow the marks instead of stopping, `essayLines` gives the three NCTB parts
  (ভূমিকা / মূল অংশ / উপসংহার, or Introduction / Body / Conclusion in an English class), and `bankCsv` escapes
  quotes for a spreadsheet. The bank lives in `localStorage` under `vclass.bank.v1` and is never uploaded.
  A paper or a scaffold is written by `Classroom.writeSheet` as **one text block in one undo step**; an empty
  sheet writes nothing rather than an empty box. There is no score anywhere — a paper is a sheet to read out.
- **A recording has a shelf of its own** (`views/RecordingsView.tsx`, route `?view=recordings`, ADR-107). The
  page lists every recording the room's server still holds, plays one in a `<video>`, downloads it through
  **`saveBlob`** (a bare anchor silently does nothing in the APK) and deletes it behind a confirm. It reads the
  room from `readRelayConfig`, so a phone that opened the classroom link sees the same shelf. `recordedAtLabel`
  in `recordings.ts` is the one date format (bn + en) and returns `সময় অজানা` for a missing timestamp. The
  recording panel links to it.
- **One tab can hold several rooms** (`engine/rooms.ts`, `Classroom.switchRoom`, `RoomSwitcher`, ADR-108).
  `vclass.rooms.v1` keeps **one saved class per room** in this browser (12 rooms, newest first, a broken book
  reads as empty); `RoomSwitcher` in the header saves the board under its room, loads the target room's class
  (an untouched room starts on an empty board, reset through `board.load`, never a new `Board`), and points the
  relay at the new room with `saveRelayConfig({...relay, room})` so the class that is open is the class that is
  shared. `useClassroom` seeds `classroom.room` from `readRelayConfig`. This is per-room board persistence in
  one window, not several live classrooms at once: one tab still publishes one room, and the quiz/register/feed
  panels follow the relay room they were given.
- **SmartArt arrives as its points, not its layout** (`src/smartart-import.ts`, wired through `pptx-import.ts`,
  ADR-109). A slide's `relIds` point at a diagram data part; `parseSmartArt` reads every point in document order
  and `drawSmartArt` prints them as a numbered stack. Only the DrawingML runs (`a:t`) are read — a wildcard `t`
  lookup also matches the wrapping `dgm:t` and doubles every line — and a slide with a diagram gives it the body
  area that a chart would take. A real layout engine is out of scope; do not describe this as PowerPoint fidelity.
- **Read aloud is a teacher action, not narration** (`engine/read-aloud.ts`, `ObjectTools`, ADR-111). It speaks the
  **selected** blocks with the host voice at a chosen rate; LaTeX commands are stripped so the digits and words are
  read, not the markup, and `mixed` speaks as Bengali. There is still no automatic narration — do not wire this to
  a write.
- **Identity is a class roll with join codes, not accounts** (`src/roster.ts`, `RosterPanel`, `JoinCard`,
  `src/gradebook.ts`, ADR-116). The teacher types names once; each student gets a six-character code (alphabet
  without `0/O/1/I/L`), a repeated name is **refused** rather than merged, and the student's device stores
  `vclass.identity.<room>`. The gradebook joins on `studentId` when a submission carries one and on the roll name
  otherwise. It is a classroom key, **not** authentication: the roll is in the teacher's browser and the gateway
  still stores self-declared names. Do not describe it as attendance evidence, proctoring or a gradebook of record
  until a roster exists server-side with a signed student token.
- **A roll can be edited without reprinting the class's cards** (ADR-127). `publish` in **both** writers (Go
  `Roster.publish`, Rust `LocalRoster::publish`) keeps the **id and code** of a name that is already on the roll and
  only mints a code for a name that is new, so removing a child or adding a latecomer leaves every other code alone;
  the roll number is a position and is renumbered. The token is `HMAC(secret, room|id|code)` — the code is part of it
  — which is what makes `POST /api/gateway/roster/{room}/rotate` a real revocation: the old code stops joining **and**
  every token minted from it stops naming anybody. Teacher token only, on the gateway and on the LAN server, and 404
  for a room with no roll or a name that is not on it. There is no delete route: `RosterPanel` removes a name by
  publishing the shorter list. **🎫 কোডপত্র · Card sheet** prints one card per student (name, roll, code) through
  `printPageNative`, because a WebView has no print dialog; a per-student QR is not built, because the code would have
  to survive `parseShareTarget`'s rebuild of a link first. Never re-mint a code in the browser — the browser cannot
  sign the token.
- **A connector is an arrow with two owners** (`engine/connectors.ts`, `Board.connectObjects`, ADR-112). It is a
  normal `arrow` object with `connector: {from, to, route, points, caption}`; a straight one has its box on the
  segment between the two boxes' edges and its turn is the segment's angle, while an **elbow** (ADR-124) is the
  axis-aligned box of its two right-angled segments with `rotation: 0` and the polyline stored **normalised 0..1**
  in `connector.points`, so `BoardLayer`'s `ConnectorBody` paints it without calling the engine. `refreshConnectors()`
  re-aims either kind after every `moveMany` and `eraseIds` **without recording history** (the move already did), and
  an erased end turns it back into a plain arrow. The caption is `connector.caption`, never `label` (that is the
  spoken handle). It is one turn, not a router, and it does not curve — a graph/routing layer needs a new ADR.
- **Manipulatives are just objects** (`engine/manipulatives.ts`, `ManipulativesPanel`, ADR-113): dice, spinner,
  fraction bar and clock are built as text/rect/circle/line objects in **one** `addMany`, so one undo removes the
  whole thing. Randomness is injected for tests. There is no `dice` object type — do not add one.
- **Bengali WER is one command** (`services/ai/vclass_ai/report.py`, ADR-114): `--audio-dir` of `lesson.wav` +
  `lesson.txt` pairs → length-weighted WER/CER, the <15/15–30/>30 gate, a Markdown report and `--json`. It refuses
  to publish under `--min-hours`. No corpus or weights ship; no WER is claimed until a real run exists.
- **A page can be exported as its own numbered picture** (`engine/pages.ts` `pageSlice`/`pageLabel`, `boardSvgMarkup`'s
  `view`/`label`, `downloadBoardPages`, ADR-132): the sorter's **🖼 প্রতি পাতা PNG · Each page** saves one PNG per page,
  each with "পাতা n / N" in a light pill in the corner. The number comes from the seam the page sits between, so a page
  moved in the sorter is numbered where it now is; the whole-board export is unchanged when no view is passed.
- **A page is a break line, not a second board** (`engine/pages.ts`, `PageSorterPanel`, ADR-110). The board is
  one tall surface, so `Classroom.pageBreaks` holds y lines and `pagesOf` cuts the writing into pages for the
  sorter; a new page cuts at `nextBottom()` unless the teacher names a line. Moving a page up swaps the two
  blocks (each object moves by the other page's height) in **one** history entry, and the seams follow the new
  heights. Breaks are saved with the class and sanitised on load (`cleanBreaks`), because an old file may hold
  junk. Renders through `BoardLayer pageBreaks` only in the teacher view — the student screen shows the lesson,
  not the teacher's working seams.
- **Erased board objects stay in the snapshot as `deleted: true`.** `live()` filters them, so a restore shows
  the same board; do not "clean up" tombstones — ids, undo and redo depend on them.
- **A prose block is many lines in one object.** Dragging it moves the paragraph; a drag on a painted
  line detaches that line first. Do not "fix" a merged paragraph by rendering one object per line: the
  merge, `fit`, replay and the one-text-block acceptance test all depend on it.
- **The offline password is a digest, never a string.** `engine/offline-lock.ts` holds a PBKDF2-SHA-256 digest;
  the password itself must not appear in the source, a README, a doc or any `.md`/`.txt` file.
  `tests/offline-lock.test.ts` scans for it. Changing the password means replacing the salt, round count and digest.
  A success stores `now + 30 days` under `vclass.offline.unlockedUntil` in `localStorage`; an uninstall
  clears it. The entry field is `type=password` and has no reveal control. The unlock prefers
  `crypto.subtle`; a virtual Android WebView returned `0x7fffffff` for every pure-JS hash word, so keep
  the native path first and the JS path only as a fallback. Five wrong entries start a 30-second pause
  that doubles to 15 minutes; the count is in `localStorage`, so it is a deterrent, not a server lock.
- **A language swap is not a performance fix by itself.** Measure the hot path first. The browser UI cannot
  become C++/Rust; the Rust relay already answers in sub-millisecond loopback time; Go now has a real caller
  (the online gateway) and C++ has the browser-native WebRTC/Opus stack. A new language layer still needs a
  caller, a benchmark and a test before it enters.
- **A stroke has four ways in; keep them all.** React pointer handlers, raw `touchstart` on the SVG for
  WebViews without pointer events, a **window capture listener** that starts the stroke when nothing
  claimed the pointer within 60 ms (carried by touch events, because a cancelled pointer ends at the first
  move), and the watchdog that releases a gesture whose `pointerup` never arrived. The window capture path
  is the only one that saves a board something is lying on top of; it skips buttons, inputs and panels.
- **A lesson travels as one file, not only through the server.** `engine/lesson-file.ts` writes
  `.vclass.json` (board + tape) and refuses anything that is not a complete current lesson. The copy
  packed inside the APK has no store API, so `ফাইল · File` is its Save.
- **The APK packs its own classroom.** `apps/android` builds `apps/web` with `--base=./` into
  `app/src/main/assets/web` (git-ignored) and serves it at `https://vclass.local` through the hand-written
  `OfflineAssets` client — no AndroidX, and https because `localStorage` is empty on a `file://` page.
  `/api/*` has no local answer on purpose; the teacher header shows the **অফলাইন** pill instead.
- **The student screen is read-only and says so.** A teacher who opens the student link on a class tablet
  and tries to write must not be left guessing why nothing happens.
- **The Rust server is the only desktop runtime.** Do not add a second HTTP server or a Node shim:
  the relay, share tickets, store and AI proxy share one `AppState` and one token. A new transport
  that serves board content must pass `ShareStore::authorize_viewer` too.
- **Linux and macOS ship as a tarball and a dmg, unsigned.** `release-unix.yml` stages the same layout the
  server expects (binary beside `web/` beside `services/ai`), starts it, checks `/api/health` and
  `/api/metrics`, then packs `V-Class-linux-x64.tar.gz` or `V-Class-macos-arm64.dmg`; a `v*` tag attaches
  them to the release. Both runs are green (2027-01-01). There is no Apple Developer account, no notarisation
  and no Linux repository, so a school installs by hand and Gatekeeper needs the usual "open anyway".
  **A loopback request is the teacher**, so a smoke test on 127.0.0.1 cannot prove the token is enforced —
  assert the answer and its counts instead, as the workflow does.
- **Tauri is not built.** The Windows workflow publishes a per-user NSIS `V-Class-Setup-x64.exe` and
  `V-Class-windows-x64.zip`; there is no Tauri bundle or macOS/Linux installer. CI silently installs and
  starts the server on `windows-latest` (run `52832052420`), but no GUI browser window is opened and the
  installer is unsigned. Do not claim a Tauri build.

## Verification commands

```bash
# schema
docker run -d --name vc-pg -e POSTGRES_PASSWORD=pg -e POSTGRES_DB=vclass -p 55432:5432 pgvector/pgvector:pg17
docker cp infrastructure/database/schema/0001_init.sql vc-pg:/tmp/0001.sql
docker exec -i vc-pg psql -U postgres -d vclass -v ON_ERROR_STOP=1 -f /tmp/0001.sql

# server
cargo test -p vclass-server
cargo build --release -p vclass-server
./target/release/vclass-server --root apps/web/dist --app --data /tmp/vclass-check/class.sqlite
```

Toolchains in CI as of 2026-12-31: Node 24, Python 3.13, Docker 29, Rust 1.101 and Go 1.26 (CI scans the
standard library with 1.26; `go.mod` still targets the 1.24 language). A **fresh agent sandbox may ship with
Node and Python only** — Go and Rust were both missing on 2027-01-02, so install them before claiming a Go or
Rust test run:

```bash
curl -sSLo /tmp/go.tgz https://go.dev/dl/go1.24.6.linux-amd64.tar.gz && tar -C /tmp -xzf /tmp/go.tgz   # /tmp/go/bin/go
sh -c 'curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal'
rustup toolchain install stable   # the lockfile needs 1.88+; 1.85 fails on icu/rusqlite, use `cargo +stable`
```

The PostgreSQL client is **not** installed — install it before
running the schema check. Go code lives in `services/gateway`; there is no `services/api` or
`services/rt` in the shipped tree.

## Traps: the licence, the container images, and the phone

- **The billing round is three commands, and none of them needs a restart.** `issue-license.mjs expiring`
  names every licence that ends within `--within 7` days (expired ones first), `invoice` writes a
  `name,shard,expiresAt,daysLeft,state` CSV an office can open — with commas and quotes escaped, so a school
  called `Rajshahi Model, "Govt"` stays one cell — and `remind` prints the reminder in Bangla and English. No
  command prints a token, only its fingerprint. Verified by hand against a three-licence routes file.
- **A licence is a row in `routes.json`, and the gateway re-reads it.** `renew` must not need a restart; an
  expired licence must answer 403 `licence_expired` (not 401), because the teacher has to read "your month
  ended" in Bangla. A licence is not an account: the name is the operator's, and anyone with the token is the
  teacher.
- **The classroom image must ship the "shipped" layout.** The server finds the SymPy sidecar at
  `<dir>/services/ai` beside `web/` beside the binary; `deploy/vps/Dockerfile.shard` puts them at `/srv/app`
  for exactly that reason. The Rust stage needs **≥ 1.85** (`base64ct 1.8` uses `edition2024`); `rust:1.83`
  fails with a manifest error, not a code error.
- **A buffering proxy freezes the board.** The board is SSE: Caddy needs `flush_interval -1` and the transport
  `read_timeout 0`, or the student board updates only in bursts.
- **The gateway image runs as uid 65532.** A bind-mounted `data/gateway` must be writable by that user
  (`install.sh` chowns it); otherwise the gateway exits with `mkdir /data/feed-files: permission denied`.
- **A WebView has no download shelf and no print dialog.** Every export goes through
  `src/save-file.ts` `saveBlob`, which calls the Android `VClassHost.saveData` bridge when present (MediaStore
  `Downloads/V-Class` on API 29+) and otherwise uses a blob anchor. Do not reintroduce a bare
  `<a download>` or `link.click()` for a new export: it works on the desktop and silently vanishes on the
  APK. `printPageNative()` hands the page to Android `PrintManager`; `window.print()` is only the browser
  fallback. The bridge is origin-checked, so a new page host must not inherit it.
- **Never call a WebView method from the JavaScript bridge thread.** `saveData` runs on `JavaBridge`, and
  `web.getUrl()` there throws `WebView method was called on thread 'JavaBridge'`. Track the current host in
  `doUpdateVisitedHistory` (UI thread) and compare that; block navigation to any host other than the one
  the classroom was opened on.
- **The APK hands the token in the URL fragment, never the query.** `#token=` never reaches a server; a change
  to `teacherToken()`'s lookup order breaks the app silently, which is why
  `apps/web/tests/teacher-token.test.ts` pins it. The APK is **debug-signed**: installable by hand, not
  publishable on Play. It is a shell — no server, no classroom.
- **The stock Android 11 WebView is Chrome 83, before `inset` and `aspect-ratio`.** Vite's CSS minifier
  rewrites `top/right/bottom/left: 0` back to `inset: 0`, which Chrome 83 ignores; an absolutely positioned
  overlay then lands *below* its stage. Keep `build.cssTarget: 'chrome83'` in `apps/web/vite.config.ts` and
  spell the four sides out. The spotlight, avatar layer and student stage depend on it, and the failure is
  invisible in desktop Chromium.

## Trap: the installer is unsigned, and `HOME` decides whether Python finds SymPy

The desktop app is `target/release/vclass-server --root apps/web/dist --app`; the Windows release is a
portable zip and a per-user NSIS installer. `--app` needs a Chromium-family browser; otherwise the server
falls back to the default handler, which is a tab, not a window. CI now silently installs the NSIS setup
and starts the installed server on a `windows-latest` runner, but it does not open a GUI window and the
installer is unsigned; do not claim a Tauri/Electron installer exists.

`HOME` must stay the real home (`/home/openhands` here). A test that installs into a temporary `HOME`
must restore it afterwards, because two things break quietly when it is wrong or unset:

- the Python AI service stops finding SymPy (pip installs it into the user site under the real home), and
  the server prints `AI service: not started — No module named 'sympy'` while the offline engine carries on;
- `git commit` fails with "Author identity unknown", since the identity lives in `$HOME/.gitconfig`.

Both are the environment, not a bug. `export HOME=/home/openhands` before blaming the product.
