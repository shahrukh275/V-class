# Changelog

## 0.1.31

- **Measured**: a Go load tool (`services/gateway/cmd/loadtest`) opens real student streams and times every
  published snapshot: 100 viewers p50 1.06 ms, 1000 viewers p50 5.42 ms / p99 8.28 ms, 0 dropped. CI job
  `load` fails if a 100-viewer run drops one, and the docs stop implying a media load test exists.
- **A PDF page's words are selectable**, not only searchable: the import keeps each printed line's box and
  the board paints it as transparent text over the page picture (ADR-100 amendment).


## 0.1.30 — 2027-01-01
### Added
- **A book can be searched (ADR-100).** `pdfPageImages`, `docxPageImages` and `pptxPageImages` now hand back
  the text of every page they render through an optional `sink`, and `engine/book-text.ts` keeps that index
  in `localStorage` (512 KB cap, keyed by the book object id). `BookSearch` in the Book menu turns to the page
  a hit is on, so the class follows. The index is deliberately not part of `BookSpec` — it must never ride
  the snapshot to students — and a scanned book says it has no text layer instead of pretending.
- **A recorded class stays with the class (ADR-101).** The Rust server owns a per-room recording store:
  `POST /api/recordings/{room}` streams a WebM/MP4 upload to `<data>.recordings/` (teacher token, 512 MB per
  file, 40 per room), `GET` lists and streams it back to anyone with the room's share ticket, and `DELETE` is
  the teacher's. `RecordingPanel` gained **ক্লাসে রাখুন · keep in the class**, the student view shows
  **আগের ক্লাস · past classes**, and the gateway's `needsTeacher` gates writes only. `tokio-util` (MIT) joins
  the free list so downloads stream instead of filling memory.

## 0.1.29 — 2027-01-01
### Added
- **Offline symbolic calculus (ADR-099).** `engine/math/symbolic.ts` is an exact expression tree (BigInt
  rationals, Pratt parser) with `differentiate`, `integrate` and `latex`; `calculus.ts` falls back to it when
  the polynomial reader refuses, so products, quotients, chains, `e^u`, `ln u`, `sqrt u` and
  `sin/cos/tan u` are solved offline. A student device is told when a quiz opens.

## 0.1.28 — 2026-12-31
### Security
- **Password shares now use Argon2id.** New password shares store a PHC `$argon2id$…` hash (Argon2
  defaults: 19 MiB, 2 passes, 1 lane). A saved 64-hex scrypt hash still verifies, so old links keep
  working. `verify_password` picks the scheme by the stored prefix; the wrong-password path and the
  8-attempt window are unchanged. Rust tests cover the new hash and the legacy verifier; the free gate
  lists `argon2` (MIT OR Apache-2.0).

## 0.1.27 — 2026-12-30
### Verified
- **Windows install smoke passes.** `release-windows` run `52832052420` (commit `ef4190f`) silently
  installed `V-Class-Setup-x64.exe` on `windows-latest`, found the bundled server, web app, Python and
  SymPy sidecar, started the installed server, and read
  `{"ai":"offline engine","ok":true,"rooms":0,"share":"ticket","store":"unavailable","viewers":0}` from
  `/api/health`. The installer is still unsigned and no GUI browser window was opened.
- **Current Android APK installs.** `android` run `52863293216` built the debug APK from current `main`;
  it installed on an Android 34 x86_64 emulator and rendered the bilingual role screen. The host has no
  KVM, so software TCG raised a System UI ANR before the offline-class tap-through.
- **Installed Windows page renders.** `release-windows` run `52877380568` used headless Edge against
  the installed server and produced a 1280×800, 269,846-byte PNG; the artifact is uploaded as
  `windows-ui.png`. This is a render check, not an interactive desktop session.
- **Documentation links.** The three missing diagram files referenced by
  `VClass_Complete_Bangla_Requirements.md` now exist as SVG (`images/`), so the Markdown link check is clean.

