<img src="assets/icon-256.png" width="96" alt="V-Class">

# V-Class

**A live classroom where a real teacher speaks, and an AI-generated virtual teacher does the teaching
on a shared board.**

The real teacher stays in charge: they speak naturally in Bengali, English, or a mix, and the virtual
teacher walks to the board, writes, erases selectively, draws, points, and lip-syncs — in sync for
every student in the room.

---

## Status — read this first

| | |
|---|---|
| **Phase** | 1 complete (design + cost model) · 2 in progress — a **running, offline-capable classroom** in `apps/web`, a Rust local server in `crates/vclass-server`, and an optional **Go internet gateway** in `services/gateway` |
| **Code** | TypeScript: teacher view, student view, board engine, intent parser, spoken-mathematics normaliser, exact maths solver (one unknown and linear pairs), **teacher-defined voice commands** (registry, editor, packs), share links + QR, lesson replay tape, LAN relay, offline shell. Rust: the local server (`crates/vclass-server`) and the classroom file (`crates/vclass-core`). Go: the online gateway, shard routing, teacher-token mapping, quiz/exam API and room feed/file uploads (`services/gateway`). Python: an optional SymPy service (`services/ai`) |
| **Verified on this machine** | Offline ASR request path exercised with a fake recogniser (the source checkout has no model; the Windows workflow optionally bundles the 357 MB int8 graph); 893 web tests in 75 files (all green, including the server-dependent cases), 57 Go gateway tests and 50 Rust workspace tests run green here; the Python (57 cases) suite needs SymPy and is run in CI; teacher→student sessions driven in live windows; save → reload → restore; spoken Bengali dictation written and solved; a spoken pair of equations solved and mirrored to a student window; a Bengali cubic and an integral solved through the local SymPy service; a teacher-created command ("erase the last part") matched, confirmed with হ্যাঁ and erased exactly one object, and surviving a reload; password share link gating and mirroring; drawing and pointing by voice; a real number line and an arm that aims at the line it wrote; LAN relay to a second host; lesson replay scrubbed and returned to live; the Rust server serving a build from a folder; the Go gateway proxying static files, teacher-token APIs, SSE state and a public student ticket; a quiz published, answered and reported through the gateway; a gateway restart reloading the quiz, class feed and uploaded PDF from `--data`; two-way RTC signalling with a control message; teacher messages/links/PDFs and private student messages/photos through the gateway room feed; a live SSE audio post split into a C++ ADPCM frame for one viewer and PCM for an old viewer; LiveKit 1.9.0 started and the gateway returned read-only student, teacher-admin and student-camera SFU tokens against it. Details in [`PROJECT_STATUS.md`](PROJECT_STATUS.md) |
| **CI** | GitHub Actions `verify` — six jobs on every push to `main`: free-only gate, web (tsc, tests, build), Go gateway, Rust server, Python service, Rust core. The server job runs `cargo test -p vclass-server` and a release build. `release-windows` builds the portable zip and the NSIS installer, silently installs it on `windows-latest`, checks `/api/health` and renders the installed page with headless Edge at 1280×800 (run `52877380568` green); `android` builds the debug APK. |
| **Not verified** | no GUI browser window is opened on Windows (the installer + server startup are smoke-tested in CI), and real-device audio and camera (the PCM codec, relay fan-out and WebRTC signalling/glue are unit-tested, but no two-device listening or camera test was run), a public-internet media path with TURN or an SFU (the gateway and STUN path were exercised on loopback only), the 3D renderer beyond this container's Chromium (the rig is unit-tested and the scene was watched here, but not on Windows/macOS, low-end GPUs or student devices), a real two-device exam-camera session or a full class recording (the camera gate is client-asserted and recording is teacher-side only), and every accuracy figure, latency target, price and capacity claim in `docs/` — those are **targets and assumptions** |

