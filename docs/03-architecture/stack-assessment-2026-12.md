# Stack assessment — what exists, what the brief asks for, and what changed (December 2026)

| Field | Value |
|---|---|
| Purpose | The technical justification required before an architecture change |
| Method | Read the repository, run its checks, measure the toolchain, then decide |
| Scope of this document | Foundation only: desktop shell, persistence, Python AI service, mathematics |

---

## 1. What the repository actually contains today

Measured in this container (`node 24.22.3`, `cargo 1.101.0`, `python 3.13.15`, no `go`):

| Path | What it is | State |
|---|---|---|
| `apps/web` | React 18 + TypeScript + Vite classroom: teacher control view, student presentation view, SVG board, KaTeX, exact rational maths engine, intent parser | working, 460 tests |
| `apps/desktop` | Offline launcher: static server, SSE classroom relay, `/api/sessions` store API, teacher token, LAN address discovery | working, 89 tests |
| `crates/vclass-core` | Rust + SQLite classroom store: sessions, event log, revisions, audit hash chain | working, 31 tests |
| `services/ai` | **new in this change** — Python + SymPy service: mathematics, intent escalation | working, 29 tests |
| `docs` | Product, architecture (ADR-001…020), security, infrastructure, delivery | living |
| `infrastructure/database/schema` | SQL for the future PostgreSQL deployment | not yet used at runtime |

What the app genuinely does offline today: dictation writing with progressive hand animation, pause /
resume / stop, selective erase by name (Bengali and English), moving and erasing by voice, avatar movement
by voice and mouse, undo/redo, autosave to SQLite (or IndexedDB without the core), class restore, live
student view over the LAN relay, bilingual UI, and exact mathematics for the shapes a school lesson meets.

What it does **not** do: photoreal avatars, offline speech recognition, TTS, WebRTC/SFU streaming,
accounts, billing, Windows installer, Tauri build.

## 2. The brief's stack, and what this change did about each line

| Brief requirement | Decision now | Why |
|---|---|---|
| Tauri 2 desktop app | **Deferred, specified** (ADR-019) | Neither `pkg-config` nor WebKitGTK exists here; a crate I cannot compile is a claim I cannot verify. The launcher that ships is real, tested, and uses the same `dist/` and the same sidecars. |
| Rust core, SQLite, SQLx | **Partly done** | `crates/vclass-core` is Rust + SQLite and owns the classroom file (ADR-017). It uses `rusqlite` rather than SQLx: one binary, no async runtime, no migration framework for a single-table store. SQLx becomes the right tool when the PostgreSQL service exists. |
| Python AI processing | **Started, deliberately narrow** (ADR-018) | SymPy mathematics and intent escalation, stdlib HTTP, loopback only, optional. Speech recognition, TTS, and VAD need model weights and CPU/RAM benchmarks that this container cannot produce honestly (no Bengali audio corpus, no GPU). |
| TypeScript + React frontend | **In place** | Already the classroom UI. Tailwind/shadcn/Zustand are not adopted: the current UI is plain CSS with `useSyncExternalStore`. Migrating before a design pass would be churn without a user-visible gain; noted as a follow-up, not a feature. |
| SymPy / NumPy / SciPy mathematics | **SymPy done** | SymPy is the mathematics truth (ADR-005). NumPy/SciPy are not needed until statistics and numerical methods beyond exact rationals are implemented; adding them now would be unused weight. |
| Whisper.cpp / Sherpa-ONNX / Silero VAD | **Not yet** | Each needs a benchmark on the target hardware with real Bengali speech before selection. The brief forbids claiming accuracy without measurement, and this workspace has neither the models nor the audio. |
| llama.cpp | **Not yet** | No feature in the shipped scope requires generated prose. The classroom's explanations are the teacher's own speech; a local LLM would be the first thing to make the product slower and less predictable. |
| Three.js avatar | **Not yet** | The current avatar is a DOM/SVG teacher with a pose machine (walk, board, talk, point, write, erase). Moving to a glTF model with visemes is the next milestone and needs an asset pipeline (Blender), which is a separate piece of work. |
| WebRTC / LiveKit SFU | **Not yet** | The LAN relay (SSE) carries the board, which is what students need to follow a lesson; it is also what makes "no internet required" true. The avatar is rendered client-side, so no video stream exists yet to send. |
| PostgreSQL / Redis / Go services | **Not yet** | Nothing in the offline classroom needs them. They belong to accounts, institutions, and remote streaming — after the desktop product is whole. |
| Vitest, RTL, Playwright, Pytest, Cargo test, Clippy, Ruff, k6 | **Partly** | Vitest (280), Node test runner (5), Pytest (29), Cargo test (17) all run. RTL/Playwright/k6 need a browser harness and a load target; Ruff/`cargo clippy` should be added to CI next. |