## 0.1.26 — 2026-12-30
### Added
- **LAN raise-hand queue**: the Rust relay now serves `GET/POST/DELETE
  /api/classroom/{room}/hand`. A student writes with the room's share ticket; only the teacher token
  reads, lowers one hand or clears the room. The list is capped at 100 per room, names are trimmed and
  de-duplicated, and the LAN list is in memory. The web card selects the gateway or LAN endpoint after
  the health probe, so a LAN-only class has the same one-tap cue.

### Changed
- Test counts: web **893 / 75 files**, Go **57**, Rust **49**.

## 0.1.25 — 2026-12-30
### Added
- **Raise-hand queue** (`services/gateway/hands.go`, `crates/vclass-server/src/relay.rs`, `src/hands.ts`,
  `StudentHand`, `HandsPanel`, ADR-077): a student taps once to ask to speak; the teacher sees the
  self-declared name, lowers one hand or clears the room. The list needs the teacher token; the student
  write needs only the room link or LAN share ticket. It is capped at 100 hands per room, snapshots to
  `hands.json` with `--data` on the gateway, and the Rust LAN relay keeps the same card in memory.
- **Virtual-device check**: the rebuilt debug APK (package `dev.vclass.app`, version 1.5) installs on an
  Android 34 x86_64 emulator and opens on the bilingual role screen. The container has no KVM, so software
  TCG stalled before a full offline-class tap-through; that limitation is recorded, not hidden.

### Changed
- Documentation now reflects the shipped state: web **884 tests / 75 files**, Go **57**, Rust **49**,
  Python **57**; the Android README says the APK packs `assets/web` (6.3 MB) and can run the offline class
  itself; the database design records that the PostgreSQL schema was applied and tested, while the
  shipped classroom still uses SQLite; the AI pipeline records that no Bengali WER is measured.

## 0.1.24 — 2026-12-29
### Added
- **Class register** (`services/gateway/attendance.go`, `src/attendance.ts`, `AttendancePanel`,
  `StudentCheckIn`, ADR-062): the teacher opens the roll, each student checks in by name from the student
  view, the teacher flips present/absent or adds a name who never checked in, and the sheet downloads as
  CSV. A repeated name updates instead of adding a row; a check-in into a closed roll is refused with 409.
  The only public read is `{open, openedAt, present}` — names, marks and the CSV need the teacher token.
  With `--data` the register snapshots to `attendance.json` and survives a restart.
- **Mark sheet for a paper** (`scoreSheet`, `scoreSheetCsv` in `src/assessment.ts`): the teacher panel turns
  the answers it already polls into one row per student, best first, with `correct/total` and how many
  questions that student actually answered, and exports it as CSV.

### Fixed
- **The student check-in card was unreadable and misplaced**: it inherited the dark `.card` surface and sat
  in normal flow behind the "virtual teacher" badge, so the label and the button were dark on dark. It now
  sits top-right with its own light surface and contrast-checked text, and re-reads the roll when the tab
  becomes visible again (a background tab is throttled).

### Tests
- 760 web tests in 56 files (751 green locally; the 9 server-dependent cases skipped); 37 Go (8 register
  cases plus the `/status` privacy case), 43 Rust, 49 Python.

## 0.1.23 — 2026-12-29
### Added
- **Teacher look book** (`engine/look.ts`, ADR-061): five presets — Classic, Navy suit, Maroon, Teal,
  Charcoal — each a full palette plus a hair style. A top-bar chip and the spoken "শিক্ষকের রূপ বদলাও" /
  "teacher look change" walk the book; the look is saved with the class, honoured by the students' view and
  painted by both the SVG figure and the 3D rig from one table.
### Fixed
- **Unreadable mathematics on dark boards**: solved steps were written in a fixed navy and answers in a
  fixed dark green, so a blackboard lesson was nearly invisible. Ink now follows the surface (chalk on
  black/green/navy, navy on paper) and the answer green is a role, so older files written on paper also
  read on a dark board.

### Tests
- 749 web tests in 55 files (740 green locally; the 9 server-dependent cases skipped); 28 Go, 43 Rust,
  49 Python.