It is genuinely usable software, with honest edges: no accounts, no bundled ASR model, no bundled offline TTS, an
energy-envelope lip-sync (unit-tested, not measured on a real device), a low-poly 3D avatar watched only in
this container's Chromium, internet media that still needs a TURN server or SFU on strict NATs, at most two unknowns and only linear pairs in the maths engine; a share link can be revoked, but a
password a student already knows cannot be un-known. The Go gateway shards rooms across Rust processes; its quiz/exam state
and class feed persist only when `--data` is set, the snapshot is one directory per gateway rather than a
shared fleet store, and a single Rust shard still caps rooms/viewers. Launcher share definitions persist across restarts, while active streams
and browser tickets do not. Each is listed with its plan in [`PROJECT_STATUS.md`](PROJECT_STATUS.md) and
`apps/web/README.md`. Do not treat the documents as evidence that a missing feature works.

## Install it on your laptop or desktop

The Node launcher and the Electron shell are gone. One Rust binary, `vclass-server`, serves the built
classroom, the relay, share tickets, saved classes and the optional AI proxy.

- **Windows installer:** run `V-Class-Setup-x64.exe` from the release. It installs per-user, creates
  Desktop/Start Menu shortcuts, registers an uninstaller, and preserves `%USERPROFILE%\.vclass` on
  uninstall. It is unsigned, so SmartScreen warns.
- **Windows portable:** unzip `V-Class-windows-x64.zip` and run `start.bat`. Both Windows artifacts
  carry an embeddable Python 3.12 + SymPy, so the optional calculus/cubic service works without a
  separate Python install.
- **Anywhere else (or from source):** build the web app and run the Rust server. No Node runtime is
  needed after the build; no Python is needed for the core classroom.

```bash
git clone https://github.com/shahrukh275/V-class.git
cd V-class/apps/web && npm install && npm run build
cd ../..
cargo build --release -p vclass-server
./target/release/vclass-server --root apps/web/dist --app
```

The server opens the classroom in a browser **app window** (no tabs, no address bar) when Chromium,
Chrome or Edge is installed, and prints the teacher token plus the address students should open.

Hardware is detected, not assumed: **Class → This computer** reports the machine's profile (`low`, `balanced`,
`high`, `advanced`), its budgets, and the honest verdict for the voice layer (*not built yet*).

The Windows workflow publishes both a per-user NSIS `V-Class-Setup-x64.exe` and a portable zip. There
is no Tauri bundle or macOS/Linux installer; do not claim otherwise.

## Run it without installing

```bash
cd apps/web
npm install
npm run dev      # http://localhost:12000  — teacher view
npm test         # 893 tests
npm run build    # production build + offline shell
```

No internet in the classroom? Run it from the built folder:

```bash
cargo run --release -p vclass-server -- --root apps/web/dist --app
```

Students on the same Wi-Fi open the address it prints (`http://192.168.x.x:7777/`) and watch the live
board on their own phones — the teacher's window publishes to the relay with the printed token. Board
traffic stays on the LAN. For a class across the internet, run the Go gateway on a TLS host; see
[`services/gateway/README.md`](services/gateway/README.md). If the teacher enables browser speech recognition, that browser
may send microphone audio to its own speech provider; V-Class does not store microphone audio.

Open the teacher view, press **শুরু / Start**, then type (or speak) into the box:

```
আমি লিখতেছি।            → the virtual teacher walks to the board
x^2 + 5x + 6 = 0        → written as a rendered equation
এটার সমাধান করো।        → Δ, the formula, the substitution, then x = -2 or x = -3
ABC মুছে দাও।           → erases only the line labelled ABC
```

More of the same, all by voice or typing:

```
দুই এক্স যোগ পাঁচ সমান সাত        → 2x + 5 = 7, written as a rendered equation
তিন ওয়াই বিয়োগ চার সমান আট       → 3y - 4 = 8, then সমাধান করো → y = 4 in four steps
two plus three equals five       → 2+3=5
বোর্ডে লেখো: একুশ                 → 21 (Bengali number words, 0-99 and beyond)
একটা বৃত্ত আঁকো                   → the avatar draws a circle the class can refer to
এইটা দেখাও                        → the avatar steps beside it and points
এক্স যোগ ওয়াই সমান পাঁচ, এক্স বিয়োগ ওয়াই সমান এক
    — দুই সমীকরণ সমাধান করি।      → x + y = 5, x − y = 1 solved: D, Dx, Dy, x = 3, y = 2, checked
পুনরায় দেখুন                       → scrub the lesson back frame by frame, then return to live
```

