# MVP verification log — `apps/web`

> **Historical evidence note (milestone 37).** The commands below name the Node launcher
> (`apps/desktop/server.mjs`) that was deleted when `crates/vclass-server` replaced it. The evidence
> remains valid for the classroom, board and share behaviour; re-run the same checks against
> `target/release/vclass-server --root apps/web/dist`.

What was actually run, on what, and what it showed. Anything not in this file is unverified.
Date: 2026-12-27. Environment: Chromium via the Agent Canvas browser, app served by `vite` on
`localhost:12000` from `/workspace/project/V-class/apps/web`.

## Milestone 62 — the class register in two windows (2026-12-29)

The register was built and then exercised the way a class would use it: a real gateway, two real browser
windows, and the app served through the gateway so the browser and the API share an origin.

| Check | What was run | Result |
|---|---|---|
| Gateway build + tests | `go build -o /tmp/vclass-gateway .`, `go vet ./...`, `go test ./...` | 37 Go tests green, including 9 register cases |
| API over TLS | `curl` against `https://work-2…/api/gateway/attendance/s_a_demo1` on port 12001 | open `200`; check-in of `  রহিম   আহমেদ ` stored as `রহিম আহমেদ`; second check-in of the same name did not add a row; roll without a teacher token `401`; `mark` absent `200`; `/csv` `text/csv` with `Content-Disposition: attachment; filename=attendance-s_a_demo1.csv`; blank name `400` |
| Public read | `GET …/status` without a token | `{"open":true,"openedAt":…,"present":2}` — no names |
| Restart | killed and relaunched the gateway with the same `--data` | `attendance.json` reloaded; `/status` still `2` present, roll still open |
| Teacher panel | teacher view opened through the gateway with `?relay=…&room=s_a_demo1&token=teacher-a` | the panel showed `হাজিরা খোলা · roll open`, `2/3 উপস্থিত`, three rows (two ✓, one teacher-marked ✗) |
| Student check-in | student view `?view=student&relay=…&room=s_a_demo1`, typed `সাদিয়া`, pressed **হাজিরা দিন** | button turned green `✓ হাজিরা দেওয়া হয়েছে · checked in`, count `(4 জন)`, note `হাজিরা নেওয়া হয়েছে · you are marked present` |
| Teacher sees it | back to the teacher tab after the 4 s poll | `সাদিয়া` on the roll as a new name, `3/4 উপস্থিত` |
| Teacher correction | pressed her ✓ | row flipped to ✗, `2/4 উপস্থিত`, note `সাদিয়া অনুপস্থিত` |
| Close | pressed **হাজিরা বন্ধ · close roll**, reloaded the student tab | the check-in card was gone; a check-in after the close is a `409` (unit test `TestRegisterRefusesCheckInWhenClosed`) |

**Defects this run found, both fixed before the commit:** the student card inherited the dark `.card` surface,
so its label and button were dark on dark, and it sat in normal flow behind the "virtual teacher" badge; it
now has its own light top-right surface with explicit text colours. A background tab also never refreshed
the card because Chrome throttles its timer, so it now re-reads on `visibilitychange`.

**Not verified:** a class of 30+ checking in at once, a register on a second gateway replica (the snapshot is
one directory), and any identity claim — names are self-declared.

## Milestone 45 — Windows installer and app-window launch (2026-12-27)

The Windows release now has a per-user NSIS installer beside the portable zip. The launcher also stopped
ignoring `--app` on Windows.

| Check | What was run | Result |
|---|---|---|
| NSIS compile | NSIS 3.11 on Linux, `makensis packaging/windows/vclass.nsi` against a dummy `dist/V-Class` payload | `dist/V-Class-Setup-x64.exe` built; no script errors |
| Shortcut contract | script review | Desktop/Start Menu shortcuts run `vclass-server.exe --app`; the server finds `web/` beside the exe |
| Data preservation | script review | uninstall removes `$INSTDIR` and shortcuts, never `%USERPROFILE%\.vclass` |
| Browser candidates | `cargo test -p vclass-server app_launch_asks_for_a_chromium_app_window` | app launch passes `--app=URL`; non-app launch does not |
| Full gates | `cargo test -p vclass-server`, `cargo test -p vclass-core`, `go test ./...` | 12 server + 31 core Rust, 28 Go; green |
| Web | `npx tsc --noEmit`, `npx vitest run` | 537 tests in 42 files; green |
| Bengali ASR WER/CER | `services/ai` tests + `docs/06-delivery/test-reports/bengali-asr.md` | harness and 5-hour manifest gate tested; **no WER number published** because no model or corpus ships |
| Windows CI | `release-windows` run 52233584861 on `d125f36` | `V-Class-Setup-x64.exe` 29 MB and the portable zip 44 MB, 4,380 entries; verified `python/python.exe`, `python/Lib/site-packages/sympy`, `services/ai/vclass_ai/server.py`, `web/index.html` inside the zip |

Not verified: running `V-Class-Setup-x64.exe` on real Windows, launching it after install, uninstalling it,
SmartScreen behaviour and code signing. The local check used a dummy payload and NSIS on Linux; the real
artifact came from `windows-latest`. Milestone 52 added the bundled Python/SymPy payload; speech/TTS models are still not bundled.

## Milestone 44 — gateway quiz and class-feed snapshots (2026-12-27)

The Go gateway can now keep the active paper, its answers, the class feed and uploaded file blobs across a
restart when `--data` is set.

| Check | What was run | Result |
|---|---|---|
| Publish and answer | `POST /api/gateway/assessment/room-persist` then `/answer` with `x-vclass-token` | `200`; results showed 1 correct of 1 |
| Snapshot | `--data /tmp/vclass-gw-data` | `assessment.json` written with mode `0600` |
| Restart | stop the gateway, start it again against the same `--data` | the same quiz id, question and answer came back; `correct: 1` |
| Feed and file | teacher message + PDF upload, then restart | feed JSON and `feed-files/` blob loaded; download returned the same 35 bytes |
| In-memory default | existing gateway tests with no `--data` | unchanged; 28 Go tests green |
| Corrupt file | unit paths in `NewAssessmentAt` / `NewFeedAt` | invalid schema/room/quiz/file is refused, not silently emptied |

Not verified: several gateway replicas sharing one snapshot (the directory is per gateway), object storage,
virus scanning and a real class restart with a browser open. Those remain in `KNOWN_LIMITATIONS.md`.

## Milestone 43 — C++ ADPCM relay codec (2026-12-27)

The teacher audio relay gained a C++ IMA ADPCM encoder behind a Rust FFI. These checks exercise the
codec itself and the TypeScript decoder; a two-window listening test was **not** run.