## 0.1.22 — 2026-12-27
### Added
- **Exact arithmetic helpers**: whole-number GCD/LCM and percentages (`25% of 80`, `80 এর 25%`,
  `80 এর 25 শতাংশ`) run in the offline engine; spoken `গসাগু`/`লসাগু`/`শতকরা` commands and panel
  buttons use them.
### Tests
- 537 web tests in 42 files; 49 Python.
## 0.1.21 — 2026-12-27
### Fixed
- **Command sync on a static host**: an SPA fallback that answers `/api/commands` with `index.html`
  and status 200 is now treated as “no classroom file here”, not as a JSON parse error. The browser
  book loads quietly.
### Tests
- 533 web tests in 42 files; 49 Python.
## 0.1.20 — 2026-12-27
### Added
- **PNG board export**: “Export PNG” rasterises the standalone board SVG at 2× (clamped 1–3), with
  editor chrome removed and a clear error if the browser cannot encode it.
### Tests
- 532 web tests in 42 files; 49 Python.
## 0.1.19 — 2026-12-27
### Added
- **Offline ASR route**: `POST /asr` accepts a 16 kHz WAV, calls an operator-installed whisper.cpp
  model, and returns text through the same validator as browser speech. `VoicePanel` records 8 s and
  shows a clear configuration error when no model exists. Rust proxies `/asr` for loopback only.
### Tests
- 531 web tests in 42 files; 49 Python.
## 0.1.18 — 2026-12-27

### Added
- **Both-sides algebra**: `MATH` add/subtract/multiply/divide/square operate on the last equation with a
  spoken operand; Bengali and English phrases map to one validated action and custom commands can use them.

### Tests
- 531 web tests in 41 files; 49 Python.

## 0.1.17 — 2026-12-27

### Added
- **Multi-page PDF import**: a PDF becomes one movable board picture per page (capped at 12), with a
  page-name label; the previous first-page-only path remains as a helper.
- **Text visemes**: `engine/visemes.ts` builds a deterministic Bengali/English mouth timeline; `SpeechCard`
  drives the shared avatar mouth while the browser/OS voice speaks. Approximate, not phoneme alignment.
- **Common Voice corpus builder**: `vclass_ai/corpus.py` writes a JSONL manifest and refuses to call a
  short corpus five hours; `benchmark.py` reports audio hours and `--require-hours` blocks a premature WER.
- **Offline ASR adapter**: `vclass_ai/asr.py` wraps whisper.cpp with explicit `AsrUnavailable` errors;
  no weights ship.

### Tests
- 531 web tests in 41 files; 49 Python tests (new corpus, ASR and hour-gate cases).

## 0.1.16 — 2026-12-27

### Added
- **Bundled Windows Python/SymPy**: the Windows portable zip and NSIS installer now carry an
  embeddable Python 3.12.10 + SymPy and `services/ai`; the Rust server prefers that interpreter.

### Tests
- Rust server test for bundled-interpreter selection; 43 Rust tests.

## 0.1.15 — 2026-12-27

### Added
- **LiveKit SFU client**: `engine/sfu.ts` fetches a gateway token, joins LiveKit, publishes local
  camera/mic and merges remote tracks per participant; `TeacherCamera`/`StudentVideo` fall back to the
  existing mesh when LiveKit is unavailable.
- **Explicit student camera grant**: a read-only student token stays `canPublish=false`; `publish=1`
  grants camera/mic without `roomAdmin` (teacher-only).
- **SFU token tests**: teacher credential, read-only student, camera student, 503/wrong-room fallback.

### Tests
- 512 web tests in 39 files; 28 Go gateway tests; 36 Python tests.

## 0.1.14 — 2026-12-27

### Added
- **TTS card**: browser/OS speech synthesis for the virtual teacher; no bundled neural voice.
- **ASR benchmark harness**: reproducible WER/CER scoring with strict manifest/hypothesis validation.
- **TURN + SFU foundation**: configurable TURN ICE servers, coturn/LiveKit compose files, and a
  gateway LiveKit token route that grants publish only to a teacher token.

### Tests
- 506 web tests in 37 files; 28 Go gateway tests; 36 Python tests.