**Share with students** builds a link and a QR code on the device: public, password, or time-limited.
Opening the link asks for the password, then shows the same board, same teacher, no controls, no cursor.


## The one design decision that matters

A photoreal digital human that walks, writes, and lip-syncs in real time, personalised from a teacher's
photos, needs a GPU per handful of viewers and a licensing review before the first line of code. So:

| Tier | What it is | Cost per student-hour | In MVP? |
|---|---|---|---|
| A | 2D composited | ~0 | no |
| **B** | **stylised 3D, rendered in the browser** | **0** | **yes** |
| C | neural photoreal head | ~$0.005–0.075 | premium add-on, licensing-gated |
| D | MetaHuman + Pixel Streaming | ~$0.11 | Enterprise only |

Teaching behaviour (walk, point, write, erase, gaze, lip-sync) is delivered in Tier B at zero marginal
GPU cost. Photorealism is a business upgrade, not a launch blocker.

## Documentation

Start at [`docs/README.md`](docs/README.md). Bengali summary: [`docs/00-executive-summary-bn.md`](docs/00-executive-summary-bn.md).

| Area | Document |
|---|---|
| Feasibility verdicts | `docs/01-discovery/feasibility-study.md` |
| Licences (verified, with dates) | `docs/01-discovery/licensing-matrix.md` |
| Risks | `docs/01-discovery/risk-register.md` |
| Product requirements | `docs/02-product/prd.md` |
| Roles & permissions | `docs/02-product/roles-permissions.md` |
| Modes + command registry | `docs/02-product/operating-modes-and-commands.md` |
| Teacher commands (implemented) | `docs/03-architecture/command-registry.md` |
| Repository audit | `docs/07-audit/REPOSITORY_AUDIT.md` |
| MVP acceptance criteria | `docs/02-product/mvp-acceptance-criteria.md` |
| System architecture | `docs/03-architecture/system-architecture.md` |
| Stack decisions | `docs/03-architecture/language-and-stack-matrix.md`, `decision-log.md` |
| Database | `docs/03-architecture/database-design.md` + `infrastructure/database/schema/0001_init.sql` |
| API & realtime events | `docs/03-architecture/api-and-events.md` |
| Speech pipeline | `docs/03-architecture/ai-pipeline.md` |
| Avatar tiers | `docs/03-architecture/avatar-engine.md` |
| Whiteboard | `docs/03-architecture/whiteboard-engine.md` |
| Security | `docs/04-security/security-architecture.md` |
| Privacy & consent | `docs/04-security/privacy-compliance.md` |
| Deployment & sizing | `docs/05-infrastructure/deployment-topology.md` |
| Cost model | `docs/05-infrastructure/cost-model.md` + `.csv` |
| Backup & DR | `docs/05-infrastructure/backup-and-dr.md` |
| Offline classroom | `docs/05-infrastructure/offline-deployment.md` |
| Roadmap | `docs/06-delivery/roadmap.md` |
| Test & AI evaluation | `docs/06-delivery/test-and-eval-plan.md` |
| What is built, milestone by milestone (verified SHAs) | `PROJECT_STATUS.md` |
| What was actually run in a browser, and which defects it found | `docs/06-delivery/mvp-verification.md` |

## Repository layout (built incrementally, no empty placeholders)