## 3. Why the AI service is Python and not part of the Rust core

The brief fixes SymPy as the mathematical authority. SymPy is Python. Reimplementing its coverage in Rust
is a multi-year project; embedding CPython in the core would make the single binary 80–150 MB and couple
classroom storage to a language runtime that can crash. A separate loopback process with one dependency,
started by the launcher and proxied same-origin, keeps the classroom independent: if the service dies,
classes continue.

## 4. Dependency and licence position (verify again before shipping)

| Component | Licence | Note |
|---|---|---|
| SymPy 1.14 | BSD-3-Clause | permissive, no copyleft obligations on our code |
| CPython 3.13 | PSF-2.0 | fine for bundling as a sidecar |
| React 18, Vite, KaTeX, qrcode | MIT | unchanged from before |
| TypeScript | Apache-2.0 | toolchain only |
| Rust crates (`rusqlite`, `serde`, `sha2`) | MIT / Apache-2.0 | already in `Cargo.toml` |
| SQLite | Public domain | embedded by `rusqlite` |
| Whisper.cpp / Whisper weights | MIT | candidate, not yet used |
| Sherpa-ONNX | Apache-2.0 | candidate; per-model licences must be checked individually |
| Silero VAD | MIT | candidate |
| Coqui XTTS and similar TTS voices | code MPL-2.0, **weights CC-BY-NC** | non-commercial weights are a launch blocker for B2B — check every voice before use |
| espeak-ng | GPL-3.0 | copyleft; usable as a separate process, must not be statically linked into the app |

Rule for the next milestone: no model is added until its weights' licence and the Bengali quality are both
written down in `ai-models/NOTES.md` with a measured WER/latency figure.

## 5. Hardware and cost guidance (derived from what runs here)

| Scenario | What runs | Measured/estimated |
|---|---|---|
| Teacher laptop, offline | launcher + Rust core + Python/SymPy | measured here: SymPy over HTTP — quadratic 12 ms, cubic 16 ms, integral 2 ms (median of 5); cold `import sympy` 271 ms, paid once at launcher start |
| Classroom, LAN viewing | launcher relay, students' browsers | one SSE stream per browser; no GPU, no media server |
| Adding offline ASR | Whisper `base`/`small` int8 on CPU | needs a real benchmark on the target laptop before any claim; plan for 4 cores and ~1–2 GB RAM for `small` |

No figure here is a promise about a machine we have not run on; the numbers that are stated were measured
in this container.

## 6. What this change deliberately did not do

- It did not add a Tauri crate that cannot compile (ADR-019).
- It did not adopt Tailwind/shadcn/Zustand (no design pass yet; the current UI is tested).
- It did not duplicate intent parsing in Python; Python only offers a second opinion on sentences the fast
  parser rejects (ADR-020).
- It did not make any network call: the service is loopback, the proxy refuses non-loopback peers, and
  nothing else changed in the offline path.

## 7. Next milestones, in dependency order

1. **Three.js avatar** (visual realism): glTF model, animation mixer, viseme lip-sync driven by the same
   pose machine, so no teaching logic changes.
2. **Offline speech recognition** (biggest UX win): Whisper.cpp int8 in a small Rust or Python sidecar,
   benchmarked on Bengali with a written WER/time table before it is wired to the writing machine.
3. **Tauri 2 packaging** on a machine with WebKit toolchain, sidecars for `vclass-core` and `services/ai`,
   Windows installer, code signing.
4. **Remote students**: LiveKit SFU for the (then existing) avatar video stream; the LAN relay stays for
   board-only classes.
5. **Accounts, institutions, billing**: only after the desktop product is complete and installed.