## 0.1.13 — 2026-12-27

### Added
- **Server-enforced quiz/exam timer**: 0–360 minutes per paper, persisted in the gateway snapshot;
  answers after `expiresAt` get `409`; the student card counts down and disables submit at zero.

### Tests
- 503 web tests in 37 files; 25 Go gateway tests.

## 0.1.12 — 2026-12-27

### Added
- **First-page PDF import**: the picture button accepts a PDF (20 MB cap), renders page 1 through
  lazy-loaded PDF.js, and adds it as a normal board picture.
- **Print / PDF**: a print stylesheet hides the teacher controls and prints the board landscape, so the
  browser's “Save as PDF” is a usable board export.

### Dependencies
- `pdfjs-dist` 6.5.438 (Apache-2.0), lazy chunk; no paid service.

## 0.1.11 — 2026-12-27

### Added
- **Board pictures**: the teacher can import a local PNG/JPEG/WebP (2 MB cap, data URL only; remote URLs
  and SVG are refused) and the picture syncs, saves, restores and erases by “ছবিটা মুছে দাও”.
- **Board SVG export**: “Export SVG” downloads the visible board with editor handles stripped.
- `jsdom` is a dev-only test dependency (MIT) for the export test.

### Tests
- 501 web tests in 37 files.

## 0.1.10 — 2026-12-27

### Changed
- **The service worker is TypeScript**: `apps/web/sw/sw.ts` is compiled by `npm run build:sw` to the
  ignored `public/sw.js`; `dev`, `build` and `test` run that step first. The old hand-written
  `apps/web/public/sw.js` is deleted. The service-worker test now reads the TS source, and the free-only
  gate rejects a hand-written JavaScript product file under `apps`, `crates` or `services`.
- **Language audit**: no C++/Rust/Go/Python module was swapped. `Languages.md` already matches the tree
  (TypeScript UI, Rust local core/security, C++ native audio, Go distributed edge, Python AI sidecar);
  the measured swap candidates were rejected in `docs/03-architecture/decision-log.md` ADR-057.

## 0.1.9 — 2026-12-27

### Added
- **Per-user Windows installer** (`packaging/windows/vclass.nsi`): `V-Class-Setup-x64.exe` installs under
  `%LOCALAPPDATA%\V-Class`, creates Desktop/Start Menu shortcuts, registers an uninstaller, and preserves
  `%USERPROFILE%\.vclass` on uninstall. The Windows workflow builds it with NSIS alongside the portable zip.
- **Windows app-window launch**: `--app` now tries Edge/Chrome before falling back to the default browser.

### Changed
- `BUILD.md`, `INSTALLATION.md`, `README.md`, `KNOWN_LIMITATIONS.md` and `apps/desktop/README.md` describe
  the installer and its unsigned/not-launched status honestly.

## 0.1.8 — 2026-12-27

### Added
- **Gateway quiz/exam and class-feed snapshots**: `--data <dir>` / `VCLASS_GATEWAY_DATA` loads
  `assessment.json`, `feed.json` and `feed-files/` at startup and writes atomic snapshots after publish,
  answer, close, post and upload. A restart keeps the paper, answers, teacher posts, private inbox and
  uploaded PDF/image blobs; an empty flag keeps the in-memory default. Corrupt snapshots fail startup.
- **Go tests**: quiz publish → answer → reload → results → close → reload; feed post/upload → reload;
  corrupt-snapshot rejection. 23 gateway tests green.

### Changed
- Gateway README and limitations now document the opt-in local snapshot (one directory per gateway, not a
  shared multi-replica store).

## 0.1.7 — 2026-12-27

### Added
- **C++ native ADPCM audio relay** (ADR-054): `crates/vclass-server/cpp/audio_codec.cpp` compresses the
  teacher's PCM16 frames to 4-bit IMA ADPCM (~4× smaller) behind a tiny Rust FFI. The Rust relay validates
  the frame and only encodes when a student asks for `?codec=adpcm`; TypeScript decodes it and old links
  keep PCM. A failed encode falls back to PCM.