| Check | What was run | Result |
|---|---|---|
| C++ round trip | `cargo test -p vclass-server audio_codec` with a 440 Hz/960-sample frame | 486 bytes for 1920 PCM bytes; correlation >0.99; 3 tests green |
| Malformed frame | empty, short and bad-index frames through the Rust wrapper | refused, no panic |
| Declared count | encode 320 samples, read the header | `Some(320)` |
| TypeScript decoder | `npx vitest run tests/audio.test.ts` with a hand-built header | 2 samples at the expected predictor; malformed frames null |
| Live SSE, ADPCM viewer | share → cookie → `GET .../stream?codec=adpcm`, then `POST .../audio` with a 960-sample PCM frame | `event: audio` arrived with `"codec":"adpcm"`; 1 viewer; `seq` matched |
| Live SSE, old PCM viewer | second stream without the query, same audio POST | `"codec":"pcm"` with the original base64 PCM; the two viewers did not share a codec |
| Full gates | `npx tsc --noEmit`, `npm test`, `cargo test`, `go test ./...`, `node scripts/check-free.mjs .` | 537 web in 42 files, 43 Rust, 28 Go; all green |

Not verified: a real two-window browser listening test with `?codec=adpcm`, perceived quality on a
low-end phone, and whether the 4× reduction is enough for a 100-student class (it is not the SFU/TURN
tier). The live check used curl against `target/release/vclass-server`, not a browser. Old links keep PCM,
so they are not affected.

## Milestone 41 — class feed, private submissions, exam camera (2026-12-27)

The Go gateway gained a room notice board and a private student inbox. A live smoke run used a fake
upstream on `127.0.0.1:7999` and the gateway on `127.0.0.1:8093`; the feed is gateway-only, so the
upstream was not involved in these checks.

| Check | What was run | Result |
|---|---|---|
| Teacher message | `POST /api/gateway/room/s_a_.../feed` with `x-vclass-token` | `200`; public `GET .../feed` returned the message |
| No teacher token | same POST without the token | `401`, nothing stored |
| Room isolation | read `s_a_...` and another room | the message appeared only in its room |
| Student inbox | `POST .../inbox` with a name and a link | `200`; `GET .../inbox` without token `401`; with token returned the private link |
| Private not public | `GET .../feed` after the student post | the student link did not appear |
| Teacher PDF | multipart upload of `%PDF` with token | `200`, `application/pdf`; `GET .../file/<id>` returned an attachment with `nosniff` and `no-store` |
| Student photo | multipart PNG without token | `200`, private; file without token `401`, with teacher token `200` `image/png` |
| Bad file | text upload | `415`; SVG is not in the allow-list |
| Exam camera flag | publish `mode: "exam"`, answer without/with `camera` | `400 exam answers need the camera on` / `200` |
| Tests | `go vet`, `go test -count=1 ./...`, `npx tsc --noEmit`, `npm test`, `npm run build` | 28 Go, 537 web in 42 files, 43 Rust; all green |

Not verified: a real two-device exam camera, a full class recording including student video, virus scanning
or image re-encode, and 100,000-teacher/1,000,000-student load. The exam camera gate is a UI rule, not
server-verified proctoring; local recording captures only the teacher's camera and microphone.

## Milestone 40 — sharded multi-room gateway (2026-12-27)

The Go gateway was extended from one upstream to a route file of shards. A live smoke run started two real
Rust servers (`VCLASS_ROOM_PREFIX=a/b`, ports 7801/7812, separate `--data` files) and the gateway on
`127.0.0.1:8091` with `/tmp/vclass-routes.json`. The gateway health response reported two shards; teacher A
created `s_a_af8c90cace105e8e`, teacher B created `s_b_9180f2564a79e87c`; both reached only their shard.

| Check | What was run | Result |
|---|---|---|
| Teacher token → shard | two fake upstreams, `x-vclass-token: teacher-a` / `teacher-b` | each request reached only its shard and carried that shard's Rust token |
| Room prefix → shard | `GET /api/classroom/s_b_<hex>/stream` without a teacher token | routed to shard `b`; share id was not used for routing |
| Join before a ticket | `POST /api/share/<id>/open?room=s_b_<hex>` | routed to shard `b` |
| Legacy room | `GET /api/classroom/s_<hex>/stream` | routed to the default shard |
| Route file | `New(Config{RoutesFile: ...})` with two shards and one teacher mapping | loaded and routed; invalid shard ids/URLs fail closed |
| Room prefix validation | `is_room` unit test | `s_a_<hex>` valid; malformed prefixes and `s_a_b_<hex>` rejected; old `s_<hex>` valid |
| Caps | Rust source/defaults | `VCLASS_MAX_ROOMS=4096`, `VCLASS_MAX_VIEWERS=1000`; quiz 4096 rooms / 2000 answers |
| Live share routing | `POST /api/share` as teacher-a/teacher-b, then `GET /api/share/<id>/info?room=` | `s_a_...` and `s_b_...` created on the right shard; info returned the matching share |
| Live join + stream | `POST /api/share/<b-id>/open?room=s_b_...`, publish state, `GET /api/classroom/s_b_.../stream` | ticket cookie set; `event: state` carried the published snapshot |
| Wrong-shard join | open A's id with B's room query | `404 unknown share link`; no cross-shard fallback |
| Tests | `go test -count=1 ./...`, `cargo test`, `npm test`, `tsc --noEmit` | 14 Go, 38 Rust, 492 web; all green |

Not verified: a 100,000-teacher/1,000,000-student load, camera media across shards, or a TURN/SFU tier. The
target is a fleet of shards plus an SFU/TURN tier; a single Rust process still has the caps above. The browser
mesh is unchanged.

## Milestone 39 — online gateway, two-way media, quizzes (2026-12-27)

Built `target/release/vclass-server` and the Go gateway, served `apps/web/dist` from the Rust server, and
put the gateway in front on `127.0.0.1:8081`. The gateway mapped teacher tokens `teacher-a`/`teacher-b` to
the Rust token and proxied HTTP + SSE. The checks below were run with `curl` and Go/Node tests; no camera or
microphone hardware was involved.

| Check | What was run | Result |
|---|---|---|
| Gateway health | `GET /api/gateway/health` | `200`, upstream `ok`, auth `on`, secure-cookie `on` |
| Static shell | `GET /` through the gateway | `200`; the built app was served |
| Teacher auth | `GET /api/commands` without/with `x-vclass-teacher-token` | `401` / `200`; the upstream saw the Rust token, not the gateway token |
| Query token | `GET /api/commands?token=teacher-a` | `200`; upstream token header still the Rust token |
| Share | `POST /api/share` through the gateway | public share, independent room/id |
| Student ticket | `POST /api/share/<id>/open` | ticket cookie issued; student stream stayed open |
| SSE | `GET /api/classroom/<room>/stream` | `event: state` delivered through the gateway |
| Student leave | `POST /api/share/<id>/close` without a teacher token | `200` (must stay public; pinned by a Go test) |
| Quiz | publish → student read → answer → teacher report | answers omitted from the student read; report showed the named answer |
| Quiz auth | publish without a teacher token | `401` |
| Tests | `go vet`, `go test -count=1 ./...`, `cargo test --release`, `npm test`, `tsc --noEmit`, `npm run build` | 14 Go, 38 Rust, 492 web; all green |

