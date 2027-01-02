# Offline ↔ online parity — what runs where, what is missing, and the free fix

Date 2027-01-02. Owner's goal: *the same classroom, working well, with no internet, on a school LAN, and
over the internet — spending nothing on licences or hosted services.* This page is the side-by-side
answer. Every row names the code that decides it, so the claim can be re-tested.

Status words: **full** = works and is tested here; **partial** = works with a documented condition;
**missing** = not built.

## 1. The three modes we must satisfy

| Mode | Situation | What "good" means |
|---|---|---|
| **A — Solo offline** | Teacher's laptop, no internet, no students | Board, voice (or typing), maths, save/restore, export — no error dialogs |
| **B — LAN offline** | Teacher + students on one Wi-Fi/hotspot, no internet | A shows for every student, live, board and voice in sync |
| **C — Public online** | Students anywhere, some behind strict NAT | A+B plus quiz/feed/uploads, camera, and a media path that survives NAT |

## 2. The matrix

| Capability | A solo | B LAN | C internet | Decided by | Why not "full" |
|---|---|---|---|---|---|
| Smart board (write, theme+wipe, wallpaper, duster, chalk, notes, undo/redo, groups, lock, layers, resize/turn) | **full** | **full** | **full** | `apps/web/src/engine/board.ts`, `components/BoardLayer.tsx` | — |
| Measured geometry, number line, plots | **full** | **full** | **full** | `engine/geometry.ts`, `math/plot.ts` | — |
| Maths / science / grammar / higher-maths answers | **full** | **full** | **full** | `engine/*.ts` | off-engine cases (limits, series, an integral outside the school table) need the SymPy sidecar; a cubic without a rational root is answered offline as a verified decimal (ADR-125) |
| A limit of a polynomial or a rational (at a point, at ±∞, and a 0/0 form) | **full** | **full** | **full** | `engine/math/limits.ts` (ADR-128/130) | exact substitution, degree comparison and cancelling the shared factor; `sin/ln/e`, fractional powers and series still need SymPy |
| A trigonometric expression simplified by the school identities (`sin²x + cos²x`, `1 − cos²x`, `sin/cos`, `tan·cos`) | **full** | **full** | **full** | `engine/math/trig.ts` (ADR-142) | only those three identities; `sin2x`, a sum of sines and general angle formulae still escalate to SymPy |
| An integral from the school/HSC table (powers, `1/x`, `e^{au}`, `sin/cos(au+b)`, `ln u`, `ln((ax+b)^k)`, `sec`, `csc`, `sec²`, `√(a²−u²)`, `√(u²±a²)`, `1/(a²±u²)`, `1/√(a²−u²)`, `1/(x·ln x)`, `ln x / x`) | **full** | **full** | **full** | `engine/math/symbolic.ts` (ADR-099/139/143/156) | `e^{x²}`, a shifted `ln` inside a product and anything outside the table still escalate; every offline answer is differentiated back by SymPy in `services/ai/tests/test_integral_parity.py` and numerically in `apps/web/tests/integral-correctness.test.ts` |
| Standard angles in every quadrant, and the higher-maths table | **full** | **full** | **full** | `higher.ts` `TRIG` (ADR-154) | a non-standard angle is refused, never approximated |
| A gas law with units, and a percentage composition | **full** | **full** | **full** | `science.ts` chem numeric (ADR-153) | a bare number is refused, never defaulted to SI |
| `∫x·ln(ax+b)` | **full** | **full** | **full** | `symbolic.ts` ln by-parts entry (ADR-152) | first power only; `√x·eˣ` refuses because it is not elementary |
| A power spoken as a word (`x এর ২/৩ ঘাত`) | **full** | **full** | **full** | `spokenPower` (ADR-151) | prose is left alone; a spoken exponent word is not read |
| A log with a shifted argument (`∫ln(2x+1)`) | **full** | **full** | **full** | `symbolic.ts` `latex` bracket rule (ADR-150) | the sign was wrong before ADR-150 |
| A fractional power (`∫x^(1/2)`, `∫(2x+1)^(1/2)`, `d/dx x^(2/3)`) | **full** | **full** | **full** | `symbolic.ts` `exactNumber` (ADR-149) | exact and reduced; a fractional power of a non-linear base still escalates |
| A connector between two boxes, straight / elbow / curved | **full** | **full** | **full** | `engine/connectors.ts` (ADR-124/148) | the curve bows towards the elbow's corner; it does not route around other objects |
| A rational integrand (`x/(1+x³)`, `(x+1)/(x²−3x+2)`, `1/(x²+4x+13)`) | **full** | **full** | **full** | `engine/math/partial.ts` (ADR-147) | exact `Frac` coefficients and surds printed as surds; a repeated irreducible quadratic, an irrational root and a cubic with no rational root still escalate |
| An integral by parts (`x e^x`, `x² sin x`, `x ln x`, `e^x sin x`, `sin x cos x`) | **full** | **full** | **full** | `engine/math/symbolic.ts` (ADR-145) | `x^n` up to 4 and an unshifted `ln`; `∫x/(1+x³)`, `∫√(1+x³)`, `∫e^{x²}` and `∫ln(2x+1)` still escalate |
| A logarithm equation turned back into a power (`log₂ 8 = x`) | **full** | **full** | **full** | `engine/math/radix.ts` (ADR-140) | exact rationals; a base or value the engine cannot invert refuses |
| The standard limits a board writes (`lim x→0 sin x/x`, `(1−cos x)/x²`, `(2x+1)/(3x−5)` at ∞) | **full** | **full** | **full** | `engine/math/limits.ts` + `limit-series.ts` (ADR-128/130/145) | both word orders (`x^2 এর লিমিট x = 2` and `lim x→0 …`); a limit of `ln`/`e` outside the series table escalates |
| A graph of an inequality (`y < x² − 1`) | **full** | **full** | **full** | `math/plot.ts`, `PlotBody` (ADR-144) | one half-plane, boundary dashed when strict; a vertical boundary (`x < 3`) and a region between two curves are refused |
| Cubic / limits / series / advanced calculus | **partial** | **partial** | **partial** | `services/ai` (SymPy) | needs the sidecar running; the Windows build bundles Python+SymPy, a dev checkout needs `pip install sympy`. A product, quotient, chain, `e^u`, `ln u` or `sin/cos/tan u` derivative and the integrals of the school table are now **full** offline (ADR-099) |
| A quiz opens while the student is on the board | **full** | **full** | **full** | `engine/notify.ts`, `NotifyBell` | a browser notification from the existing poll; a device without the Notification API, or a denied permission, is a disabled bell and nothing else changes |
| Save, autosave, crash restore, replay | **full** | **full** | **full** | `crates/vclass-core/src/store.rs` | — |
| Import image / PDF, export PNG/SVG, print | **full** | **full** | **full** | `board-export.ts`, `pdfjs-dist` (bundled) | PDF is a rendered JPEG per page, not a live PDF view; the words are kept as a device-local index and are **selectable in place** on the teacher's device (ADR-100), while the index itself never rides the snapshot |
| App loads with no network at all | **full** | **full** | **full** | `sw/sw.ts` service worker, bundled woff2 | must be loaded once from the local server (or the installed app) |
| Teacher voice **in** (speech → command) | **partial** | **partial** | **partial** | browser `SpeechRecognition`, `services/ai/vclass_ai/asr.py` (ONNX) | the browser API needs the vendor's network service; the offline Bengali ONNX model is a **build artefact** (357 MB int8, `scripts/fetch-asr-model.mjs`), so a fresh checkout has no offline recogniser until it is built, and Bengali WER on real classroom audio is still unmeasured |
| Typing → command (offline fallback) | **full** | **full** | **full** | `engine/intent.ts` | — |
| Teacher voice **out** to students | **full** | **full** | **partial** | PCM16/ADPCM over SSE (`relay.rs`), native 16/32/44.1/48/64+ kHz capture converted in C++ (ADR-136/156) | C needs TURN/SFU for strict NAT; the 44.1 kHz resampler is measured on generated tones only, and it tapers each 20 ms block's edges |
| Virtual teacher speaks | **missing** | **missing** | **missing** | none | no TTS model ships; the figure is silent and mimes the teacher (ADR-041/042) |
| Avatar (2D + 3D) and lip-sync by energy | **removed** | **removed** | **removed** | ADR-082 | the drawn figure is no longer painted anywhere; the stage shows the board and an optional real camera |
| Share link / QR / password / expiry | **full** | **full** | **partial** | `share.rs`, `share.ts` | C needs a public-TLs listener (gateway) and a reachable host |
| A phone joins by scanning the QR (`?view=join`) | **full** | **full** | **partial** | `views/JoinView.tsx`, `engine/scan.ts` | needs the browser's barcode API; the code is validated and the URL rebuilt, never followed (ADR-094) |
| A photo uploaded to the feed loses its GPS/EXIF | **full** | **full** | **full** | `engine/photo.ts` | the browser redraws it at 1600 px; the server does not re-encode (ADR-094) |
| Student view live over LAN | **full** | **full** | **full** | SSE relay | — |
| Student view over internet | — | — | **partial** | Go gateway | needs a host with a public address; the gateway itself is free software |
| Quiz / exam | — | **done** | **partial** | `services/gateway/assessment.go`, `crates/vclass-server/src/local_assessment.rs` | LAN card is link-scoped with self-declared names (ADR-090); C needs a public host |
| Homework book (set, hand in, tick, CSV) | — | **done** | **partial** | `services/gateway/assignments.go`, `crates/vclass-server/src/local_homework.rs` | LAN and gateway both answer; typed text only, no score, no identity (ADR-092) |
| Class messages / links / PDFs, private student uploads | — | **done** | **partial** | `services/gateway/feed.go`, `crates/vclass-server/src/local_feed.rs` | LAN and gateway both answer; 5 MB/file, magic-byte check, no virus scan; separate book per server (ADR-092) |
| Class register (roll call, check-in, CSV) | — | **done** | **partial** | `services/gateway/attendance.go`, `crates/vclass-server/src/local_register.rs` | LAN and gateway both answer; the name is self-declared, so it is a roll call, not identity (ADR-096) |
| Mark sheet (register + homework + quiz, weighed by a rubric) | — | **done** | **done** | `crates/vclass-server/src/local_marks.rs`, `services/gateway/marks.go`, `apps/web/src/marks.ts` | one JSON shape on both servers (ADR-097/098); link-scoped names, no identity |
| Raise-hand queue (student asks to speak, teacher lowers) | — | **done** | **partial** | `services/gateway/hands.go`, `crates/vclass-server/src/relay.rs`, `src/hands.ts` | LAN relay and gateway; names self-declared; no push or turn order |
| Student camera/mic back to teacher | — | **full** | **partial** | `engine/rtc.ts` | mesh + host candidates on LAN; C needs TURN/SFU |
| Recording (teacher camera+mic) | **full** | **full** | **full** | `TeacherCamera` | no student recording |
| PDF words: search, select, copy | **full** | **full** | **full** | `book-text.ts`, `BookBody` | the index is local to the teacher's device; a scan has no words (ADR-100) |
| Recording store, students watch a past class | **full** | **full** | **download only** | `local_recordings.rs`, `src/recordings.ts` | link-scoped, not a private archive; 512 MB/file, 40/room, no fleet store, WebM not remuxed (ADR-101) |
| TURN / SFU media tier | — | not needed | **partial** | `deploy/media`, `engine/sfu.ts` | coturn loopback relay and HMAC credential verified (20/20 packets, 0 lost); public coturn, LiveKit join and load test still missing |
| A hand-written digit or capital becomes board text | **full** | **full** | **full** | `engine/handwriting.ts`, `ObjectTools` | one glyph at a time, $P matcher over built-in shapes plus the teacher's own; refuses when unsure, and no real-hand accuracy is measured (ADR-119/122) |
| Pages: cut, drag to another row, delete | **full** | **full** | **full** | `engine/pages.ts`, `PageSorterPanel` | a page is a seam on one tall board, not a document; a move or a delete is one undo step and takes its seams with it (ADR-110/121) |
| Dice / spinner / fraction bar / clock | **full** | **full** | **full** | `engine/manipulatives.ts`, `ManipulativesPanel` | ordinary board objects; the ~1 s roll is presentation state and the result is one text block (ADR-113/123) |
| Class roll with join codes, one row per student (gradebook) | **done** | **done** | **done** | `src/roster.ts`, `src/gradebook.ts`, `components/RosterPanel.tsx`, `components/GradebookPanel.tsx`, `services/gateway/roster.go`, `crates/vclass-server/src/local_roster.rs` | the roll is a join code, not an account (ADR-116/117/118/120) |
| A student write is named by the roll, not by a typed name | — | **done** | **done** | `Roster.nameFor` (Go and Rust), `x-vclass-student` in `attendance.ts` | the code is a bearer secret; the roll is per server |
| Move a saved lesson to another device | a backup **file** | a backup file **or the class server** (`/api/gateway/store/{room}`, ADR-131) | a backup file (no server) | `exportSessions`/`importSessions`, `cloud-store.ts` | the online copy is a deliberate save and fetch, 8 MB per room, last save wins — not a live sync |
| Hand a student their code on paper, or on a card they scan | **done** | **done** | **done** | `RosterPanel` card sheet + `rosterCardLink` (ADR-129) | the QR joins the class and names the child; it points at the link this browser last made (24 h), and the code is still a bearer secret |
| A reissued code says why it was reissued | — | **done** | **done** | `rotate_with_reason` (Rust), `rotate` (Go), `RosterPanel` (ADR-141) | the reason is a note on the card for the teacher, not a log or evidence |
| Edit the roll: remove a name, add a latecomer, reissue one code | — | **done** | **done** | `Roster.publish`/`rotate` (Go and Rust), `rotateRosterCode` in `src/roster.ts`, 🔄/✕ in `RosterPanel` | a re-publish keeps every other child's code and a reissue ends the old code **and** the token minted from it (ADR-127); there is no bulk reissue and no per-student QR sheet |
| Accessibility: every panel's controls have accessible names | **done** | **done** | **done** | `apps/web/tests/a11y.test.ts` (ADR-146) | names and labels only; contrast beyond the board palette, focus order and a screen-reader walkthrough are still open (ADR-146) |
| Accounts / MFA / RBAC | **missing** | **missing** | **missing** | schema only | deliberately token-scoped in the MVP; ids live in unused SQL |
| A room's audit trail (quiz, roll call, reissued code) | — | — | **partial** | `services/gateway/audit.go`, `roster.go`, `attendance.go` (ADR-085/156) | one hash-chained file per gateway, teacher-token read only, `actor` empty because there are no accounts; the LAN server keeps no audit |
| Fleet store for quiz/feed | — | — | **missing** | gateway `--data` | one dir per gateway process, not shared |