- **Tests**: 3 Rust codec tests (round-trip correlation >0.99, malformed frames, declared sample count) and
  a TypeScript decoder test; 497 web tests, 19 Go tests and 41 Rust tests pass.

### Changed
- `cc` is a build dependency on the reviewed free list; the C++ source is scanned by the free-only gate.

## 0.1.6 — 2026-12-27

### Changed
- **Language/scale review**: no blind language swap. TypeScript stays the browser UI/client, Rust the
  local server/store/security boundary, Go the internet gateway/shard router, Python the optional SymPy
  sidecar. C++ is browser-native WebRTC/Opus/MediaRecorder; a custom C++→WASM audio path remains rejected
  because it measured slower than TypeScript. The 100+/100,000/1,000,000 target needs an SFU/TURN tier,
  persistent stores, more gateway replicas and load tests, not a rewrite.
- **Stale docs corrected**: `README.md`, `ARCHITECTURE.md`, the language/stack matrix, system architecture,
  whiteboard design status, roadmap scaffold and the Bengali executive summary no longer claim
  `services/api`/`services/rt`, Next.js/Konva, a Node launcher or a classroom without video.

## 0.1.5 — 2026-12-27

### Added
- **Class materials and messages** (ADR-052): the teacher can send a message, link, PDF or image to the
  room; students see it in their class-messages card. Student messages, links and exam-paper photos go to
  a private inbox that needs the teacher token. Uploads are allow-listed by magic bytes, capped at 5 MB per
  file, 100 files / 64 MB per room and 256 MB total, and served with `nosniff` and `no-store`.
- **Exam camera gate**: an exam asks the student for a camera, disables submit until a video track is
  active, and sends `camera: true`; the gateway rejects an exam answer without it. The student card also
  asks the classroom media link to join so the teacher can see the camera. A modified client can still
  lie, so it is a classroom rule, not server-verified proctoring.
- **Local recording**: the teacher can record their own camera and microphone, or the screen/board with the
  microphone, with `MediaRecorder` and download a WebM. Student cameras are not recorded separately;
  nothing is uploaded.
- **Mute all**: one button mutes every student microphone and camera in the teacher camera panel.

### Verified
- 19 Go gateway tests, 496 web tests in 36 files, 38 Rust tests; `go vet`, `go test`, `tsc --noEmit`,
  `npm run build` pass. Live smoke: teacher message, public feed, private student link, private PDF/PNG
  download and the expected `401`.

## 0.1.4 — 2026-12-27

### Added
- **The microphone opens**: Electron now grants audio capture to the classroom page and refuses everything
  else, including the camera. A new panel shows the room's level, a speech light and an utterance count.
- Board: turn by handle, turn/colour/highlight/size/copy a whole selection, rubber-band selection.
- The teacher avatar stands at the board's full height with human proportions.
- Model-free voice activity detection; a free-model plan that states what this computer may run together.

## Unreleased

### Added
- **Sharded multi-room gateway** (ADR-051): a `routes.json` file maps teacher tokens to Rust shards, and
  student requests route by the `s_<shard>_` room prefix. Each Rust server runs with
  `VCLASS_ROOM_PREFIX`; old unprefixed rooms still load. Relay caps are configurable
  (`VCLASS_MAX_ROOMS` 4096, `VCLASS_MAX_VIEWERS` 1000). This is a Go expansion, not a Rust replacement.
- **Online classes through a Go gateway** (ADR-050): `services/gateway` terminates TLS, validates one or
  more teacher tokens, maps them to the Rust server's token, proxies HTTP + SSE to a loopback Rust server,
  and exposes `/api/gateway/health`. The Rust server remains the classroom core and offline runtime.
- **Two-way media**: the student's camera and microphone reach the teacher, the teacher's camera reaches the
  student, and `control` messages let the teacher mute a student's audio/video. The student can mute
  themselves; the teacher can mute their own camera and voice. Internet peers use a free STUN server; LAN
  peers stay host-only. No TURN/SFU is bundled.
