# Known limitations

Real limits of the code in this repository today, not roadmap wishes.

## The classroom

0. **A fitted page is a layout, not a transcript.** `এক পাতায় · Fit all` (ADR-075) turns the written page into
   up to four columns so 50–100 lines stay readable at one time; the teacher's own spacing and line
   grouping are replaced, and the fitted page is four text objects instead of the spoken lines' own
   objects. Undo puts the original page back. Below an 18 px font the page stops shrinking and the
   surface scrolls, so a board longer than about 100 single lines is still a scrolling board.
0a. **A presented screen is a video track, not a shared clipboard.** `present screen` (ADR-074) sends
   whatever the OS lets the browser capture; the window's own audio is not captured, `WebView` on Android
   cannot capture at all (the phone joins a presentation, the laptop presents), and a strict NAT still
   needs the TURN/SFU tier. Nothing about presenting is recorded by the server.

1. **Speech recognition is bundled as a build step, not in the repository.** The release workflow fetches
   `arijitx/wav2vec2-xls-r-300m-bengali`, converts it to a 357 MB int8 ONNX graph
   (`scripts/build-asr-onnx.py`) and installs `onnxruntime`; a source checkout has no model until you run
   those two commands, and then the browser path still runs first. Without the model the classroom falls
   back to the browser's `SpeechRecognition` API (which may need a vendor network service, and is
   unmeasured for Bengali in the packaged window) or to typing. Bengali **word error rate on real
   classroom audio is still unmeasured**; the only measured transcript is one synthetic sentence. The
   microphone/VAD meter itself is not an ASR engine.
2. **No neural TTS ships; SpeechCard uses the host voice.** The class hears the **real** teacher's
   microphone over the LAN (see item 5). A teacher can type a sentence into `SpeechCard`, which speaks it
   with the browser/OS voice; its `engine/visemes.ts` timeline is a deterministic text estimate, not phoneme
   alignment, and the drawn face that used to consume it is gone (ADR-082). No measured lip-sync offset or
   Bengali voice quality is claimed.
3. **The drawn teacher is gone from the stage (ADR-082).** `Stage` paints only the board and an optional
   real camera tile; `AvatarLayer`/`Avatar3D`, the look/photo/3D controls and the avatar move panel are no
   longer rendered anywhere. Old snapshots may still carry avatar data, but no view paints it. A photoreal
   talking head remains licence-trapped (Wav2Lip/SadTalker and InsightFace weights are prohibited), so the
   only 1:1 presence is the teacher's live camera. Without a camera the class is the board and the voice.
4. **No accounts.** "Teacher only" is enforced by a publish token, the loopback rule and the Go gateway's
   teacher-token mapping, not by a signed-in person. A share link is a capability for a class, not for a
   named student. Quiz answers and the class register are link-scoped and their names are self-declared: two
   students who type the same name share one register row, and anyone holding the room link can check in while
   the roll is open. The register is a roll call and the mark sheet is per paper, not a subject gradebook.
5. **Sharing is relay + WebRTC, with an optional internet gateway.** The relay carries the teacher's
   microphone as base64 PCM16 by default and as C++-encoded IMA ADPCM when the student asks for
   `?codec=adpcm` (`event: audio`, ADR-041/054); a failed encode falls back to PCM. ADPCM is ~4× smaller,
   not Opus and is not itself an SFU. `engine/sfu.ts` first tries a LiveKit SFU (gateway token) and
   otherwise keeps the browser mesh; WebRTC carries the teacher's camera to each student and the student's
   camera/microphone back to the teacher. The teacher can mute either student track and their own
   camera/voice (ADR-050). The teacher can record their own camera and microphone locally (ADR-052);
   student video is not recorded. LAN peers use host candidates; a non-private gateway adds a free STUN
   server; a public build can add TURN through `VITE_TURN_URL` and the `deploy/media` compose file.
   coturn relayed a loopback test here (20/20 packets), but no public NAT or coturn on a public IP was
   measured; no browser joined LiveKit and no media load test exists, so a strict NAT can still fail
   and 100+ cameras are not proven. Camera and
   microphone capture need a secure context (localhost or HTTPS). Share definitions persist beside the
   classroom database; a restart ends live streams and invalidates tickets, but the teacher can reopen an
   unexpired share from its existing link (password is still required where configured). The Go gateway
   routes rooms across Rust shards, but each shard is one process (default caps 4096 rooms and 1000 viewers);
   the 100,000-teacher/1,000,000-student target is a fleet, not one binary. Quiz/exam papers, the class
   feed and private uploads survive a restart only when the gateway runs with `--data`; without it they
   are cleared, and even with it the snapshot is one directory per gateway, not a shared fleet store.