## 3. The free fix for every missing row

All of these are licence-free for commercial use in the school sense (self-hosted, no per-seat fee).
The licence column matches `docs/01-discovery/licensing-matrix.md`.

| Gap | Free choice | Licence | Zero-cost part | Effort |
|---|---|---|---|---|
| Bengali ASR offline | `whisper.cpp` + a small model, or `sherpa-onnx`; benchmark `IndicConformer-600m` | MIT / Apache-2.0 / MIT-gated | code + weights downloaded on the teacher's machine; nothing metered | M–L: WER benchmark first (8/16/32 GB), then bundle |
| Bengali TTS | `ai4bharat/IndicF5` (MIT, gated) via ONNX; `Piper` only after a Bengali voice check | MIT / MIT | self-hosted inference | M |
| Strict NAT / 100+ cameras | self-hosted **LiveKit** SFU + **coturn** | Apache-2.0 / BSD-3 | software free; needs *a* machine with a public IP |
| LAN quiz, homework and class feed without a gateway | **done** — `local_assessment.rs`, `local_homework.rs`, `local_feed.rs` answer the same `/api/gateway/...` contract on the Rust server (ADR-090/092) | MIT | free | done; the snapshot is one directory per classroom file |
| Sharded/replicated store | **Valkey** + **PostgreSQL** + **SeaweedFS** | BSD-3 / PostgreSQL / Apache-2.0 | self-hosted | L |
| Password hashing to Argon2id (§21) | **done** — `argon2` 0.5 for new password shares; old scrypt hashes still verify | MIT/Apache-2.0 | free | done |
| Accounts / RBAC | build on the existing `0001_init.sql`; no vendor | — | free | L |
| Public reachability without paying | school/college server, or IPv6, or a free tunnel run by the operator | — | only if the operator owns a reachable machine | S per site |