- **Quizzes and exams** (`/api/gateway/assessment/*`): the teacher publishes an MCQ paper, students answer
  by name, and the teacher sees a live report. Answers are omitted from the student read; papers are
  in-memory, link-scoped and cleared on restart.
- **Several teacher tokens** can write, share and publish a quiz in one room. The gateway uses one Rust
  publisher id, so the last board snapshot wins; one teacher should run the student-media link at a time.

### Changed
- **The gateway now routes many Rust shards.** The single-upstream flags still work; a route file adds
  teacher-token→shard mapping and room-prefix routing. The browser sends `?room=` on share info/open so a
  student can reach the shard before a ticket exists. Quizzes are still in memory.
- **No blind language swap.** A full audit against `Languages.md` kept TypeScript for the browser UI, Rust
  for the local server/store/security boundary, and Python for the SymPy sidecar. C++ needs a native/WASM
  audio/video boundary with a benchmark; Go now has a real remote gateway.
  The audit and its entry criteria are in `docs/03-architecture/language-boundaries.md` (ADR-049). The old
  Node/Electron code was already deleted in ADR-048. Go now ships as the online gateway (ADR-050); no
  custom C++ hot path ships because the browser's WebRTC/Opus stack is already native C++.
- **The desktop runtime is Rust.** `crates/vclass-server` replaces the Node launcher and Electron shell:
  one binary serves the app, the SSE board/audio relay, WebRTC signalling, share tickets, saved classes,
  the hardware report and the loopback-only AI proxy. The Node modules, Electron shell and their 103 tests
  were deleted; the free-only gate covers the new crate.
- **Windows release is a portable zip** (`vclass-server.exe` + `apps/web/dist`), not an NSIS installer.
  There is no Tauri bundle yet; the release notes and docs say so.

### Added
- **The teacher's camera reaches the class** (ADR-046): one-way WebRTC video from the teacher's camera to
  each student, with student offers, teacher answers and ICE over the existing LAN relay (`/rtc`). Peers use
  host candidates only — no STUN, TURN, SFU or paid media service — and the microphone keeps its PCM path.
  Signalling is token/ticket checked, bounded and rate-limited; the mailbox clears when sharing ends.
- **Free-only gate** (ADR-047): `scripts/check-free.mjs` and a CI job fail the build if a runtime, dev,
  Python or Rust dependency is not on a reviewed free list, or if shipped code mentions a paid service host
  or provider credential. The audit found no paid dependency in the shipped code.

### Fixed
- The Rust relay accepts the publisher's raw snapshot again; it had required a `{seq, state}` wrapper, so
  every publish was rejected and a student never left "waiting for the teacher".
- Server share links carry the relay origin (`relay=`), so a student on another device subscribes without a
  pre-existing `localStorage` relay config.
- Teacher and student panels say "server" instead of "launcher" now that `vclass-server` is the runtime.
- Browser speech recognition now restarts after the browser ends a continuous session, and an explicit
  stop cancels any pending restart.
- Copy and paste now respect the hardware profile's board-object budget and report when the board is full.
- Teachers can switch between whiteboard and blackboard themes; the chosen theme follows the student view and saved lessons.

### Added
- **The arm follows the lesson** (ADR-044): the 3D teacher's writing/pointing arm aims at the last text or
  equation line (or the pointed object) with a planar two-bone solve, uses the near-side arm, and carries the
  marker in that hand. It aims rather than reaches; no wrist or full-body IK.
- **A real number line**: `সংখ্যারেখা আঁকো` / `draw a number line` now draws an axis with ticks and numerals
  from -5 to 5 instead of a plain line.
- **Group, lock and stack** (ADR-045): select two or more objects to group them into one diagram that moves
  and selects together (clamped by its bounding box); lock an object against drags, resizes and turns; bring a
  selection to the front or send it to the back. Each is one undo step and persists in saved lessons.
- **Real-teacher audio to students**: when the teacher's microphone is on and a LAN relay is configured,
  the teacher's voice is downsampled to 16 kHz PCM16 and fanned out over the same SSE stream as the board;
  the student view has a one-tap "hear the teacher" control (ADR-041).