Not verified: a real two-device camera/microphone session, public-internet NAT traversal with TURN, browser
autoplay policy on a student device, and exam integrity. At this milestone the gateway was a single process;
ADR-051 later added shard routing. Its quiz papers are in memory and disappear on restart. The media path uses a free STUN URL on a non-private host and host
candidates on a LAN; there is no TURN or SFU.

## Milestone 37 — the Rust server, run as a portable folder (2026-12-27)

Built `target/release/vclass-server` and copied it with `apps/web/dist` to `/tmp/vclass-portable`; ran
`./vclass-server --port 7802 --host 127.0.0.1 --no-ai --no-open --token t --data /tmp/vclass-portable/class.sqlite`.

| Check | What was run | Result |
|---|---|---|
| Health | `GET /api/health` | `200`, `store:sqlite`, `share:ticket`, `ai:offline engine` |
| Static shell | Chromium on `/` | teacher view loaded, store meta injected, Bengali glyphs rendered |
| Share creation | `POST /api/share` and the share panel | public share, random room, revocable |
| Student link | `?view=student&room=…&relay=…%23s=…` | joined, board rendered, status **LAN · live** |
| Relay lease | two publishers | first `200`, second `409`; wrong token `401` |
| RTC signalling | viewer offer → teacher inbox → answer | `offer` and `answer` delivered; no-ticket offer `401` |
| Save + restore | Send `2x + 5 = 7`, Save, reload | `__resume` written, board restored with the equation |
| Tests | `npx tsc --noEmit`, `npm test`, `cargo test --release` | 487 web tests / 34 files; 37 Rust tests |

Defects found and fixed during this run:

- **The publisher posted a raw snapshot, but the server required `{seq, state}`.** Every publish was
  `400 snapshot must be an object`, so a student saw "waiting for the teacher" forever. The server now
  accepts the raw snapshot (or a wrapped one) and stores it.
- **A server share link did not carry the relay address.** A student on another device had no
  `localStorage` relay config, so `readRelayConfig()` returned null and the board never subscribed. The
  link now includes `relay=<origin>`; a test still asserts the share id never appears in the query.