6. **Quizzes/exams are classroom tools, not proctoring.** The online gateway keeps one active MCQ paper per
   room, hides answers from the student read, and reports named answers to the teacher. A timed paper has a
   server-enforced deadline (answers after it get `409`) and a student countdown. It has no identity
   verification, lockdown, gradebook persistence or audit trail. An exam asks the student for a
   camera, disables submit until a video track is active, sends `camera: true` (the gateway rejects an exam
   answer without it), and asks the classroom media link to join so the teacher can see the camera. A
   modified client can still lie; it is a classroom rule, not proctoring. A local-only class now has the
   same quiz card through the Rust server, but that paper is link-scoped and its answers live in one
   `<data>.assessment.json`, not a fleet store or a gradebook.
7. **Mathematics** covers one unknown, linear/quadratic/cubic equations, two- and
   three-unknown linear systems, 2×2/3×3 determinant and inverse, vectors, factoring, exact both-sides
   add/subtract/multiply/divide/square, statistics, exact polynomial plots, the Higher/General calculators
   (standard angles, exact integer logs, AP/GP, nPr/nCr, probability) and exact polynomial
   differentiation/integration (`engine/math/calculus.ts`). A cubic with no rational root is answered offline by
   Cardano or the trigonometric form and every root is substituted back before it is printed, so the answer is a
   **rounded decimal**, not a surd (ADR-125). Arbitrary angles, limits, series and non-polynomial calculus still
   need the optional Python sidecar.
8. **Board editing** covers white/black themes synced to student views, write, erase, label, undo/redo, plot, draw, drag-move, corner-resize, turning
   (±15° / 90°), copy, copy/paste, ink colour, highlight and text size, over one object or a shift-clicked
   selection, one object **and a whole multi-selection** has a **rotate handle** to drag (ADR-037, ADR-095 —
   a group turns by a delta, so a line already tilted keeps its angle), and a multi-selection can be **aligned**
   (left / centre / right / top / middle / bottom) or **distributed** with even gaps (ADR-040). What is still
   present: local PNG/JPEG/WebP/SVG image import (2 MB cap, data URL only; an SVG is checked for scripts, event
   handlers and outside links and re-encoded before it is drawn, ADR-126), PDF import through the platform `PdfRenderer` in the APK or PDF.js 2.16 in a browser (20 MB input, up to 12 pages, each rendered to a JPEG), a table object, SVG and PNG export, and Print / PDF through the browser print dialog. A PDF page's words can be
   searched and **selected in place** on the teacher's device (ADR-100 — the text boxes are painted over the page
   picture and never ride the snapshot), and a scanned page has no words at all. Absent: matrix objects.
   Grouping/ungrouping, locking and front/back are in (ADR-045); a real number line (`shape: numberline`,
   ticks -5..5) is drawn by the default command. Groups nest now (`g2/g1`, ADR-108): grouping a selection that
   already holds groups adds a level, a click chooses the outermost group and one ungroup peels one level; a
   group with a locked member still refuses to move as a whole. Dragging any member of a selection moves the whole block (ADR-076); a rubber band
   replaces the selection unless Shift is held as it starts, and tapping a selected member does not collapse
   the selection to that one object (that is the trade-off that keeps a drag from dropping the rest).