- **The virtual teacher is silent**: automatic browser speech synthesis was removed, so the only voice in
  the class is the real teacher's. No bundled TTS; the avatar's mouth follows the relayed voice by an energy
  envelope (ADR-042).
- **The mouth follows the real voice**: `engine/lipsync.ts` maps each frame's RMS to a smoothed mouth
  openness (attack faster than release); the teacher's microphone and the student's decoded frames push it,
  so the silent figure mimes the teacher the student hears. A CSS blink replaces the old canned mouth loop.
- **A free 3D teacher, on by default where WebGL2 exists** (ADR-043): `engine/rig3d.ts` is a pure ten-joint rig and
  `avatar3d/scene3d.ts` builds a low-poly humanoid from Three.js primitives — no downloaded mesh or character
  licence. Three.js loads lazily behind the teacher's `3D avatar` toggle (opt-out); without WebGL2, or if the context
  is lost, the SVG figure stays. The avatar stands on the board's floor at 80% of its height, so the head is
  no longer clipped. 30 fps, DPR ≤ 2, no shadows, paused when hidden, disposed on unmount.
- **Audio is bounded**: `/api/classroom/<room>/audio` refuses an oversized frame with `413` and a flooding
  publisher with `429` before parsing, so one token holder cannot amplify arbitrary data to every student.
- **Align and distribute a selection**: with two or more board objects selected, line them up on the left,
  centre, right, top, middle or bottom of their own bounding box; with three or more, spread even gaps across
  or down. One undo takes a whole alignment back (ADR-040).
- **Browser speech bridge**: when a host exposes Web Speech Recognition, final Bengali/English transcripts
  now enter the classroom command path. It may use the browser provider/network; no offline ASR model ships.
- **Browser speech output**: teacher explanations use `speechSynthesis` when available, with a pose-driven
  2D mouth animation. No offline voice model or waveform-synchronized lip-sync is bundled.
- **Share recovery across launcher restarts**: session definitions are stored in a mode-restricted JSON
  sidecar next to the classroom database. Active streams and old tickets still expire on restart; unexpired
  links can issue a fresh ticket.

### Fixed
- **v0.1.0 crashed on launch on a real Windows machine**: `readiness.mjs` was imported by the shell but
  not copied into the installer. It is packaged now, and a test reads the entry points' imports and
  insists the package lists name them — the guard fails on the exact shipped file list.
- **A crash now leaves evidence**: `logs/vclass-<date>.log` holds the server's output and every stack,
  the dialogs name the file, and the Class menu opens it.
- **The SQLite store was never in the installer either.** The packager looked in
  `crates/vclass-core/target/`, but this repository is a cargo workspace, so the binary lands in
  `target/release/`. Every build until v0.1.1 shipped without it, which is why classes fell back to
  IndexedDB. The path is fixed and pinned by a test; the Windows job now refuses to write an installer
  whose resources are incomplete.

### Added
- **Free-model planner**: the app now states which free speech models may be resident together on this
  computer (8 GB → small, 16 GB → medium, 32 GB+ → large), inside a memory budget that leaves room for
  Windows, plus the order to release them under pressure.
- **Model-free voice activity detection**: energy and zero-crossing frames with a minimum speech length,
  a pause hangover and an open-microphone ceiling — the front of the offline voice pipeline.
- **Rotate handle**: select one object and drag the knob above it to turn it by hand; the whole drag is a
  single undo step.
- **The virtual teacher is drawn at the board's full height** with human proportions (7.5 heads, shoulders,
  elbows and knees where a body has them) instead of a 150×300 doll.
- **Rubber-band selection**: drag on empty board to select every object the rectangle touches.
- **Select several objects with shift-click** and turn, colour, highlight, resize the text of or copy the
  whole selection at once — one undo step per gesture.
- **Turn, copy and colour a board object**: ±15° and 90° rotation, copy with Ctrl+D, copy/paste with
  Ctrl+C/Ctrl+V (each paste steps away from the last), five ink colours and a highlight toggle, all one
  undo step each.