Not verified here: Windows/macOS builds, a real second device (only this container's Chromium), a
password share through the UI, and the AI sidecar (SymPy is absent here, so `--no-ai` was used).

## Automated

Latest run (milestone 11 — autosave, live student window, name-based erase):

```
npx tsc --noEmit     # clean
npx vitest run       # 262 passed (14 files)
npx vite build       # ~1.4 s
cargo test --release # 15 passed (crates/vclass-core, the SQLite classroom store)
```

Previous run (milestone 10): 241 passed (13 files).

The first run of this log (milestone 2) had 73 tests in 5 files; the table at the end of this file lists
what was added and verified since.

Covered: Bengali/English/mixed intent parsing, ambiguity guards, mode separation, equation parsing
with Bengali digits, linear and quadratic solving with signs and fractions, dictation, selective
erase, undo/redo, snapshot save/load, board layout without overlap, "solve it" resolving to the
teacher's own problem, duplicate-solution guard.

## Manual, in a live browser

| # | Step | Result |
|---|---|---|
| 1 | Teacher view loads at `/?flow=N` | Cockpit renders: board, speech box, writing controls, maths, avatar controls, sessions |
| 2 | `প্রথমে সমীকরণটি লিখে নিই।` | Narrated sentence written as text; virtual teacher in the `write` pose |
| 3 | `x^2 + 5x + 6 = 0` | Rendered as KaTeX `x² + 5x + 6 = 0` (both sides kept) |
| 4 | `solve` (button and utterance `এটার সমাধান করো।`) | Board shows `Δ = b² − 4ac = 1`, `x = (−b±√Δ)/2a`, `x = (−5±1)/2`, `x = −2 or x = −3`; message is plain language, not raw LaTeX |
| 5 | `Erase last line` | Only `WB-000005` removed; the other four lines untouched; message names the erased object |
| 6 | `Undo` | Erased line restored |
| 7 | `Save` → full page reload → click the session | Board restored exactly (5 objects), footer confirms `Loaded Class …` |
| 8 | `Open student view` in a second window | Student window shows the same board and the same avatar, badge `AI-generated instructor`, hint `ক্লাস চলছে — Live`; no controls, no cursor |
| 9 | `এবার আমরা এটার সমাধান করি।` on an already-solved board | `the board already shows this solution — nothing rewritten`; nothing duplicated |
| 10 | Service worker (production build, `vite preview`) | `registered scope=…/`, cache `vclass-shell-v1` holds `/`, `index.html`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png` |
| 11 | Crash recovery: dictate `x + 2 = 5`, wait for the 900 ms autosave, reload the page | Board returns with `x + 2 = 5`, footer `1 object`, writing state still `Writing`, avatar still in the `write` pose |
| 12 | Student window that was already open during step 11 (never reloaded) | Picks up the teacher's restored board on its next 2 s sync request: same `x + 2 = 5`, same pose, `ক্লাস চলছে — Live` |
| 13 | Session list after autosave | The internal `__resume` slot is hidden; only explicitly saved classes are listed |

## Defects found by this run, and fixed

1. **Student window rendered nothing.** `Failed to execute 'postMessage' on 'BroadcastChannel':
   Channel is closed` — the sync channel was created in `useRef` and closed by React StrictMode's
   cleanup, then reused. Fixed by creating the channel inside the effect (both views) and guarding
   publishes in `sync.ts`. A student window with no teacher now says
   `শিক্ষকের জন্য অপেক্ষা… / waiting for the teacher` instead of showing a blank page.
2. **Blank windows hid their cause.** Added `ErrorBoundary` so a render failure is readable.
3. **Solving twice wrote a second copy of every line**, and a full board wrote over the top lines.
   Fixed: `Board.reveal` slides the surface instead of wrapping (`nextY` no longer resets to 70), and
   a solution whose answer is already on the board is a no-op.
4. **`এটার সমাধান করো।` failed with "an equation needs exactly one ="** after a solution, because the
   last equation-shaped object was the two-`=` answer line. Fixed by tracking the teacher's own
   problem statement (`Classroom.problem`, persisted in the snapshot) and resolving "it" against it.
5. **Rendered Bengali was tofu** (earlier session): the font stack listed Latin fonts first. Fixed with
   a bundled OFL Noto Sans Bengali `@font-face` scoped by `unicode-range`.

## Later runs (milestones 6–10)

Each row was driven in a live browser window on this machine; the commit for each is recorded in
`../PROJECT_STATUS.md`.

| Milestone | What was driven | What it showed |
|---|---|---|
| 6 — offline launcher | `npm start` in `apps/desktop` | served a build from a folder on `127.0.0.1`, correct MIME types, path escape refused, 7 integration tests spawn the real server |
| 7 — LAN classroom | teacher on `work-1` with `?relay=…&room=lan1&token=demo-lan-token`, student on the other host | the student host showed the live board; students can read, only the printed teacher token may publish |
| 8 — draw and point | `"একটা বৃত্ত আঁকো"` then `"এইটা দেখাও"` | a real circle object appeared and the avatar stepped beside it, arm raised; a maths sentence never became a drawing |
| 9 — lesson replay | two lines dictated, then `পুনরায় দেখুন` | 5 frames recorded; replay at frame 1 showed an empty board, frame 3 showed both lines, `ফিরে যাও` restored the live board untouched |
| 10 — two unknowns | `"এক্স যোগ ওয়াই সমান পাঁচ, এক্স বিয়োগ ওয়াই সমান এক — দুই সমীকরণ সমাধান করি।"` | the cases block, `remove y: (a₁b₂−a₂b₁)x = c₁b₂−c₂b₁`, `−2x = −6`, `D/Dx/Dy`, `x = 3`, `y = 2`, the check line and the green answer; a second window as a student showed the same board with no controls |

Defects these runs found and fixed, beyond the five at the top of this file:

6. **Bengali two-unknown speech stayed plain text.** `spoken.ts` refused a pair, so "এক্স যোগ ওয়াই সমান
   পাঁচ" was written as words. The guard now accepts a pair and finds the maths run inside a sentence
   that ends in prose, while a lone number (`একুশ`) is still prose.
7. **"Open student view" replaced the teacher's own window.** `window.open` fell back to navigating the
   current tab when the popup was blocked, and the class was gone from that window. It is now a plain
   `<a target>` link, which a browser opens beside the teacher page.
8. **An unreadable elimination step reached the board.** The first version of the pair solution wrote
   `(1)y·(−1) − (1)y·(1)` — correct algebra, useless to a class. Replaced with the cross-multiplication
   rule, the residual `−2x = −6`, and the determinants.

## Milestone 11 — a class that survives a reload and reaches a student window

Environment: `apps/desktop/server.mjs --root apps/web/dist --data /tmp/vc-D/classroom.sqlite`
on `127.0.0.1:12001`, fresh Chromium profile, one teacher page and one student page
(`?view=student`) in the same browser, both pointed at the launcher's SSE relay
(`&relay=http://127.0.0.1:12001&room=live2`).

| # | Step | Result |
|---|---|---|
| 1 | `solve` on `x^2 + 5x + 6 = 0` in the maths panel | 5 objects written; **within 3 s the autosave row held all 5 lines** (`revision 1`, snapshot 5 objects) |
| 2 | Full page reload of the teacher page | Footer `5 objects … Previous class restored`; the board came back exactly |
| 3 | `একটা ত্রিভুজ আঁকো ABC` then `ABC মুছে দাও` | 6 objects → 5; only the named figure disappeared |
| 4 | `লিখছি।`, `3x + 4y = 12`, `5x - y = 3`, then `3x + 4y = 12 মুছে দাও` | 7 objects → 6, no confirmation round-trip; the other line stayed |
| 5 | The student page after steps 3–4 | Same board: `5x − y = 3` present, the erased equation and the triangle gone, badge `AI-generated instructor`, hint `ক্লাস চলছে — Live` |
| 6 | `এখন বাংলায় লেখো।`, `সমীকরণটি সমাধান করি` (narration), `x^2 - 9 = 0`, `উভয় পাশে ২ দিয়ে গুণ করো`, `Now write in English`, `y = 3x + 1` | Narration wrote nothing; the equation, the multiply command and the English line each landed; language ended as `en` |
| 7 | Store read after step 6 | `revision 18`, snapshot 19 objects, `lang: "en"` — the autosave kept up with dictation, commands and language switches |
| 8 | Launcher started with no core binary in reach (`target/*/vclass-core` moved aside) | Prints `No classroom store found: classes stay in the browser`, `/api/health` reports `store: "unavailable"`, the page carries `<meta name="vclass-store" content="unavailable">`; a dictated line autosaved to IndexedDB and came back after a reload as `Previous class restored` |

Defects found and fixed by this run:

9. **Maths-panel results never reached autosave or the students.** `writeOutcome` painted the board but
   nothing notified subscribers, so a solved equation stayed invisible to the crash-recovery timer and to
   the relay. It now emits through the same path as speech. Regression tests: the maths panel reaches
   autosave and the class.
10. **An empty board could replace a real saved class.** The autosave wrote whatever the board held, so a
    reload that had not restored yet could overwrite the good snapshot with `objects: 0`. An empty board
    is now never autosaved, and a failed restore is reported to the teacher instead of a silent blank
    board.
11. **A spaced equation never matched the board.** Dictated lines are stored compact (`3x+4y=12`) while
    speech arrives spaced (`3x + 4y = 12`), so "…মুছে দাও" could not find its target. `findByLabel` now
    compares a whitespace-free form as well, the erase intent takes the phrase spoken before the verb,
    and the draw intent keeps the figure's own name (`ত্রিভুজ ABC`) so `ABC মুছে দাও` works. Vague
    targets ("সব", "অংশটা", "the selected one") still ask instead of guessing.
12. **A two-unknown equation was written with one letter renamed.** `y = 3x + 1` reached the board as
    `y = 3y + 1`: each side of the equation picked its own unknown. The letter count is now decided from
    the whole equation, so a two-letter equation is rendered as text instead of being silently folded
    into a single-variable polynomial.
13. **Store responses could come from the browser cache.** Session reads and writes now pass
    `cache: 'no-store'`, so a stale `404` (or a stale board) can never be handed to a restarted class.

## Not verified — do not assume

- Real microphone input. The `🎙 Mic` path uses the browser Speech API; a typed sentence exercises the
  same pipeline after transcription, but recognition accuracy for Bengali, English, and code-mixed
  speech has **not** been measured.
- Speakers other than the teacher. There is no speaker verification, so "student speech is ignored" is
  not enforced anywhere.
- Offline behaviour in a real offline condition (dev server served the app; the service worker was
  checked in a production preview, and the shell cached, but the machine was never taken offline).
- Two *machines*. The student link is `BroadcastChannel`, which is same-origin, same-browser-profile
  only.
- Load, latency, memory, and long sessions (more than ~15 board lines / one hour of dictation).
- Anything in `docs/` about servers, GPUs, costs, or global deployment: those remain design targets.
- Native Windows/macOS/Linux installers. The offline launcher serves a built folder from Node; there is
  no `Tauri`/`Electron` shell in this repository, and no installer has been built or run.
- Bengali speech recognition accuracy. Every spoken result in this log came from typed text through the
  same intent pipeline, plus the browser Speech API on a few utterances; no word error rate has been
  measured and no self-hosted model has been run.

## Milestone 12 — the optional AI service (SymPy), verified

Run in a fresh Chromium profile against the built app served by the launcher on port 12001, with the
Python service started by the launcher itself (`AI service: SymPy at http://127.0.0.1:8790`).

| # | Action | Result |
|---|---|---|
| 1 | Launcher started with Python + SymPy present | prints `AI service: SymPy at …`; `/api/health` adds `"ai":"sympy"`; the shell carries `<meta name="vclass-ai" content="/api/ai">` |
| 2 | Mathematics panel, `integrate` on `x^2 + 1` | board gains `∫x²+1 dx = C + x³/3 + x` and the check line `d/dx(x³/3+x) = x²+1`; badge reads `last answer: SymPy` |
| 3 | Spoken Bengali: `x^3 - 6x^2 + 11x - 6 = 0 এর সমাধান করো` | `সমাধান / solution …: x = 1, x = 2, x = 3` with the factorised step; the activity list holds exactly one entry (no false "not understood") |
| 4 | Spoken Bengali: `এই রাশিটির সমাকলন করো x^2 + 1` | solved through the service, message reads `C + x^3/3 + x` in plain text |
| 5 | Spoken English + Bengali: `2x + 3y = 13 ; 4x - y = 5 এর সমাধান করো` | `Simultaneous equations: x = 2, y = 3` |
| 6 | Student window opened after those actions | shows the same factorisation, roots, integral and check lines; no teacher controls; keeps the `AI-generated instructor` notice |
| 7 | Launcher started with `--no-ai` | prints `AI service: not started — … (the offline engine still answers)`; the panel badge reads `offline engine only`; the local quadratic path is unaffected |
| 8 | Student's browser calls `/api/ai/math` | refused with 403 by the launcher's proxy (covered by `apps/desktop/tests/ai-proxy.test.mjs`) |

## Milestone 13 — teacher-defined commands, verified

Run against the built app (`apps/web/dist`) served by the launcher on port 12001, driven through the
DevTools protocol in a real Chromium page. Every line below is an observed result, not an intention.

| # | Action | Result |
|---|---|---|
| 1 | Teacher view opened | the *Custom commands* panel lists the four shipped commands with the action each one performs (`number line আঁকবে (line)`, `expand চালাবে`, `"সূত্র" মুছে ফেলবে (আগে জিজ্ঞেস করবে)`, `শিক্ষক back যাবে`) |
| 2 | Said `সংখ্যারেখা আঁকো` | `drew a line (WB-000001)`; the board gained one object labelled `number line` |
| 3 | New command through the panel: name *শেষ অংশ মুছো / Erase the last part*, English alias `erase the last part`, action *erase by name* (`part`), destructive | saved as `TEACHER.CUSTOM.ERASE_THE_LAST_PART` version 1, listed with `"part" মুছে ফেলবে (আগে জিজ্ঞেস করবে)`, present in browser storage |
| 4 | Tester with `erase the last part` | `মিলেছে: TEACHER.CUSTOM.ERASE_THE_LAST_PART (100%) · "part" মুছে ফেলবে (আগে জিজ্ঞেস করবে)` |
| 5 | Wrote `part x^2 + 5x + 6 = 0`, then said `erase the last part` | asked `শেষ অংশ মুছো — করব? হ্যাঁ / না`; the board was unchanged |
| 6 | Said `হ্যাঁ` | `erased WB-000001`; object count 1 → 0, and only the named object went |
| 7 | Page reloaded | the teacher's command was still listed (5 rows) — the book survives a reload |
| 8 | New command with mixed aliases (`আজকের লক্ষ্যটা বলো`, `goal টা বলো`) and action *tell the class* | both aliases ran: `explanation to the class — nothing written`; the id derived from the name (`TEACHER.CUSTOM.STATE_THE_GOAL`) |
| 9 | Typing an English name in the editor | the id updated automatically to `TEACHER.CUSTOM.ERASE_THE_LAST_PART` before saving |
| 10 | Student window opened on the same room | no command panel, no teacher speech box, no *Send* button, no storage-mutating path; the `AI-generated instructor` notice remains |
| 11 | `npm test` in `apps/desktop` | 11 tests: the 5 AI-proxy cases and 6 teacher-authority cases (LAN student refused, cross-origin refused, wrong token refused, teacher token accepted, loopback accepted, reads open) |

| 12 | Two teacher windows on one room (the stale-tab defect from the audit) | while the owner was active the relay answered the second window `409 {"error":"another teacher window is publishing…"}`; after the 10-second lease expired the rival took the room; the old tab's next publish left `seq` frozen, and the teacher saw *"another teacher window is live in this classroom — close it, or share a different room"* in the activity list while the local lesson kept running |

Not verified in this milestone, and not claimed: partial-prefix matching (a truncated alias does not fire),
multi-step macros, institutional packs over a network, and any latency figure for command resolution beyond
the unit-test scale. The publisher lease is a courtesy between cooperating pages — the token, not the lease,
remains the authority boundary.

## Milestone 14 — the command book survives the browser (verified 2026-12-27)

Run against the built app served by the launcher (`node apps/desktop/server.mjs --root apps/web/dist`), fresh
SQLite file, one Chromium controlled over the DevTools protocol.

| Step | What was done | What was observed |
|---|---|---|
| 1 | `GET /api/commands` with the teacher token | `{"commands":[]}` |
| 2 | `POST /api/commands` with one record | `outcomes: [{status: "stored", version: 1}]`, and the next `GET` returned it |
| 3 | Same POST with the same version and different words | refused: `already stored at version 1 with different content; bump the version` |
| 4 | `GET /api/commands` from a non-loopback address with a foreign `Origin` | `403 only the teacher may read or change the command book` |
| 5 | Opened the teacher page, created a command in the editor (বাংলা name + English aliases) | `localStorage` gained `TEACHER.CUSTOM.MARK_THIS_EXACT_LINE`; two seconds later the file did too; the panel line read “1 পাঠানো হলো / sent · 7 মিলে গেছে / in step” |
| 6 | `localStorage.clear()` + service worker/caches cleared + reload | the book came back with **all 7 commands**, including the three created in earlier sessions: “7 মিলে গেছে / in step” |
| 7 | Typed “mark this exact line” (the offline speech path) | activity log: `already writing; continuing the same task · custom command TEACHER.CUSTOM.MARK_THIS_EXACT_LINE` — the file-restored command matched and executed |
| 8 | A fresh tab, nothing copied by hand | `book_has_custom` listed all four teacher commands before any editing |

Defects this found and fixed:

- **The service worker cached the launcher API.** Its cache-first rule applied to every same-origin GET, so
  `/api/commands` and `/api/sessions` could be frozen at their first response (`Cache-Control: no-store` on
  the server does not help — `caches.match()` ignores headers). `/api/` now bypasses the worker; a test pins
  the rule.
- **A stale core binary hung every new op for 5 s.** `findCore` prefers `target/release/vclass-core`; an
  older release answered `commands_list` with `id: 0`, which the client matched against nothing. It now fails
  the waiting call immediately with the core's own error.
- **CORS would have blocked a cross-origin teacher page.** `x-vclass-publisher` was missing from
  `Access-Control-Allow-Headers` and `DELETE` from the allowed methods.

## Milestone 15 — a spoken sentence becomes a graph (verified 2026-12-27)

Run against the built app (`npx vite build`) served by the launcher on a **fresh** SQLite file, one Chromium
controlled over the DevTools protocol: a teacher tab and a student tab (`?view=student`) on the same room.

| Step | What was done | What was observed |
|---|---|---|
| 1 | Fresh classroom, nothing drawn | teacher board 0 plots, student 0 plots |
| 2 | Typed `এক্স স্কোয়ার বিয়োগ চার এর গ্রাফ আঁকো` in the teacher box | reply `plotted y = x² − 4`; the board gained a `.board-plot` group with 241 curve segments, 16 axis/grid lines, Bengali tick labels `−৬ −৪ −২ ২ ৪ ৬` on both axes and `০` at the origin, caption `y = x² − 4` |
| 3 | Same moment, student window | the graph appeared **69 ms** after the teacher's dispatch, across the LAN relay, with no teacher controls and the `AI-generated instructor` badge |
| 4 | Typed `দুই এক্স যোগ এক এর গ্রাফ আঁকো`, then `তিন এক্স কিউব বিয়োগ এক্স এর গ্রাফ আঁকো` | `y = 2x + 1` and `y = 3x³ − x` drawn; teacher-to-DOM 5.5 ms and 6.0 ms (first graph 21.4 ms) |
| 5 | `গ্রাফটা দেখাও` | `pointing at WB-000002`; the avatar moved from x≈38 px to x≈8 px, facing the board, pose `point` |
| 6 | `গ্রাফটা মুছে দাও` with two graphs | refused with a question — `"গ্রাফটা" matches 2 objects; they are highlighted — say the object ID or erase again…`; both stayed |
| 7 | `WB-000002 মুছে দাও` | `erased WB-000002` — exactly one graph removed |
| 8 | `বাকি গ্রাফটা মুছে দাও` (one graph left) | erased; board empty |
| 9 | Reload after drawing (earlier run, 5 graphs) | `Previous class restored`, all 5 graphs back with their captions; the file held 241 points and the window per graph |
| 10 | `GET /api/sessions/__resume` | `revision 7`, `objects: 5`, each `plot` with `points: 241`, window `[-6, 6, -6.4, 6.4]` for `x^2-4` and `[-6, 6, -13.4, 15.4]` for `2x+1`; erased graphs stay as `deleted: true` tombstones |
| 11 | Full test suite | `tsc --noEmit` clean, **366 web tests in 22 files** green (24 new: 13 engine, 14 classroom/command) |

Engine cost measured in the test runner: `plotFunction` 0.64 ms per graph, `classroom.say('…গ્રাফ আঁকো')`
4.3 ms, snapshot 0.06 ms / 4 KB, restore 0.15 ms.

Measurement note: the first numbers taken from a **background** tab read 658–995 ms. That was Chrome clamping
timers in hidden tabs, not app latency — measured again with the teacher tab activated and microtask polling it
is 5–21 ms. Any future latency figure must state which tab was in front.

Defects this found and fixed:

- **The log told the teacher to "say the object ID", and no lookup understood an id.** `extractQuotedLabel`
  matched `WB` out of `WB-000003` (the id was `[A-Z]{1,6}` then digits) and `Board.findByLabel` compared only
  labels and text. Both now understand `WB-000003`, so the advice in the ambiguity message works.
- **A natural Bengali noun broke every lookup.** "গ্রাফটা", "বৃত্তটা" carry a definite suffix the label does not,
  so pointing and erasing failed on the most natural sentence. `engine/nouns.ts` maps a named kind
  (graph, circle, triangle, rectangle, arrow, line, equation) to a filter, used only when the exact and
  substring passes found nothing — and several objects of that kind still produce a question.

Not verified in this milestone, and not claimed: non-polynomial functions (the parser owns polynomials only),
a spoken x-range or zoom, tangents/asymptotes/shading, and any recognition accuracy for the microphone path —
this run used the typed path, which is the same intent engine.

## Milestone 16 — a share link the teacher can actually end (verified 2026-12-27)

Run against the built app served by the launcher (`node apps/desktop/server.mjs --root apps/web/dist`,
fresh SQLite file, port 12009), one Chromium over the DevTools protocol: a teacher tab and a student tab.

Before the change, on a separate fresh launcher (port 12005):

```
$ curl -o /dev/null -w '%{http_code}' -X POST .../api/classroom/secret-room/state   → 401   (publishing was protected)
$ curl -N .../api/classroom/secret-room/stream                                     → 200, ": v-class classroom stream"
```

| Step | What was done | What was observed |
|---|---|---|
| 1 | `GET /api/health` | `{"ok":true,…,"share":"ticket"}` — the launcher advertises enforced shares |
| 2 | Opened the teacher page, typed the printed token into the share panel, *Save relay* | relay address was prefilled with the launcher's own origin; panel showed `relay live · #1` **without a reload** (the publisher follows the saved settings) |
| 3 | Chose *পাসওয়ার্ড*, set `ক্লাস২০২৬`, *Create share link* | link `http://127.0.0.1:12009/?view=student&room=s_b701931a4c1c8c3e#s=664dcc13842b947c` — room in the query, id only in the fragment; session list showed `s_b701931a4c1c8c3e · live · 0 watching · password` |
| 4 | Said `লিখছি।` then `দুই এক্স যোগ পাঁচ সমান সাত` | teacher board: 1 object, 1 KaTeX node |
| 5 | Opened the link in a second tab | password gate (`পাসওয়ার্ড দিন / class password`), *no* board |
| 6 | Typed a wrong password | `wrong classroom password` — the launcher's own message, not a client guess |
| 7 | Typed the right password | gate closed; hint `ক্লাস চলছে — Live · LAN` |
| 8 | The student board | 1 object, 1 KaTeX node mirrored; `controls: 0`; badge `AI-generated instructor`; tag `shared link · 664dcc… · s_b7019…` |
| 9 | `fetch(room + '/stream')` **from the student page** (has the ticket) | `200`, first frame `event: state {"seq":3,…}` |
| 10 | `fetch` a different room's stream from the same page | `401 {"error":"this classroom needs a share link from the teacher"}` |
| 11 | Teacher clicked *Stop sharing — revoke this link* | teacher panel: `শেয়ার বন্ধ · 1 জনের স্ক্রিন থেকেও বন্ধ হয়েছে / stopped · 1 viewer(s) disconnected` |
| 12 | Student page, no reload | `শেয়ার বন্ধ / sharing ended` — `the teacher stopped sharing this class` (the relay's `event: closed`, not a hung reconnect) |
| 13 | Student page reloaded | still `sharing ended`; the stream answered `403 {"error":"the teacher stopped sharing this class"}` |
| 14 | Teacher kept teaching (`তিন এক্স বিয়োগ এক সমান শূন্য`) | board went from 1 to 2 objects — the local lesson never depended on the share |

```
$ curl .../api/classroom/s_9988776655443322/stream                → 401 this classroom needs a share link
$ curl .../api/share/<id>/info                                    → mode/hasPassword/authorized, no hash, no salt
$ curl -X POST .../api/share/<id>/open -d '{"password":"ভুল"}'    → 401 (8 tries/5 min → 429)
```

Defects found and fixed while verifying:

- **The publisher ignored a share created after page load.** `TeacherView` read the relay config once on mount,
  so the first launcher run mirrored an empty board to the new room. `saveRelayConfig` now notifies, and the
  publisher restarts with the new room (step 2 proved it).
- **The room was `s_` + the share id**, so the capability was printed in the query string of every student
  link. Room and id are now independent randoms (test: the query must not contain the id).
- **A refused publish was invisible when the panel was closed by scroll** — the panel now prints the
  launcher's reason (`relay refused the class (401) …`) instead of only freezing.

Not verified in this milestone, and not claimed: accounts or per-student identity, a cross-origin student
page using the ticket cookie, an audit log of joins, and any WebRTC media path.

**Current implementation note:** share definitions now persist in a mode-0600 JSON sidecar beside the
classroom database. A launcher restart closes active streams and invalidates their tickets; an unexpired
original share link can obtain a fresh ticket and rejoin. See ADR-025 for the persistence and recovery
details.

## Milestone 17 — install it on a laptop or desktop

Verified on 2026-12-27 on this machine (Linux, Node 24, headless Chromium).

| Step | Command | What was measured |
|---|---|---|
| Clean install | `npm ci` in a fresh clone | 1.7 s with a warm cache, 2.6 s with an empty cache; `node_modules` 107 MB |
| Build | `npm run build` | 4.4 s, `dist` 3.7 MB (app shell, service worker, Bengali font) |
| Install | `node install.mjs --no-build` with `HOME=/tmp/vc-home-test` | wrote `~/.local/bin/vclass` (0755) and `~/.local/share/applications/v-class-classroom.desktop` |
| Launch | the written `~/.local/bin/vclass` | server answered in **393 ms**; found the SQLite store; printed token and LAN address |
| Hardware report | `curl /api/system` | `200` on loopback with `linux 6.8.0 x64`, `AMD EPYC 9B14`, 4 cores, 15.6 GB; **`403`** on the LAN address |
| Card | teacher sidebar | "This computer | 4 cores · 15.6 GB RAM | classroom: আরামে চলবে / comfortable | maths: comfortable | voice: এখনো নেই / not built yet" |
| Board sync | publish → student SSE | median **0.6 ms** (n=20, max 1.1) on localhost |
| Dictation | Enter → new board object | median **8 ms** (7–15) |
| Maths | cubic through the local SymPy service | **172 ms** end to end (134 ms first call, 2–5 ms after) |
| Animation | requestAnimationFrame during writing | 180 frames in 3 s = **60 fps**, p95 16.8 ms, no dropped frames |
| Memory | launcher + AI sidecar | 81 MB + 59 MB RSS |

Honest limits of this verification: no display, so the app window (`--app=`) could not be seen opening —
only the command it would run was tested; no Windows or macOS machine was available, so those launchers
are covered by unit tests over the exact paths and contents, not by running them; LAN latency was not
measured across a real network, only on loopback.

## Milestone 59 — the smart board, verified in a live window

Verified on 2026-12-29 on this machine (Linux, Chromium, dev server on port 12000).

| Step | What was checked | Result |
|---|---|---|
| Theme | toolbar chip + `থিম বদলাও` | white → black → green → navy; text follows the ink (chalk on dark, navy on white) |
| Ink on a dark board | restored class from before the change | the old dark default is dropped on load; the heading is now chalk-white |
| Duster | `ডাস্টার · Duster` + a drag | the dragged-over object disappeared as one undo step |
| Chalk | `চক · Chalk` + a drag | a `stroke` object in the theme ink, saved with the class |
| Clear board | toolbar button, then `বোর্ড পরিষ্কার করো` | the button wipes at once; the voice asks "মুছে ফেলব? হ্যাঁ / না" and only then clears, scroll back to 0 |
| Triangle | `ত্রিভুজ আঁকো ৩, ৪, ৫ সেমি` | vertices A, B, C; labels 3 cm / 5 cm / 4 cm outside the sides; right-angle mark at A |
| Formula | `1/f = 1/v + 1/c` | three book fractions, KaTeX on screen |
| PNG export | `Export PNG` | 2560×1440, board only, no editor chrome; Bengali heading and fractions both render |
| Tests | `npm test` | 726 tests in 53 files, 717 green, 9 skipped (server-dependent) |
| Build | `npm run build` | exit 0 |

Honest limits: the duster and chalk were exercised through the engine's tests and by hand in the browser,
not by an automated pointer drag (the browser harness here has no drag gesture); the exported PNG was
checked by eye, not by a pixel diff.

## Milestone 60 — wallpaper, side notes and discussion/write, verified in a live window

Verified on 2026-12-29 on this machine (Linux, Chromium, dev server on port 12000).

| Step | What was checked | Result |
|---|---|---|
| Wallpaper | toolbar chip, twice | grid → ruled → dots; horizontal rules drawn on the green board; the surface wiped in, not flashed |
| Persistence | full reload | the ruled wallpaper and the note came back with the class |
| Spoken note | `নোট লেখো: কাল পরীক্ষা — অধ্যায় ৭ (লেন্স)` | a sticky card at (560, 96), two lines, pin on top, dark ink on the card |
| Note erase | duster over the card | the card is gone as one undo step (engine test) |
| Discussion | `আলোচনা · Discussion` | chip `Writing` → `Paused`, dictation off, avatar turns to the class |
| Write | `লেখা · Write` | writing resumed, dictation on |
| Undo | top bar `↶ Undo` | 4 objects → 3: the note left the board, message "undo" |
| Redo | top bar `↷ Redo` | 3 → 4: the same note came back, and the export below contains it |
| PNG export | `Export PNG` | 2560×1440 board-only image with the ruled wallpaper, the triangle and the note |
| Tests | `npm test` | 738 tests in 54 files, 729 green, 9 skipped (server-dependent) |
| Build | `npm run build` | exit 0 |

Defect fixed while verifying: a press on empty board hit the surface `rect` instead of the `svg`, so the
duster, the chalk, the rubber band and the note click never started from a real click. The surface now
carries `data-board-surface` and `tests/board-tools.test.ts` dispatches the pointer event on that rect
(jsdom), which is the path a browser takes.

Honest limits: the note composer's text box was not typed into in a live window (the harness clicks
elements, not board points); its path is covered by the surface-click test plus the spoken note. The wipe
animation was watched by eye.

## Milestone 76 — the virtual phone: a small board, a movable line, and the offline lock (verified 2026-12-30)

Checked in Chromium at 390 × 844, DPR 2, `isMobile`, `hasTouch`, against the production bundle
(`npm run build`, `vite preview` on port 4173), with a finger through `Input.dispatchTouchEvent`.

| Step | What was checked | Result |
|---|---|---|
| Offline lock | open `/` with no classroom server | the password card was the first screen; `.offline-lock` present, no `.board-svg` |
| Wrong password | type a wrong string and submit | nothing opened; the card stayed and showed `ভুল পাসওয়ার্ড · wrong password` |
| Teacher password | type the teacher password | the board appeared, the lock disappeared, the unlock is in `sessionStorage` |
| Phone layout | measured the first screen | top bar **51 px** (was 751 px), board stage **374 × 210** at y = 63, page `scrollWidth` = 390 (no horizontal page overflow); the tool strip is first and scrolls inside itself |
| Three prose lines | typed `write alpha line`, `write beta line`, `write gamma line` | **one** text object, `alpha line\nbeta line\ngamma line`, box `[80, 60, 360, 127]` |
| Drag one painted line | hand tool; finger from board (200, 120) to (480, 250) | the block split into three; `alpha` stayed at y = 60, `gamma` stayed at y = 146, only `beta` moved to `[356, 236]` |
| Pick one line out of many | hand tool; a finger band from board (10, 112) to (470, 140) over `beta` | the band split the paragraph into three and selected **1 বাছা · selected**; only `beta` had the selection box; the toolbar right arrow moved it x 80 → 120 while `alpha` and `gamma` stayed |
| Move two chosen lines together | a second band from (10, 110) to (520, 200) over `beta` and `gamma`, then the right arrow | **2 বাছা · selected**; both moved +40 (beta 120 → 160, gamma 80 → 120) and `alpha` stayed at 80 |
| One undo | top bar `↶ Undo` | the three objects became the original paragraph again, box `[80, 60, 360, 127]` — the detach and the drag are one step |
| Several chalk lines | three finger strokes, rubber band over the first two, drag the first | the two selected strokes moved by +120 / +80 board units; the third did not move |
| Tests | `npm test` | **878 green** in 74 files, 9 `session-store` cases skipped (no built Rust server) |
| Build | `npm run build` | exit 0 |

Evidence images: `.agent_tmp/phone-2026-12-30/final-6-band.png` (one line chosen),
`final-7-band-moved.png`, `final-8-band-two.png` (two chosen lines moved together).

Honest limits: this is phone **emulation** in Chromium, not a real Android phone, and the APK was not
rebuilt for this run. The offline password is a UI gate, not encryption: the digest ships in the bundle
and a teacher who can edit the page can bypass it. Bengali handwriting was not recognised in this run
(the phone's browser recogniser is not part of this check); the prose lines came from the typed box.

## Virtual Android device — install, first screen, offline gate (2026-12-31)

- **Device:** AVD `vclass30`, Android 34 x86_64, 1080 × 1920, launched with `-no-window -no-audio
  -gpu swiftshader_indirect -no-snapshot -no-boot-anim -accel off`.
- **Host limit:** the container exposes no `/dev/kvm`, so QEMU runs in software TCG. This run stayed
  responsive; a previous `vclass34` run raised a System UI ANR after the first screen.
- **APK:** version `1.6` (versionCode 7, 6.3 MB, debug-signed) was built locally with Gradle 8.7 from
  `main`; CI run `52896878797` had already built the 1.5 APK from `ed8697a`. The old signature did not
  match the locally signed copy, so it was uninstalled first; `adb install` then answered `Success`, and
  `am start -n dev.vclass.app/.MainActivity` opened the role screen in Bengali and English with
  `version 1.6` printed at the bottom. The APK is attached to release
  `android-1.6-preview` as `V-Class-android-1.6.apk`.
- **Offline gate:** tapping **অফলাইন ক্লাস · Offline class** opened the password card. A wrong password
  showed **ভুল পাসওয়ার্ড · wrong password** and left the board closed; the counter read `1 / try`. The
  correct password was not typed into the emulator log; `tests/offline-lock.test.ts` covers the accepted
  path with a disposable digest, and the shipped digest is the real teacher password's PBKDF2-SHA-256 (ADR-088).
- **Not verified:** a full offline-class lesson on the emulator, a physical phone, a pen, and the
  camera/microphone path. The gate is a teacher lock, not encryption: the digest ships in the bundle and
  anyone who can edit the page can bypass it.

## Windows installer — install and server smoke test in CI (2026-12-30)

The `release-windows` workflow now does more than build the artifacts. After `makensis` it runs the
per-user installer silently (`V-Class-Setup-x64.exe /S`), checks that `%LOCALAPPDATA%\V-Class` contains
`vclass-server.exe`, `web/index.html`, `python/python.exe` and `services/ai/vclass_ai/server.py`, starts
the installed server with `--no-open --no-ai --no-store`, and calls `GET /api/health` before stopping it.
This is a real Windows install + startup check on a `windows-latest` runner; it is **not** a GUI run and
does not open a browser. The installer remains unsigned. **Result:** run `52832052420` (commit
`ef4190f`, 2026-12-30) completed green; the installed server answered
`{"ai":"offline engine","ok":true,"rooms":0,"share":"ticket","store":"unavailable","viewers":0}`.
Run `52877380568` rendered the installed page with headless Edge at 1280×800 (269,846-byte PNG). Run
`52897365260` repeated the whole check on `main` after the Go/Rust upgrades: installed health
`{"ai":"offline engine","ok":true,"rooms":0,"share":"ticket","store":"unavailable","viewers":0}` and
a 1280×800, 270,710-byte UI render. A missing asset or CSP break therefore cannot pass silently. The
installer is still unsigned and this is not a GUI click-through.

## 2027-01-01 — the board's fan-out, measured

`services/gateway/cmd/loadtest` creates a share on a real classroom server, opens N real student streams with
the ticket cookie, publishes 20 stamped snapshots through the real teacher token, and reports the percentile
latency of the whole path (publish → fan out → parse). One shard, loopback, release build:

| viewers | streams opened | snapshots received | dropped | p50 | p95 | p99 | max |
|---|---|---|---|---|---|---|---|
| 100 | 9 ms | 2000 | 0 | 1.06 ms | 1.62 ms | 1.82 ms | 1.91 ms |
| 300 | 30 ms | 6000 | 0 | 2.14 ms | 4.02 ms | 5.22 ms | 5.38 ms |
| 500 | 54 ms | 10000 | 0 | 3.06 ms | 3.98 ms | 5.76 ms | 5.99 ms |
| 1000 | 1.14 s | 10000 | 0 | 5.42 ms | 7.54 ms | 8.28 ms | 8.90 ms |

This is the **board, the quiz, the register and the feed** — the SSE path. It is not a media test: WebRTC
camera and microphone traffic has its own path and still no load run, so "100 students on video" remains
unproven. CI job `load` re-runs the 100-viewer case and fails on a dropped snapshot.