8a. **Handwriting, pages and manipulatives are classroom aids, not engines.**
   - `engine/handwriting.ts` reads **one** hand-written glyph: a digit `0`–`9` (ADR-119) or a capital `A`–`Z`
     (ADR-122). The matcher is $P point-cloud matching against built-in shapes plus the teacher's own taught
     strokes; it refuses rather than guesses when two glyphs tie. There is no lower case, no words, no
     Devanagari word recognition, and **no accuracy on real hands is measured** — the built-in shapes and the
     tests were drawn by the same hand, so a real classroom will refuse more often than the suite suggests.
   - Pages are **seams on one tall board**, not separate documents (ADR-110/121). Moving a page to another row
     or deleting one is one undo step, and `Classroom` restores the seams that step carried, but a page has no
     name, no per-page paper size and no per-page export; deleting the only page is refused (use "clear the
     board").
   - A connector (`engine/connectors.ts`, ADR-112/124) joins **two** selected objects with an arrow that follows
     them, straight or as an elbow that turns once, and it can carry a short caption. There is no curved routing, no
     router that dodges a third object, and no arrow between three or more objects.
   - A roll can be edited: removing a name or adding one keeps every other child's code, and **🔄** reissues one code
     (the old code and the token minted from it stop working, ADR-127). A **🎫 কোডপত্র · Card sheet** prints one card per
     student (name, roll, code) through `printPageNative`, so an Android tablet can hand out codes without a desktop, and
     each card carries a **QR of the class link with that child's code in it** (ADR-129): scanning joins the class and
     names the device in one step. The QR points at the student link this browser last made and forgets it after a day,
     so a teacher who shares from another device prints codes without a QR and is told why. **A reissue now records why**
     (ADR-141): the panel has one reason select (কার্ড হারিয়ে গেছে / কোড ফাঁস হয়েছে / নতুন ডিভাইস), the note is stored on
     the entry in all three homes beside the time it happened, and it appears beside the code in the list and on the
     printed card. What is still missing: a *history* of reissues (the card keeps the last one only), and a reason is a
     teacher's note, not evidence — the gateway's audit line still covers publish/answer/close only.
   - A die, a spinner, a fraction bar and a clock are ordinary board objects (ADR-113). The roll **animates for
     about a second** in the panel (ADR-123) and then writes the result the class watched; the animation is
     presentation state, so a reloaded class shows the result and never the roll. There is no physics, no
     persistent die and no sound.
9. **Deletions of custom commands do not replicate** between devices (no tombstones).

## Money, hosting and the phone

1. **There is no billing integration.** A licence is a row in `deploy/vps/routes.json`
   (`licences`: `name`, `shard`, `expiresAt`) that an operator writes with
   `scripts/issue-license.mjs`. Nothing takes a payment, sends an invoice or reminds anyone; the school pays
   by whatever means the operator already uses, and the operator runs `renew --days 30` by hand. A licence is
   **not an account**: the name is a label, and whoever holds the token is the teacher. There is no per-student
   seat count, no trial logic and no refund path. An expired licence stops teacher actions (403
   `licence_expired`); it does not delete a class, and the boards a student already holds stay readable.
2. **The VPS stack has been started in a container, not on a VPS.** `deploy/vps` (Caddy + gateway + one shard +
   coturn, optional LiveKit) builds and runs here: the images build, the shard serves the bundle and starts
   SymPy, the gateway enforces the licence and mints a TURN credential whose HMAC matches an independent
   calculation. **Not measured:** a real Let's Encrypt certificate for a real domain, a coturn relay on a
   public IP, LiveKit on a public address, and any media load test. The board fan-out itself is measured
   (services/gateway/cmd/loadtest: 1000 viewers, p99 8.3 ms, nothing dropped, CI job load); camera and
   microphone traffic is the part with no run, so do not tell a school that 100 students on video work.
3. **Linux and macOS are built and unsigned.** `release-unix.yml` produces a tarball and a dmg that were
   built and smoke-tested in CI; neither is notarised or signed, and there is no Linux package repository,
   so the school installs by hand.
4. **The Android app carries the classroom, and it is debug-signed.** `apps/android` builds
   `app-debug.apk` (package `dev.vclass.app`, minSdk 24, targetSdk 34) with one `Activity` in Java. The
   built web app is packed into `assets/web` and served from `https://vclass.local`, so the first button
   opens a **full offline teacher board** with no server and no internet; the same APK can also open a
   school's address with the monthly token, which arrives in the URL fragment. It inherits the device's
   WebView. It has been run on an Android 11 (API 30) x86_64 emulator here, not on a physical phone, so echo
   cancellation, the camera over TURN and behaviour on a low-end device are unmeasured. PDF pages use the
   platform `PdfRenderer` through `PdfBridge`; PDF.js 2.16 is the browser fallback. The APK that ships here is signed with the
   debug key: a school can install it by hand. `.github/workflows/android.yml` also builds a **school-signed** release
   APK when the keystore secrets are set, but none is set in this repository, and Google Play would still need an
   upload keystore, a release build and a store listing (a one-off developer account). A phone can join by scanning the
   teacher's QR at `?view=join` where the browser ships the barcode API (Chrome and the Android WebView),
   and by pasting the link everywhere else; the APK's own paste screen has no camera button yet. A student's
   device shows a **browser notification** while the page is open — a quiz opened, an exam (with the camera reminder),
   the roll opened, a newly set task (`engine/notify.ts`, the `NotifyBell` in the student top bar, ADR-099) — but there
   is **no server push**: no VAPID key and no service-worker push, so a closed page hears nothing. The offline copy keeps the lesson that is on the board, lists every saved lesson
   with a search box, and can save or reopen one as a `.vclass.json` file — but that list is flat, not
   grouped by room, and a recording is downloaded as a file rather than streamed from a server that is not
   there.

## The Class 9 science pack

- **It is a curated table, not a solver for every NCTB problem.** `apps/web/src/engine/science.ts` owns
  28 formula entries — 17 physics (incl. momentum, heat and lens), 9 general/higher-maths (area, circumference, volumes,
  Pythagoras, simple interest, pressure) and chemistry numerics (moles, molarity) — each solved for every
  symbol with SI units, a single-balance integer
  chemical solver, a molar-mass calculator, and a ~130-entry bilingual glossary spanning physics, chemistry, biology, English/Bangla grammar and maths. Anything outside that
  table is refused with a question.
- **Gas law and percentage composition are a fixed calculator.** `chemNumeric` solves PV = nRT, converting
  Pa/kPa/atm/mmHg, m³/L/mL and K/°C into SI (R = 8.314) and reporting the answer in SI plus atm/L/°C; it
  also gives the mass percentage of one element in a formula. It does not handle mixtures or non-ideal gases.
- **The written answer is a formula chain, not prose.** `writeOutcome` writes প্রশ্ন/Question, then
  "আমরা জানি,"/"We know,", the formula and `=` substitution lines. Formula outcomes take the chain;
  equation solving keeps full lines. It is a layout, not a natural-language explanation.
- **Formula answers use floating point** (√, ½, π); the exact-rational engine is still the algebra path.
  A value is shown to 4 decimals, not as an exact fraction.
- **Chemistry balancing requires a single independent balance.** A reaction with two competing balances
  (or missing products) is refused, not guessed. Molar mass is solved from a built-in atomic-weight
  table; redox/charges and half-reactions are not.
- **English and Bangla literature are not "solved".** Comprehension, essays and open-ended answers are
  not deterministic and are not attempted; only grammar/literary-term definitions come from the glossary.
- **Voice still means a transcript.** The pack runs on typed text and on whatever a voice transcript
  delivers: the browser Speech API, or the int8 ONNX Bengali model when the release build bundled it.
  Bengali recognition quality on real audio is still unmeasured, so the transcript is repaired
  phonetically (`repair_command_words`) rather than trusted.
- **The Python `/science` route is optional and was not exercised against a running service here.** The
  standard-library module and its 8 pytest cases pass in isolation; the Rust proxy allow-list gained
  `/science` with a unit test, but `cargo` is not installed in this workspace, so the Rust test was not
  compiled here. The offline TypeScript table is the path the classroom actually uses; C++ stays the
  audio hot path, Go the edge, Python the SymPy/science sidecar, Rust the security boundary.
- **English/Bangla grammar is table-backed, not a sentence transformer.** `apps/web/src/engine/grammar.ts`
  answers synonym/antonym/degree for a curated word list and সন্ধি/সমাস for curated words, in bn/en/mixed.
  Voice change, narration and degree of an arbitrary sentence are not attempted; an unknown word is
  refused, not guessed.
- **The accessibility audit is a names-and-labels check, not a WCAG certificate.** `tests/a11y.test.ts` proves every
  button, link and field in 21 panels has an accessible name and that no picture lacks an `alt` (ADR-146). Colour
  contrast beyond the board palette, focus order, live-region behaviour, keyboard traps and a real screen-reader
  walkthrough are **not** measured, and no school should be told otherwise.
- **A curved connector is one quadratic bow, not a route planner.** It bows towards the elbow's corner; it does not
  avoid the two boxes it joins or other objects, and there is no draggable control point (ADR-148).
- **The student board paints a maths answer — proven by a render, not by a device.** `spoken-calculus.test.ts` renders
  the board layer and asserts the KaTeX line and the plain header; a real student phone has still not been watched doing
  it (ADR-148).
- **A fractional power is answered, but not every fractional-power shape.** `∫x^(p/q)`, `∫(ax+b)^(p/q)` and
  `d/dx x^(p/q)` are exact and reduced (ADR-149). `∫x^(1/2)·e^x dx`-style products, a fractional power of a
  **non-linear** base (`(x²+1)^(1/2)`) and an irrational exponent still refuse.
- **A three-unknown system must be spoken as three comma-separated equations.** `solve x+y+z=6, x-y+z=2, 2x+y-z=1`
  works (ADR-155); a system that mixes a `z` into two lines only is refused as a pair ("maths engine: … not z").
  A "মূল নির্ণয় করো" (find the roots) sentence is not a solve verb yet — say "সমাধান করো".
- **A physics sentence that names a value outside the matched formula is refused.** `find v u=30 f=10` does not
  answer (say the formula: "lens …"), because the formula it matched does not use `u`. Standard angles cover
  0/30/45/60/90/120/135/150/180/270/360 only; anything else (`sin 20`) is refused rather than approximated.
- **A gas-law value needs its unit.** `P`, `V` and `T` are never defaulted to SI: `P=1 V=2 T=27` is refused (a bare
  `1` was read as 1 Pa, which answered 0.0089 mol for 0.0812 mol). Write `P=1atm V=2L T=27°C`. A percentage
  composition reports every element, and ten common chemical names (bn + en) are mapped to formulas; any other name
  is refused with the formula it needs.
- **A shifted log answers the first power only.** `∫x·ln(ax+b)` is exact; `∫x²·ln(ax+b)` still refuses (the honest
  answer is a long sum), and `∫√x·eˣ` refuses because it has **no elementary antiderivative** (SymPy returns a
  complex `erf`) — that refusal is correct, not a gap.
- **Partial fractions cover the textbook cases, not every rational function.** Two or three linear factors, a repeated
  linear factor inside a product, one irreducible quadratic and an improper fraction are answered exactly, with surds
  printed as surds (ADR-147). A **repeated** irreducible quadratic (`1/(x²+1)²`), an **irrational** root (`1/(x²−2)`), a
  cubic with no rational root (`1/(x³+x+1)`) and a non-rational integrand are refused. The factor search stops at
  constants up to 600 and leading coefficients up to 60, so `1/(x²−601)`-style shapes can still refuse.
- **Integration by parts is a small table, not an engine.** `x^n e^{au}`, `x^n sin/cos au` (`n ≤ 4`), `x^n ln(ax)`,
  `e^{au} sin/cos au` and `sin u cos u` are answered offline with exact rationals (ADR-145). `∫√(1+x³)`, `∫e^{x²}`, `∫ln(2x+1)` and a repeated-parts product need the SymPy sidecar
  (`∫x/(1+x³)` no longer does — ADR-147).
- **A spoken maths line keeps its brackets only for the ops that read the raw sentence.** `sin(x)^2 + cos(x)^2` is
  read correctly; a phrase the extractor cannot parse still refuses rather than guessing (ADR-145).
- **A graph is a polynomial, and an inequality shades one half-plane.** The plot engine samples a polynomial of degree
  ≤ 6 exactly; `y < f(x)` / `y ≥ f(x)` shades the side it keeps and dashes a strict boundary (ADR-144). There is no
  vertical boundary (`x < 3` is refused), no region between two curves, and no logarithm/exponential graph offline.
- **Higher/General Maths calculators are a fixed set.** `apps/web/src/engine/higher.ts` covers standard-angle
  trigonometry, exact integer logarithms (a non-integer power is labelled as an approximation), AP/GP
  term and sum, nPr/nCr and simple probability. **A trigonometric expression is simplified offline for the school
  identities** (ADR-142) and the integral table now reaches `∫ sec u`, `∫ csc u`, `∫ √(a²−u²)` and both orientations of
  the difference-of-squares logarithm (ADR-143). **A trigonometric expression is simplified offline for the school
  identities** (ADR-142): `sin²x + cos²x = 1`, `1 − cos²x = sin²x`, `sinx/cosx = tanx`, `tanx·cosx = sinx`, and their
  shared-coefficient and nested forms. What still refuses and needs the optional SymPy service: `sin2x`, a sum of sines,
  `sec`/`csc`, general angle formulae, arbitrary angles and general symbolic calculus.
- **Voice/narration/বাচ্য/উক্তি is a curated table.** `apps/web/src/engine/transform.ts` transforms only the
  sentences it lists; an unseen sentence is refused. A general transformer would need a parser and a
  model, and would guess.

## Packaging and hardware

10. **The Windows build is unsigned.** SmartScreen warns; there is no code-signing certificate in the project.
11. **The Windows build is a per-user NSIS installer plus a portable zip.** The installer is unsigned,
    built only on Windows CI. CI silently installs it and starts the installed server, but no GUI browser
    window is opened. There is no
    Tauri bundle or macOS/Linux installer. Nothing has been verified on a Core i3 / 8 GB laptop; performance
    numbers in the docs come from a container.
12. **Python is bundled only in the Windows installer/portable build.** The workflow downloads the
    embeddable Python 3.12 and installs SymPy into it, and the server prefers `python/` beside the
    executable. A source/Linux/macOS run still needs a system `python3` with `sympy`; without it the
    offline maths engine still answers (including a cubic without a rational root), but non-polynomial calculus,
    limits and series do not.
13. **The board budget counts objects, not pixels or cost.** It is a ceiling, not a measurement: on a
    slow machine a heavy board can still feel slow long before the ceiling. The `low` profile also
    removes blur, shadows and long transitions, and off-screen objects are culled; no frame time has
    been measured on real hardware.
14. **No ASR/TTS weights or Bengali corpus audio are committed.** Browser speech recognition provides text
   where the host exposes it. `vclass_ai/asr.py` runs the int8 ONNX Bengali model when
   `models/wav2vec2-bengali/model_int8.onnx` exists (the release build fetches and converts it), the
   PyTorch directory when only `pytorch_model.bin` exists, and whisper.cpp when an operator installs the MIT
   binary and weights; with none of them it raises `AsrUnavailable` and the app keeps teaching. `vclass_ai/corpus.py` builds a Common Voice
   manifest and refuses a short corpus; `benchmark.py` measures WER/CER and reports audio hours, with
   `--require-hours 5` for a publishable number. No WER number has been published. `SpeechCard` uses the
   host browser/OS voice and approximate text visemes, not a neural voice. `ModelsCard` reports candidate
   estimates only. `engine/vad.ts` is model-free speech activity detection, not transcription.
15. **No installer for macOS or Linux.** Build the web app and run `vclass-server` from source; there is no
    `.app`, `.deb`, `.AppImage` or signed installer.

## Verification gaps

16. Remote classrooms, a production TURN/SFU tier, real LAN latency, 100-student media load, penetration
    testing and accessibility audits are **not** done. LiveKit started locally, the gateway token route
    answered against it, and `SfuLink` exists, but coturn was not run, no browser joined LiveKit and no
    load test ran. `TESTING.md` lists exactly what is and is not covered.

## Class materials and recordings

- **One teacher view publishes to one room at a time.** The share panel can create several rooms and the
  gateway shards them; one tab now keeps **one saved class per room** and the header's `🚪 ঘর · rooms` switcher
  moves between them (ADR-108), but it is a save + load: a tab still publishes exactly one room, and the quiz,
  register and feed panels answer for the room the relay config names. Two rooms **live at once** (both being
  written to) still need two windows or profiles; the resume slot is per classroom file, not per room.
- **The class feed runs on the LAN server as well as the gateway.** Teacher messages/links/files and the
  private student inbox live in the Go gateway (`services/gateway/feed.go`) and in the Rust LAN server
  (`crates/vclass-server/src/local_feed.rs`, ADR-092). With `--data` the local copy snapshots to
  `<data>.feed/feed.json` + `<data>.feed/feed-files/{room}/`; without `--data` it is cleared on restart.
  A student name is self-declared; the room id plus the share ticket is the capability, not a named
  account. The feed is not a gradebook or an evidence store, and the two servers keep separate books.
- **Uploads have a baseline, not a full scanner.** PDF/PNG/JPEG/WebP are checked by magic bytes, capped at
  5 MB per file, 100 files / 64 MB per room and 256 MB across the gateway, and served with `nosniff` and a no-script CSP.
  The browser redraws every picture at 1600 px before sending it (`engine/photo.ts`), so GPS and device
  metadata never leave the student's own device and a normal 7 MB phone photo fits. The server does not
  re-encode, though: a client that posts a JPEG directly to the endpoint can still carry EXIF, so there is
  no virus scan, no server-side re-encode, no separate origin and no malware sandbox yet.
- **The register is a roll call on both servers, not identity.** `services/gateway/attendance.go` and
  `crates/vclass-server/src/local_register.rs` keep the same sheet: the teacher opens the roll, a student
  checks in with a typed name and the room link, the teacher marks a name present or absent, and the CSV is
  the record. Two students who type the same name share one row, a check-in into a closed roll is refused,
  and the room link is the only credential. The mark sheet (`/api/gateway/marks`) is derived from those three
  books with a rubric the teacher sets; it keeps one roll and the room's live quiz, not a term of history, and
  a subject-wide school transcript would need identity the classroom does not have.
- **Homework is typed text and a tick, not a gradebook.** `services/gateway/assignments.go` and
  `crates/vclass-server/src/local_homework.rs` keep a per-room homework book (title, instructions,
  optional deadline, typed answers). It works through the online gateway and on the LAN server with no
  gateway; answers are text rather than files, the "read" mark is a tick and no score is stored anywhere,
  because neither server knows an identity or a rubric. With `--data` it snapshots to `assignments.json`
  (gateway) or `<data>.homework.json` (LAN); without it a restart clears it.
- **Recording is teacher-side and local.** `RecordingPanel` records the teacher's camera and microphone, or
  the screen/board with the microphone, using the browser `MediaRecorder` and downloads a WebM. Student
  cameras are not recorded separately, nothing is uploaded, and there is no retention policy or
  server-side recording store. Full-class recording needs an
  SFU/recording tier that is not built.
- **The exam camera gate is client-asserted.** It proves a video track is active in that browser tab and
  sends a flag; it does not
  prove identity, prevent a second device, or stop screen sharing. Accounts, proctoring and lockdown are
  future work.