```
apps/web/                  React + Vite browser app — teacher view + student view (working MVP)
crates/vclass-server/      Rust local server — static app, SSE relay, WebRTC signalling,
                           share tickets, store API, AI proxy, hardware report
crates/vclass-core/        Rust classroom file — SQLite snapshots, checksums, command book
services/gateway/          Go internet edge — TLS, teacher-token shards, room routing,
                           SSE proxy, quiz/exam API, class feed and bounded uploads
services/ai/               Python — SymPy maths and optional AI second opinion
packages/                  shared types, UI, api-client, command registry, i18n (target)
ai-models/                 model manifests + lockfile (no weights in git) (target)
infrastructure/            docker, database schema, monitoring, deployment
docs/                      this document set
```

## Language allocation (shipped now vs future)

| Layer | Language | Status |
|---|---|---|
| Teacher/student UI, board, maths, share panel | TypeScript + React | **shipped** |
| Local server, SSE relay, RTC signalling, share tickets, store API, AI proxy | Rust (Axum/Tokio) | **shipped** |
| SQLite classroom file | Rust (`crates/vclass-core`) | **shipped** |
| SymPy maths and AI second opinion | Python (`services/ai`) | **optional, shipped** |
| Native audio/video/ONNX hot paths | C++ | **relay ADPCM shipped** — `crates/vclass-server/cpp/audio_codec.cpp` compresses teacher PCM16 ~4× behind a Rust FFI (ADR-054); WebRTC/Opus/MediaRecorder are browser-native C++. A custom WASM audio kernel measured slower than TypeScript, so it was not shipped; a self-hosted SFU/TURN/ONNX kernel is still missing |
| Online gateway, shard routing, teacher-token mapping, quiz/exam API, class feed | Go | **shipped** (`services/gateway`, stdlib only) |

The swap followed the measured need: Go owns the internet edge and quiz API; Rust keeps the classroom
core and security boundary; Python keeps the maths sidecar. C++ now owns the relay ADPCM sample loop and
stays at the browser's native WebRTC
boundary because a custom WASM audio kernel measured slower than TypeScript. The audit, entry criteria,
deletion status and the 100+/100,000/1,000,000 scale review are in
[`docs/03-architecture/language-boundaries.md`](docs/03-architecture/language-boundaries.md) (ADR-049)
and [`docs/03-architecture/language-and-stack-matrix.md`](docs/03-architecture/language-and-stack-matrix.md).

## Target stack (short version)

TypeScript (UI) · Rust (local server/core/security) · Go (online gateway, quiz API) · Python (AI, maths) ·
C++ (relay ADPCM + browser-native WebRTC/Opus) · PostgreSQL + pgvector · Valkey · SeaweedFS · NATS · LiveKit (Apache-2.0 SFU) ·
Three.js · SVG/DOM board · KaTeX · SymPy · Whisper large-v3 / IndicConformer · ECAPA speaker embeddings ·
IndicF5 Bengali TTS · Prometheus + Grafana + OpenTelemetry · Docker Compose.

No mandatory paid AI API. No non-commercial model. No per-viewer GPU for the default experience.

**Scale, honestly:** the shipped app is a small-class MVP. 100+ camera streams in one room need an SFU
(LiveKit/mediasoup) and TURN; 100,000 teachers / 1,000,000 students need many Go gateway replicas, many
Rust shards, a shared session/quiz/feed store and a real load test. A language rewrite does not remove
those limits; see `docs/03-architecture/language-boundaries.md` §Scale review. One teacher tab currently
publishes one room; separate rooms with different boards need separate teacher windows/profiles.

## Verify what this repo claims

```bash
# the schema (the classroom itself is verified by `npm test`, `go test` and `cargo test`)
docker run -d --name vc-pg -e POSTGRES_PASSWORD=pg -e POSTGRES_DB=vclass -p 55432:5432 pgvector/pgvector:pg17
sleep 10
docker cp infrastructure/database/schema/0001_init.sql vc-pg:/tmp/0001.sql
docker exec -i vc-pg psql -U postgres -d vclass -v ON_ERROR_STOP=1 -f /tmp/0001.sql
```

## Licence

MIT — see [LICENSE](LICENSE). Third-party dependencies and their licences are tracked in
`docs/01-discovery/licensing-matrix.md`; that file, not this one, governs what may ship.