- **A model table for this computer**: candidate speech/AI models with estimated size and memory, Bengali
  quality, licence and a verdict ("fits", "licence blocks it", "too large"). No pack ships yet and
  nothing is downloaded; the panel says exactly that.
- **A class can be filed under its subject, level and chapter**, and the lesson library searches those
  fields as well as the name. Schema 3 migrates an existing classroom file in place.
- **Move and resize a board object with the pointer.** Drag an object to move it, drag the blue corner
  handle to resize it; each drag is one undo step, a move cannot leave the board and a resize cannot go
  below 40×24.
- **Lesson library.** Save a class under the teacher's own name (Bengali or English), see every saved
  lesson with its time, search the list, open it, or delete it.
- **The board paints only the visible window** (ADR-029): a long board no longer renders the lines
  scrolled past.
- **A real application icon** (`assets/icon.svg` is the source): a classroom board with the V, the
  amber assistant mark and the room's teal. `scripts/make-icons.py` renders every size the app needs —
  window icon, `favicon.ico`, PWA icons including a maskable one, and a multi-resolution
  `assets/icon.ico` for the installer, which now uses it instead of a PNG electron-builder had to
  convert.
- **Pre-flight check in the desktop shell.** Before the window opens, V-Class verifies that the lesson
  folder is writable and that about 1 GB is free; a failure stops startup with text stating that
  nothing was changed. A probe that cannot run is "not measured", never a blocker. Missing maths/speech
  engines are listed as optional, with what still works without them.
- **First-run note** naming the folder where classes are saved, shown once, so a backup is possible
  before it is needed.
- **Profile-aware rendering.** The hardware profile is published on the document (`data-profile`) and
  the `low` profile drops the stage shadow, the avatar drop shadow, the panel blur and the long avatar
  transitions. No launcher means `unknown` and the full look.
- **Windows installer pipeline.** Electron 33 shell (`apps/desktop/electron`) that runs the existing
  classroom server on Electron's bundled Node and loads it in a sandboxed window; `electron-builder` NSIS
  target; `release-windows.yml` builds and uploads `V-Class-Setup-<version>-x64.exe`.
- **Hardware profiles** (`low`, `balanced`, `high`, `advanced`) with enforceable budgets, reported by
  `node install.mjs --check`, `GET /api/system` and the teacher's **This computer** card.
- **Launcher installer** (`install.mjs`): `.desktop` + `vclass` (Linux), `V-Class.app` (macOS),
  `vclass.cmd` + Start-menu shortcut (Windows), with `--check` and `--uninstall`.
- **Browser app window** (`--app=`) so the launcher opens without tabs or an address bar.
- The documents a product needs to stay honest: `INSTALLATION.md`, `BUILD.md`, `KNOWN_LIMITATIONS.md`,
  `TESTING.md`, `SECURITY.md`, `THIRD_PARTY_LICENSES.md`, `ARCHITECTURE.md`, this file.

### Added
- **The board budget is enforced, not just reported.** `Classroom.setObjectLimit()` applies the
  hardware profile's `boardObjects`; every write path refuses past it with a bilingual message in the
  activity log, erasing gives the room back, and maths stops before overflowing. No launcher means no
  limit.

### Verified
- Windows installer, built from `main` on every push: run `52094670976` (commit `dbe058d`),
  `V-Class-Setup-0.1.0-x64.exe`, 83,250,631 bytes (79.4 MiB). Not yet launched on Windows by this project.

### Fixed
- **Windows CI found a real bug:** the service-worker test asserted against CRLF text and failed on a
  Windows checkout. The test now normalises newlines, and `.gitattributes` pins LF.
- `HOME` mishandling while testing hid the git identity and pip's user site; recorded in `AGENTS.md`.

## 0.1.0 — classroom milestones 1–17

Share sessions the teacher can revoke, password/expiry gating, ticket-based viewer auth, LAN relay over SSE,
teacher-defined voice commands with a versioned book, plots by voice, lesson replay, autosave and restore, an
optional SymPy service, and an offline-first PWA with a bundled Bengali font.
