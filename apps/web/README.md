# `apps/web` — the working V-Class classroom

One browser application, two views; the Rust server and Go gateway are optional:

- **Teacher view** (`/`) — speech box, full-window board with top tools and a Windows 11-style bottom taskbar, maths, a PDF/DOCX/PPTX book, sessions.
- **Student view** (`/?view=student`) — the same stage, no controls, no cursor, mirrors the teacher live.

Everything runs locally: bundled Bengali font, no CDN, no API key. A second window on the same machine
receives the board through `BroadcastChannel`; sessions persist to IndexedDB. With the Rust server, a second
device joins over the LAN; with the Go gateway, a class can run across the internet.

```bash
npm install
npm run dev        # http://localhost:12000
npm test         # 1216 unit tests, 118 files (engine, intent, maths, science, board, smart-board tools, selection, offline gate, sync, replay, relay revision, lipsync, visemes, rig3d, rtc, assessment, room feed)
npm run build      # production build + offline shell (service worker)
npm run preview    # serve the build
```

## What is actually implemented

| Capability | State | Where |
|---|---|---|
| Bengali / English / mixed utterance parsing | works, unit-tested | `src/engine/intent.ts` |
| Dictation (write what the teacher says) | works | `Classroom.say` → `dictate()` |
| Dictation of equations, Bengali digits (`x^2 + ৫x + ৬ = 0`) | works | `src/engine/math/parser.ts` |
| Command mode (start / pause / resume / finish, erase line, erase by label, undo / redo, move, language switch) | works | `src/engine/intent.ts` |
| Demonstration mode (solve / simplify / expand / factor / evaluate / mean / median / mode / GCD / LCM / percentage) | works for linear + quadratic equations, polynomial expressions, whole-number GCD/LCM and `25% of 80` | `src/engine/math/solver.ts` |
| Calculus | exact derivative/integral of a polynomial, a product, a quotient, a chain, `e^u`, `ln u`, `sqrt u`, `sin/cos/tan u`, `arctan`, `arcsin` and `sin²/cos²` in bn/en/mixed; limits (including the 0/0 forms by expansion), Maclaurin series, and the inverse-function integrals `1/(a²+u²)`, `1/√(a²−u²)`, `1/(u²−a²)` plus `sec u tan u`/`csc u cot u`; general `a^x` and an integral outside that table still need the optional SymPy sidecar | `src/engine/math/calculus.ts`, `src/engine/math/symbolic.ts`, `intent.ts` |
| Class 9 science pack: physics + general/higher-maths formulas, chemical balancing, molar mass, glossary | deterministic and offline; 28 formula entries (physics incl. momentum, heat, lens; maths; moles; molarity) each solved for every symbol with units; single-balance integer chemistry; M = Σ(count × atomic weight); ~130-entry bilingual glossary across all seven subjects; works by typing or any voice transcript in bn / en / mixed | `src/engine/science.ts`, `intent.ts`, `classroom.ts` |
| Python second opinion for balancing / molar mass | optional: the local service exposes `/science` (behind the Rust proxy's explicit allow-list); the offline TypeScript table stays primary | `services/ai/vclass_ai/science.py`, `crates/vclass-server/src/ai.rs`, `src/engine/ai-client.ts` |
| Higher/General Mathematics calculators: trigonometry, logarithms, AP/GP, nPr/nCr, probability | deterministic and offline; `sin 30`, `log base 2 of 8`, `সমান্তর ধারার ১০তম পদ a=2 d=3`, `ncr 5 2`, `সম্ভাবনা ৩ ১০`; a non-standard angle or a non-integer logarithm is refused or shown as an approximation | `src/engine/higher.ts`, `science.ts` |
| Chemistry numerics: gas law (PV = nRT) and percentage composition | deterministic and offline; `gas law P=1atm V=24.9L n=1`, `T=27C`, `percentage of O in H2O`, `H2O তে H এর শতকরা পরিমাণ`; converts Pa/kPa/atm/mmHg, m³/L/mL and K/°C, and reports SI plus atm/L/°C; two or four gas values are refused | `src/engine/science.ts` |
| NCTB-style written answer on the board | every solution is written as a student fills the answer script: প্রশ্ন/Question → আমরা জানি,/We know, → the formula → its rearranged form → `=` substitution lines → every arithmetic step → উত্তর/Answer → the sentence `f-এর মান …`, in the class language; repeated commands do not write a second script | `src/engine/classroom.ts` (`writeOutcome`) |
| School blackboard look by default | deep-green board, chalk-white ink, chalk dust and a wooden frame; `সাদা বোর্ড`/`whiteboard` and `কালো বোর্ড`/`blackboard` switch it | `src/components/BoardLayer.tsx`, `classroom.ts` |
| Mixed-language spoken maths | `one by f equals one by v plus one by c` / `এক বাই এফ সমান এক বাই ভি যোগ এক বাই সি` → `1/f = 1/v + 1/c`; `a square minus five a plus six` → `a^2-5a+6`; `by` = fraction, `into` = product, letter names in bn/en | `src/engine/spoken.ts` |
| The student board prints book mathematics | KaTeX display mode: stacked fractions, never LaTeX source; the activity list shows the spoken line | `src/components/BoardLayer.tsx` |
| A dictation verb is not content | `লিখো আমরা জানি` writes `আমরা জানি`; `write a square minus five a plus six` writes the maths, never the verb | `src/engine/intent.ts` |
| Dictated maths is written as maths | `1/f = 1/v + 1/c`, `f = v*c/(v+c)`, `= 2*3/(2+3)`, `= 6/5` each become an equation line (fractions, products, leading `=`); prose stays text | `src/engine/math/dictate.ts`, `classroom.ts` |
| One line at a time (teacher-paced) | `ধাপে ধাপে লিখো` / `step by step` turns it on: only the first line is written and the rest wait; `পরের লাইন` / `next line` writes one more; `সব লিখো` / `write it all` flushes the rest | `src/engine/classroom.ts` (`STEP_MODE`, `NEXT_LINE`) |
| Factorisation written like the textbook | দেওয়া আছে/Given, the expression, the middle-term rule (b = r₁ + r₂, c = r₁r₂), the split (larger coefficient first), the grouping, the factors, the roots, then the sentence উত্তর a এর নির্ণেয় মান 2, 3 / Answer: a = 2, 3 | `src/engine/math/solver.ts`, `src/engine/classroom.ts` |
| English/Bangla sentence transformation: voice, narration, বাচ্য, উক্তি | curated exact-match table (`change the voice: He writes a letter.`, `আমি ভাত খাই। এর বাচ্য পরিবর্তন`); an unseen sentence is refused, not transformed | `src/engine/transform.ts`, `science.ts` |
| English/Bangla grammar tasks: synonym, antonym, degree, সন্ধি, সমাস | table-backed and offline; bn / en / mixed phrasing (`synonym of happy`, `happy এর সমার্থক শব্দ`, `happy এর synonym কী`); an unknown word is refused; general sentence transformation is **not** attempted (a curated voice/narration table is separate) | `src/engine/grammar.ts`, `science.ts` |
| Simultaneous equations in two unknowns, answered and checked | works, exact, verified in a live window | `src/engine/math/system.ts` |
| Drawing a shape by voice | works (`"একটা বৃত্ত আঁকো"`) | `Classroom.draw` |
| Lesson replay: scrub back through the class, then return to live | works (300-frame tape) | `src/engine/replay.ts` |
| Share link + QR, public / password / time-limited | server shares are revocable; a portable link cannot be recalled once copied | `src/share.ts` |
| Students on the same Wi-Fi through a relay | works, verified against a second host | `src/relay.ts`, `crates/vclass-server/src/relay.rs` |
| Students across the internet through the Go gateway | works on loopback; gateway shards rooms by prefix; TURN is configurable (`VITE_TURN_*`), coturn relayed a loopback test with a minted HMAC credential (20/20 packets, 0 lost), LiveKit started and the token route was smoke-tested; no public coturn, browser LiveKit join or load test ran | `services/gateway`, `src/relay.ts`, `src/engine/sfu.ts`, `deploy/media` |
| Present a screen (Zoom, Meet, a WhatsApp window, slides) to the class | works in a Chromium-family browser: `getDisplayMedia` publishes over the camera's peer link; the student stage shows it full width, even when the silicon teacher is hidden; the window's own audio is not captured and the Android WebView cannot capture | `TeacherCamera` (`present screen`), `Classroom.setPresenting`, `StudentVideo` |
| A written page of 50–100 lines, fitted to one screen | works: up to four columns at the largest font ≥ 18 px, reading order kept, one undo step; the teacher's own spacing is replaced by the page grid | `src/engine/fit.ts`, `Classroom.fitBoard`, `Board.reflowText` |
| "What works on this device?" probe page (`?view=device`) | works: every row is a live feature test in the page — WebRTC, camera, mic, screen share, spinner of speech API, storage, WebGL2, wake lock — with a bilingual "what you lose" line; the APK's first screen opens it | `src/engine/device.ts`, `views/DeviceView.tsx` |
| Touch-screen writing: chalk, duster, notes anywhere on the board, a finger moves a line, the duster rubs it out | pointer events on `.board-svg` with `touch-action: none`; a touch drag fires `pointerleave` while the finger is down, so the gesture owns its pointer and ends only on `pointerup`/`pointercancel`; a touch-first device opens on the chalk; every object has an invisible grab box so a thin line can be moved. Verified by emulating a phone (`Input.dispatchTouchEvent`) in Chromium — a finger stroke, a stroke over an existing line, a 90×72 px drag and a duster pass all landed, and a student page went 8 → 9 objects; **not** verified on a real phone, pen or Windows touchscreen | `BoardLayer`, `engine/device.ts`, `tests/board-touch.test.ts` |
| Move a block of lines, or one line out of a paragraph | a rubber band selects every object it touches (touching only part of a paragraph splits it into lines first, one undo step, and picks only the lines it covers); dragging any member moves the whole block (bounding-box clamped, a locked member refuses) in one undo step; the arrows or the ObjectTools arrows nudge it; dragging a painted line of an unselected prose block detaches that line and moves it alone (a selected block drags whole); **ভাঙো · Split lines** turns the paragraph into one object per line so any subset can be picked; verified with a finger in a 390×844 phone emulation (`Input.dispatchTouchEvent`) | `Board.moveMany`/`splitLine`/`splitText`, `Classroom.moveObject`/`selectLine`/`nudgeSelection`, `BoardLayer`, `tests/board-selection-move.test.ts`, `board-lines.test.ts`, `board-line-drag.test.ts` |
| A board toolbar for shapes, conics and tables; a page that scrolls; "write here" | buttons for line, arrow, number line, square, rectangle, circle, triangle, parabola, hyperbola, ellipse and table; the wheel and ↑/↓ scroll the written page; **এখানে লিখব · Write here** puts the next dictated block at a tapped point; new blocks are placed below existing content and left of the teacher; a table is one movable/rotatable block; exact solve happens in `engine/geometry.ts`, never in the renderer | `components/BoardToolbar.tsx`, `engine/board.ts` (`scrollTo`/`nextBottom`), `engine/geometry.ts`, `tests/board-geometry-viewport.test.ts` |
| The offline copy opens only with the teacher's password | the packed copy (`vclass.local`), a static build with no classroom server, the Vite dev server, and `?offline=1` show a password screen; only a PBKDF2-SHA-256 salt/round-count/digest is in the shipped bundle, one correct entry opens this installation for 30 days (`localStorage` deadline), wrong passwords open nothing and five misses start a 30-second pause that doubles to 15 minutes, the Lesson menu can lock immediately, and uninstalling asks again; the password is not written in any `.md`/`.txt` file or the shipped source, and the tests use a disposable passphrase instead of the real one | `src/engine/offline-lock.ts`, `src/views/TeacherEntry.tsx`, `src/components/OfflineLock.tsx`, `tests/offline-lock.test.ts`, `offline-gate.test.ts` |
| Two-way media: student camera/mic to teacher, teacher camera to student, teacher mute controls | LiveKit SFU first, browser mesh fallback; unit tests and token smoke test pass, no two-device camera run | `src/engine/sfu.ts`, `src/engine/rtc.ts`, `TeacherCamera`, `StudentVideo` |
| Online quiz/exam: teacher publishes, student answers, teacher sees a live report | works through the Go gateway **and the local Rust server**; optional server-enforced timer with student countdown; link-scoped, in-memory by default, opt-in snapshots with `--data` (`assessment.json` on the gateway, `<data>.assessment.json` locally) | `src/assessment.ts`, `AssessmentPanel`, `StudentQuiz`, `services/gateway/assessment.go`, `crates/vclass-server/src/local_assessment.rs` |
| Spotlight one part of the board | `Classroom.spotlight` `{x,y,r}` rides in the snapshot; `Stage` paints a dimming mask and a lit circle, so the teacher and every student see the same area; the dock has On/Off and X/Y/R sliders | `Classroom.setSpotlight`, `Stage`, `BoardDock` |
| Pick a student at random | the dock's **বাছাই · Pick** menu stores a name list in `localStorage` and draws one name; nothing is uploaded | `BoardDock` |
| Homework: teacher sets work, students hand in typed answers, teacher ticks a paper, CSV download | works through the Go gateway **and the local Rust server** (no gateway on a LAN); typed text only, a second answer from one name replaces the first, a closed or past-due assignment is not offered, and no score is stored | `src/homework.ts`, `HomeworkPanel`, `StudentHomework`, `services/gateway/assignments.go`, `crates/vclass-server/src/local_homework.rs` |
| Class register: teacher opens the roll, students check in by name, teacher corrects it, CSV download | works on loopback; a name is self-declared and the room link is the only credential, so it is a roll call, not identity; the public `/status` read carries counts, never names | `src/attendance.ts`, `AttendancePanel`, `StudentCheckIn`, `services/gateway/attendance.go` |
| Mark sheet for a quiz: one row per student, best first, CSV export | works from the results the quiz API already returns; `answered` is counted because a paper can be partial | `scoreSheet`/`scoreSheetCsv` in `src/assessment.ts`, `AssessmentPanel` |
| Class messages, links and PDF/image delivery | works through the Go gateway **and the local Rust server** (no gateway needed on a LAN); teacher posts public to the room, uploads are magic-byte checked at 5 MB/file, and `--data` snapshots the local copy to `<data>.feed/` | `src/roomfeed.ts`, `ClassFeed`, `StudentFeed`, `services/gateway/feed.go`, `crates/vclass-server/src/local_feed.rs` |
| Raise-hand queue: a student taps once, the teacher sees who is waiting and lowers one or all | works through the online gateway and the Rust LAN relay; a name is self-declared and the room link is the only student credential, so it is a classroom cue, not identity; the waiting list needs the teacher token; `hands.json` survives a gateway restart with `--data`, while the LAN list is in memory | `src/hands.ts`, `StudentHand`, `HandsPanel`, `services/gateway/hands.go`, `crates/vclass-server/src/relay.rs` |
| Private student messages/links and exam-paper photos | works on loopback; teacher token required to read; on the LAN server the student write needs the room's share ticket | `StudentFeed`, `services/gateway/feed.go`, `crates/vclass-server/src/local_feed.rs` |
| Exam camera gate | UI gate plus `camera: true`; submit stays disabled until a video track is active; the classroom media link auto-joins so the teacher can see it; the local server refuses an exam answer without the flag | `StudentQuiz`, `StudentVideo`, `services/gateway/assessment.go`, `crates/vclass-server/src/local_assessment.rs` |
| Teacher local recording (camera+mic or screen+mic) | works where `MediaRecorder` exists; downloads a WebM; student video is not recorded separately | `RecordingPanel` |
| Virtual teacher voice | browser/OS speech synthesis through `SpeechCard`; the mouth follows an approximate text viseme timeline; no bundled neural voice and no measured lip-sync | `SpeechCard`, `engine/speech.ts`, `engine/visemes.ts` |
| Selective erase of one named object | works (`"ABC মুছে দাও"`) | `Board.findByLabel` |
| Undo / redo over object snapshots | works | `src/engine/board.ts` |
| Align a selection (6 edges/centres) and distribute even gaps (3+) | works, one undo step | `Board.align`, `Board.distribute`, `ObjectTools` |
| Sliding writing surface (a full board scrolls, never overwrites) | works | `Board.reveal` |
| Object model: id, version, z-order, label, geometry | works | `src/engine/board.ts` |
| Local picture import (PNG/JPEG/WebP/SVG data URL, 2 MB cap) | works; remote URLs are refused, and an SVG is checked for scripts, handlers and outside links before it is re-encoded (ADR-126) | `Classroom.addImage`, `svg-fill.ts`, `BoardLayer` |
| PDF/PPTX book on the board | import **বই · PDF/PPTX**: PDF pages render through lazy PDF.js; PPTX pages render with a dependency-free ZIP/OPC reader (text + PNG/JPEG/WebP, up to 24 pages). The book is one movable block, turns pages, auto-advances every 5 s, and docks left/right/top/bottom or free. Writing always lands on the opposite side. Limits: 3.5 MB/page, 14 MB total; PPTX is an outline renderer (no SmartArt/charts/video/transitions) | `src/pdf-import.ts`, `src/pptx-import.ts`, `Board.writingSpot`, `BookBody`, `BookDock`, `tests/book.test.ts`, `tests/pptx-import.test.ts` |
| Offline ASR (optional) | `VoicePanel` records 8 s of 16 kHz WAV and posts to the local AI service; needs an installed whisper.cpp model (`VCLASS_ASR_MODEL`), no model is bundled | `engine/offline-asr.ts`, `VoicePanel` |
| One full-page teacher board | classified menu above (history, tools, geometry, writing, write-here, board, book), dock below (page range, scroll thumb, full screen, minimize, selection tools when a block is selected), minimap rail with object marks; header only class/lesson/language/student/panels. No duplicate tool, undo, theme or full-screen control elsewhere | `BoardToolbar.tsx`, `BoardDock.tsx`, `BoardNavigator.tsx`, `TeacherView.tsx`, `styles.css` |
| Print / PDF | works; print CSS hides the teacher controls | `TeacherView`, `styles.css` |
| Export the visible board as SVG or PNG | works; editor handles are stripped; PNG is 2× and clamped | `src/board-export.ts` |
| Drawn virtual teacher | **removed from every view** (ADR-082); only a real `TeacherLive` camera can appear. `AvatarLayer`/`Avatar3D` remain unused code for old data | — |
| Students hear the real teacher over the LAN relay | works when the teacher's mic is on and a relay is configured; PCM16 by default, C++ ADPCM when the student asks for `?codec=adpcm`, no WebRTC | `src/engine/audio.ts`, `VoicePanel`, `StudentAudio`, `crates/vclass-server/src/relay.rs` |
| Student window keeps up with the teacher | works, verified in two real windows | `src/sync.ts` |
| Save / restore a class, back up every saved lesson in one JSON file, plus automatic crash recovery after a reload | works (SQLite through vclass-server; IndexedDB without it) | `src/persist.ts`, `src/session-store.ts`, `TeacherView`, `tests/backup.test.ts` |
| Offline shell (installable, works with no network after first load) | production build only | `sw/sw.ts` compiled to `public/sw.js`, `public/manifest.webmanifest` |
| Bengali glyph rendering offline | works | `src/assets/fonts/*.woff2` + `--bn-font` |

## What is deliberately not here yet

Read this before trusting a demo.

1. **No accounts.** Teacher authority is a token boundary: the Rust server checks a publish token and the
   Go gateway maps teacher tokens to a Rust shard, but there are no user accounts or per-classroom permissions. The
   quiz answer endpoint and the register are link-scoped and names are self-declared, so neither is
   proctoring or a gradebook. A register sheet and a marks CSV can be downloaded, but there is no
   per-student account behind either. Server-side
   identity remains Phase 2 work (`docs/03-architecture/`).
2. **No speaker verification.** The microphone path uses the browser's own speech recognition, so
   "only the teacher can command the class" is not enforced by audio identity.
2a. **A presented screen is not a recording, and phones cannot present.** `present screen` sends the
   browser's screen capture to the class over the teacher's peer connection; the window's audio is not
   captured, nothing is stored, and Android's `WebView` has no `getDisplayMedia` — a phone joins a
   presentation, a laptop gives it. See ADR-074.
2b. **The fitted page is a layout.** `এক পাতায় · Fit all` (or **সব দেখাও**) re-lays the written lines into
   up to four columns; undo restores the teacher's own arrangement. Below 18 px it stops shrinking and the
   board scrolls. See ADR-075.
2c. **The offline password is a teacher lock, not encryption.** `engine/offline-lock.ts` holds a
   PBKDF2-SHA-256 salt, round count and digest, not the password; five wrong entries start a 30-second
   pause that doubles to 15 minutes. The digest still ships in the bundle, so anyone who can edit the page
   can bypass the gate. It keeps a student out of the packed APK copy and slows a scripted guess, not a
   determined attacker.
3. **Speech recognition is not self-hosted.** `🎙 Mic` calls the browser Speech API (Chrome's is
   cloud-backed, so it needs a network). Offline, the teacher types into the same box; the intent and
   board paths are identical. A local Whisper/IndicConformer bridge is the next infrastructure step
   (`docs/03-architecture/ai-pipeline.md`).
4. **No neural TTS ships.** Automatic speech synthesis was removed (ADR-041); the class hears the real
   teacher's microphone. A teacher can type a sentence into `SpeechCard`, which uses the browser/OS voice
   and drives approximate text visemes. No bundled Bengali TTS model ships. The relayed voice still drives
   the mouth through an energy envelope (ADR-042: RMS → smoothed
   openness), so the silent figure mimes the teacher the student hears; there are no phoneme visemes and no
   on-device measurement. The arm now aims at the line just written or the pointed object with a planar
   two-bone solve and puts the marker in that hand (ADR-044); it does not reach a distant line and has no
   wrist or full-body IK.
5. **Live media tries a LiveKit SFU, then falls back to the browser mesh.** Two windows on one machine
   share state through `BroadcastChannel` (board only, no voice). The relay carries the teacher's
   microphone as base64 PCM16 (or C++ ADPCM, ~4× smaller, when the student asks for it) in
   `event: audio` frames over the same SSE stream as the board. `engine/sfu.ts` fetches a gateway token,
   joins LiveKit, publishes camera/mic and merges remote tracks per participant; if the gateway has no
   LiveKit it keeps the mesh. The teacher can mute either student track and their own camera/voice.
   LAN peers use host candidates; a non-private gateway adds STUN and optional `VITE_TURN_*`. coturn now
   relays on loopback with a short-lived HMAC credential, but no public coturn or 100-student load test exists,
   so a strict NAT can still fail. The teacher can record
   their own camera/microphone locally with `MediaRecorder`; student video is not recorded. Camera/microphone capture needs a secure context (localhost or HTTPS).
6. **The maths engine is our own exact-rational implementation, not SymPy.** It is deterministic and
   unit-tested, but it covers polynomials, linear and quadratic equations, and pairs of linear
   equations in two unknowns (determinant method, answer substituted back into both equations before
   it is written), three-unknown systems (exact elimination, substituted back into all three), cubics
   with a rational root (synthetic division + exact quadratic factor), 2×2/3×3 determinant and inverse,
   and both-sides add/subtract/multiply/divide/square with an exact operand. No trigonometry,
   inequalities, calculus, or a cubic whose roots the substitution check cannot confirm; those escalate to the optional Python
   bridge, and today's UI says so in the maths panel.
7. **There is no drawn teacher any more.** The owner removed the illustration and the 3D rig from every
   view (ADR-082); old snapshots may still carry `avatar`/`photo`/`look`, but nothing paints them. A real
   teacher camera can still appear through `TeacherLive`.
8. **One teacher tab publishes to one room.** The share panel can create several rooms, but the board,
   quiz and feed in one tab belong to one room; separate rooms with different content need separate
   teacher windows/browser profiles. The resume slot is per classroom file, not per room.
9. **The class feed is link-scoped, with opt-in local snapshots.** Teacher messages/links/PDFs and private
   student messages/photos live in the Go gateway and in the Rust LAN server (ADR-092), so a LAN class has
   them with no gateway. With `--data` they survive a restart (`feed.json` + `feed-files/` on the gateway,
   `<data>.feed/` locally); without it they clear. The snapshot is one directory per gateway or per
   classroom file, not a shared store. Student names are self-declared; the room id plus the share ticket
   is a capability, not an account. Uploads are allow-listed and capped (5 MB/file, 64 MB/room, 256 MB total) but not virus-scanned or
   re-encoded. The exam camera gate (including its `camera: true` assertion) and local teacher recording are
   UI/device features, not proctoring or a cloud recording store.
10. **The Class 9 science pack is a curated table, not every NCTB problem.** `src/engine/science.ts`
    owns 14 physics formulas plus 9 general/higher-maths formulas (each solved for every symbol), a
    single-balance integer chemical solver, a molar-mass calculator, and a ~130-entry bilingual glossary spanning physics, chemistry, biology, English/Bangla grammar and maths.
    It refuses anything outside that table and asks instead of guessing. It does **not** solve
    English/Bangla literature comprehension, essays, or open-ended textbook questions — those are not
    deterministic. Voice only reaches it through a transcript the browser Speech API produces (no
    bundled ASR), so a machine with no recogniser still types the same commands into the same box. The
    optional Python `/science` route is a second opinion for balance/molar mass, not a replacement for
    the offline table. English/Bangla grammar tasks are table lookups (`synonym`, `antonym`, `degree`,
    `সন্ধি`, `সমাস`); voice/narration/বাচ্য/উক্তি work only for the curated table, and a general
    transformer and essays are not attempted.
    Higher/General Maths calculators cover standard angles, exact integer logarithms, AP/GP, nPr/nCr and
    simple probability; symbolic calculus beyond the school table, arbitrary trigonometry, matrices, vectors, limits and
    series still need the optional SymPy service (exact `det`, `inverse`, `rank`, `dot`, `cross`,
    `magnitude`, `unit`, `angle`, `limit`, `series`, `trig`).

## Architecture in one screen

```
TeacherView ──┐                                     ┌── sync.ts  BroadcastChannel 'vclass-classroom'
              │                                     ├── relay.ts  SSE to crates/vclass-server/src/relay.rs
              ├─► Classroom (src/engine/classroom.ts) ┤
StudentView ──┘        │                              └── persist.ts  IndexedDB 'vclass' / sessions
                       ├─ Board      object model, undo/redo, sliding surface, layout
                       ├─ Writing    cursor + state machine (IDLE/WRITING/PAUSED/RESUMING/COMPLETED)
                       ├─ intent     utterance → actions (bn / en / mixed)
                       ├─ math       parser → polynomial → solver, pairs → system (steps, KaTeX)
                       ├─ replay     tape of board frames (300, thinned) for lesson replay
                       ├─ join       ?view=join — scan the teacher's QR or paste the link
                       └─ share      link token + QR; relay client for the LAN classroom
                                    │
                            Stage ──┴─► BoardLayer (KaTeX) + optional TeacherLive camera
```

`Classroom` is the single source of truth. Views never mutate the board directly; they call methods and
React re-renders through `useSyncExternalStore`. Any change publishes a snapshot: the student window
cannot diverge silently.

## Design rules this code follows

- **The teacher is the writer.** Nothing writes to the board from an utterance that did not come
  through the teacher's own input path.
- **Deterministic maths.** The solver computes; nothing guesses a result.
- **Never overwrite a line.** A full board slides up (`Board.reveal`); the top lines stay reachable.
- **Never rewrite what the board already shows.** Re-solving the same problem is a no-op with a message.
- **No silent failure.** An unexpected render error shows a readable message (`ErrorBoundary`) rather
  than an empty window.

## Dependency advisories

`npm audit --omit=dev` reports one low advisory (KaTeX 0.16.x, prototype-pollution bypass of `trust`); the
fix needs KaTeX 0.19 and is deferred. The critical/moderate advisories in a full `npm audit` are dev-only
(vite/esbuild/vitest/tinypool) and do not ship in `dist/`.

## Tests

```bash
npm test
```

1506 tests in 145 files (1497 green here; the nine `session-store` cases need a built Rust server):

| File | Tests | Covers |
|---|---|---|
| `handwriting.test.ts` | 14 | digit clouds (0/1/4/7/8), refusal on a tie, a taught stroke wins, read on the board is one undo, teach, non-stroke refused |
| `roster.test.ts` | 33 | join codes (no 0/O/1/I/L), duplicate-name refusal, storage round-trip, gradebook join, CSV, remove keeps the other codes, a reissue swaps one code and updates the saved copy, **a reissue carries its reason and the card keeps it** (ADR-141), the reason is flattened and capped at 80 runes, a refused reissue throws |
| `join-card.test.ts` | 4 | a card's code is claimed once from the link, a wrong code writes nothing, a device that already has a name keeps it |
| `cloud-store.test.ts` | 9 | the class book on the teacher's own server: save, read, forget, the 8 MB cap and the "no server store" 404 |
| `connectors.test.ts` | 19 | edge anchors, flat/upright boxes, follows a move in one undo, erased end, an elbow that turns once and stays upright, straighten as one undo, caption set and cleared |
| `cubic.test.ts` | 8 | depress, discriminant as a fraction, the single root of x³+x+1, three roots by trigonometry, a repeated root once, a scaled cubic, refusal, rounded print |
| `svg-fill.test.ts` | 5 | a plain and a base64 SVG re-encoded, script/handler/outside-link/foreignObject refusal, raster rule, a shape filled and a scripted one refused |
| `manipulatives.test.ts` | 9 | dice bounds, spinner pick, fraction tiles, clock hand angles, one undo |
| `read-aloud.test.ts` | 6 | LaTeX stripped, speed clamped, tombstones skipped, host voice called |
| `page-sorter.test.ts` | 17 | break lines, page boundaries, a page dragged to any row as one undo, delete a page with one-tap undo, seams saved and sanitised |
| `group-nesting.test.ts` | 7 | a group inside a group, one level of ungroup per tap, lasso turn as one block |
| `question-bank.test.ts` | 13 | bank repair, deterministic paper, essay scaffold, CSV, one-undo sheet |
| `room-switcher.test.ts` | 5 | per-room saved class in one window, empty room, blank-room refusal |
| `recordings-page.test.ts` | 4 | the ?view=recordings shelf, saveBlob download, bn/en date |
| `smartart-import.test.ts` | 4 | SmartArt points in document order, no doubled lines |
| `intent.test.ts` | 29 | Bengali/English/mixed utterances, ambiguity guards, mode separation |
| `speech-control.test.ts` | 53 | the speech-control matrix: start/pause/resume/finish, teacher-vs-explanation |
| `writing-machine.test.ts` | 34 | the five writing states and every transition |
| `classroom.test.ts` | 60 | dictation, commands, erase, undo, persistence, sliding board, "solve it" against the teacher's own problem, simultaneous equations |
| `math.test.ts` | 30 | parser and solver: signs, fractions, no duplicated steps, cubic roots |
| `calculus.test.ts` | 6 | exact polynomial derivative/integral, constant of integration, bn/en/mixed intent |
| `limits.test.ts` | 23 | a limit at a point (exact substitution), a rational at ±∞ by degree, `0/0`, π refused, fractional powers exact only at a rational root, bn/en/mixed sentence reading, the intent names `op: limit` |
| `recordings.test.ts` | 7 | the recording client: URLs, readable sizes, the token header, a Bengali name, refusals |
| `book-text.test.ts` | 6 | the book index: whitespace, page order, short query, hit cap, broken entry, size cap |
| `pdf-extract.test.ts` | 1 | a real PDF through PDF.js: the words come back in page order |
| `book-search-render.test.ts` | 2 | the search box, and the honest line for a scan |
| `integral-correctness.test.ts` | 20 | every new antiderivative differentiated back at sample points — `√(x²±a²)`, `1/(x·ln x)`, `ln((ax+b)^k)` — and `∫√(x²−1)` is not `arcsin` (ADR-156) |
| `symbolic-calculus.test.ts` | 18 | product/quotient/chain/trig/log/exponential derivative and integral, the spoken intent, and the line written on the real board |
| `notify.test.ts` | 10 | quiz/exam/roll/homework notices, no duplicate, no Notification API, permission denied |
| `advanced-math.test.ts` | 6 | 2×2/3×3 determinant and inverse, singular refusal |
| `three-unknown.test.ts` | 3 | exact three-unknown system, substitution check, inconsistent refusal |
| `spotlight.test.ts` | 2 | circle clamp and snapshot round-trip, dimming mask rendered for both roles |
| `science.test.ts` | 57 | physics + maths formulas (all symbols), chemical balancing incl. parentheses, molar mass, bilingual glossary, bn/en/mixed intent, board integration |
| `ai-science.test.ts` | 3 | the Python `/science` route: accepts a shaped outcome, rejects 502 and malformed data |
| `grammar.test.ts` | 15 | English/Bangla grammar: synonym, antonym, degree, সন্ধি, সমাস; bn/en/mixed phrasing; unknown words refused; board write |
| `system-and-errors.test.ts` | 6 | a spoken system keeps three equations, an engine error answers instead of throwing, `y = f(x)` plots (ADR-155) |
| `wrong-answer-guards.test.ts` | 8 | physics refuses a value it cannot use, the standard angles reach every quadrant, a decimal percentage keeps its point (ADR-154) |
| `science-units.test.ts` | 8 | a chemistry value needs its unit (ADR-153), and a percentage composition reports every element |
| `shifted-log-product.test.ts` | 4 | `x·ln(ax+b)` through the substitution, the unshifted entries, both refusals and the spoken path (ADR-152) |
| `spoken-power.test.ts` | 6 | a power spoken as a word (ADR-151): `২/৩ ঘাত`, `পাওয়ার ২`, `বর্গ`, `ঘন`, `বর্গমূল`, the English forms, the prose refusals and three board lines |
| `negated-sum.test.ts` | 4 | a negated sum keeps its brackets (ADR-150), which is what made `∫ln(2x+1)` print `− 2x + 1` |
| `fractional-powers.test.ts` | 6 | a fractional power is exact and reduced (ADR-149): `d/dx x^(1/2)`, `d/dx (3x+2)^(2/3)`, `∫x^(2/3)`, `∫1/√x`, `∫(2x+1)^(1/2)`, the shapes that must not change, and the spoken verb |
| `connector-curve.test.ts` | 5 | the curved connector (ADR-148): the same box and points as the elbow, the bow away from the straight line, the head's tangent, the `Q` path on the board, and a move followed in every route |
| `partial-fractions.test.ts` | 10 | a rational integrand split into partial fractions (ADR-147): two linear factors, a repeated factor, a zero root behind which the rest hides, a cubic with an arctan and a surd, an irreducible quadratic, an improper fraction, the refusals, and the line through the maths verb |
| `a11y.test.ts` | 24 | the accessibility audit (ADR-146): 21 panels rendered with a real `Classroom`, each checked for unnamed buttons/links, unlabelled fields, `img` without `alt` and positive `tabindex`, plus a canary and a source-wide `alt` scan |
| `roster-card-qr.test.ts` | 3 | the student card round trip (ADR-129/146): card link → scan → same room, share id and code, the share id never in the query, and a `javascript:` base refused |
| `by-parts.test.ts` | 7 | integration by parts on the school table (ADR-145): `x e^x`, `x² e^x`, `x sin x`, `x cos 2x`, `x ln x`, `x ln 2x`, `e^x sin x`, `sin x cos x`, the refusals, and the board line with `+ C` |
| `spoken-calculus.test.ts` | 7 | the same lines as a teacher says them: `x sin x`, `sine x`, `cos 2x`, the Bengali `যোগজ`, `lim x→0 sin(x)/x`, `ln x + 1` for `d/dx(x ln x)`, and an activity message with no LaTeX source |
| `inequality-graph.test.ts` | 6 | a spoken `y < x² − 1` drawn as a shaded half-plane (ADR-144): the four operator spellings, the textbook caption, the refusal of `x < 3`, the spoken path with one undo, and the rendered polygon — dashed for a strict boundary, solid for `>=` |
| `trig.test.ts` | 9 | the school identities offline (ADR-142): sin²+cos² = 1 with any shared coefficient, 1−cos²x = sin²x only when the constant matches, sin/cos = tan, tan·cos = sin, nesting, Bengali digits, the `simplify` verb, and the refusals that keep SymPy in charge |
| `higher.test.ts` | 27 | trig standard angles, exact/approximate logs, AP/GP term and sum, nPr/nCr, probability, bn/en/mixed detection, board write, refusal |
| `transform.test.ts` | 10 | English voice/narration and Bangla বাচ্য/উক্তি from the curated table; mixed phrasing; unseen sentences refused; board write |
| `physics-extra.test.ts` | 16 | momentum, heat (Q=mcΔT), lens (1/f=1/v+1/u), moles (n=m/M), molarity (C=n/V), each solved for its symbols; lens/velocity disambiguation; board write |
| `chem-numeric.test.ts` | 16 | gas law PV=nRT for P/V/n/T in SI and with atm/L/°C; percentage composition (H and O in H2O); bn/en detection; unknown unit, two/four values refused; board write |
| `written-answer.test.ts` | 16 | board written as an answer script: প্রশ্ন/Question, আমরা জানি,/We know,, `=` step lines, উত্তর/Answer in bn and en; chemistry and higher maths use it; the lens chain shows every arithmetic step and the final sentence; re-saying writes nothing |
| `spoken.test.ts` | 17 | spoken Bengali maths ("দুই এক্স যোগ পাঁচ সমান সাত"), prose around a maths run |
| `system.test.ts` | 8 | two-unknown pairs: coefficients, fractions, parallel and coincident lines |
| `board.test.ts` | 55 | object model, history, labels, move/resize, groups, lock, stacking, align/distribute, imported pictures |
| `writing.test.ts` | 6 | cursor across pause and resume |
| `replay.test.ts` | 5 | tape capture, thinning, first and last frame kept exactly |
| `share.test.ts` | 7 | link encoding, password, expiry |
| `lipsync.test.ts` | 5 | RMS → mouth openness, attack vs release, clamping, store subscribe/reset |
| `visemes.test.ts` | 4 | Bengali/English text timeline, gaps, tail, unit cap, sampling outside the timeline |
| `pdf-import.test.ts` | 2 | page cap, zero/NaN page counts |
| `rig3d.test.ts` | 10 | 3D pose: yaw/turn, mouth clamp, blink window, opposite legs, write arm, arm aim, hostile input |
| `rtc.test.ts` | 11 | WebRTC teacher answers, ICE, bye, student offer/answer/track, peer id, two-way student stream, teacher mute control, TURN ICE |
| `sfu.test.ts` | 5 | gateway token fetch, teacher credential, read-only vs camera publish, 503 and wrong-room fallback |
| `sfu-room.test.ts` | 1 | join, local publish, remote track merge, mute packet, local track switch, disconnect |
| `assessment.test.ts` | 6 | quiz client: publish, student read without answers, submit answer, timer countdown, local-server availability |
| `roomfeed.test.ts` | 4 | room feed URLs, teacher/student tokens, multipart upload, file allow-list |
| `attendance.test.ts` | 11 | register client: check-in body and remembered name, blank-name refusal, teacher token on the roll but not on `/status`, 401 handled quietly, open/mark, CSV download filename, name normalisation, mark sheet and its CSV |

| `board-selection-move.test.ts` | 8 | dragging a multi-selection moves every member and leaves the rest, bounding-box clamp, locked member refuses, one drag = one undo step, arrow nudge |
| `board-lines.test.ts` | 12 | split a prose block at its painted y, detach one line, note/single-line/locked refusal, one undo, selection reports multiline |
| `board-line-drag.test.ts` | 3 | a drag on a painted line detaches and moves only that line; a tap does not split it |
| `offline-lock.test.ts` | 9 | SHA-256 and PBKDF2 vectors, exact password, failed-attempt throttle, 30-day unlock, offline-entry detection, the password absent from every `.md`/`.txt` and the module source |
| `offline-gate.test.ts` | 3 | a wrong password opens nothing, the teacher password opens and stores no password, the unlock button is disabled while empty |

Unit tests do not cover audio, rendering, or the two-window link; those were verified by hand — see
`docs/06-delivery/mvp-verification.md`. The Rust server (`cargo test -p vclass-server`) covers the relay,
share tickets and static shell; `tests/session-store.test.ts` drives the real server when it is built.