## 4. Where "free" stops being possible (say it plainly)

1. **A public address.** Mode C needs *some* machine the internet can reach. That can be a school
   server the school already owns, but it cannot be conjured for free on a home connection behind CGNAT.
2. **Windows code signing.** Without a certificate (~$200–400/year) every installer shows SmartScreen
   "unknown publisher". This is the only line item I would call unavoidable for distribution.
3. **Scale.** 100,000 teachers / 1,000,000 students is a fleet with a hosting bill; free self-hosting
   works for one school, not for a national service.

## 5. Order of work (each step ends with evidence)

**P0 — make the promise true**
1. Bengali ASR benchmark on this machine (Common Voice bn, CC0) → measured WER per model; only then
   bundle a model behind `VCLASS_ASR_MODEL` with the typed path as the always-working fallback.
2. `docker compose up` for LiveKit + coturn, one browser joins through the SFU, a 100-viewer SSE soak
   with 0 divergence, and one strict-NAT description in `KNOWN_LIMITATIONS.md`.

**P1 — remove the surprises**
3. ~~LAN quiz: the same paper/answer API on the Rust relay~~ — done (`local_assessment.rs`, ADR-090); LAN homework,
   the feed and the roll followed (ADR-092/096/120).
4. ~~Argon2id for share passwords~~ — done; scrypt kept for verification of old links.
5. Offline guarantee test: load the app with `--offline`, reload, assert the board still renders
   (service worker), so mode A cannot regress silently.

**P2 — scale and identity**
6. Accounts/RBAC/audit on the existing schema; gate public share creation behind a teacher login.
7. Valkey + Postgres + SeaweedFS for quiz/feed/uploads; load test at 100 students per room, 1,000 rooms.

## 6. What this page does not claim

No WER, latency, capacity or price figure here is measured — they are targets. The only measured numbers
live in `docs/06-delivery/mvp-verification.md` (engine 5–21 ms, plot 0.64 ms, 60 fps writing, 250 KB
gzip main bundle, sub-ms loopback relay).
