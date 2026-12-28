# Language & Stack Decision Matrix

| Field | Value |
|---|---|
| Date | 2026-12-27 |
| Rule | Every row names the shipped option, at least one real alternative, the licence status where relevant, and why the alternative lost. A language swap also needs a measured bottleneck and a boundary. |

This page was originally a design-target matrix (Next.js, Konva, Go `services/api`/`services/rt`). It now
records what is actually shipped and what is still a target. The detailed language audit is
`docs/03-architecture/language-boundaries.md`; decisions are in `docs/03-architecture/decision-log.md`.

---

## 1. Programming language responsibility matrix

| Language | Owns in this repository | Does **not** own | Why it is here |
|---|---|---|---|
| **TypeScript** | `apps/web`: teacher/student UI, board engine, exact maths, plots, replay, share panel, relay client, Web Audio/WebRTC client, local recording UI | persistence, the local security boundary, the internet edge | the browser only runs JavaScript/WASM; React, DOM, Web Audio and WebRTC are browser APIs (`Languages.md` §1.1) |
| **Rust** | `crates/vclass-server` (Axum/Tokio: static app, SSE relay, audio fan-out, WebRTC signalling mailbox, share tickets, store API, AI proxy, hardware report) and `crates/vclass-core` (SQLite classroom file, snapshots, integrity, command book) | the internet edge, AI models | `Languages.md` §1.2: local backend, database, authentication/authorization, security and offline sync; one memory-safe binary |
| **Go** | `services/gateway`: public TLS edge, teacher-token → shard mapping, `s_<shard>_` room routing, HTTP/SSE proxy, quiz/exam API with optional snapshots, room feed and bounded PDF/image uploads | local classroom file, board authority, media codec | `Languages.md` §1.5: remote/cloud/distributed services; one static binary per edge replica |
| **Python** | `services/ai`: SymPy symbolic maths and a second opinion on speech the fast parser rejected; loopback-only, optional | UI, board writes, command execution | `Languages.md` §1.4: symbolic mathematics and AI/scientific work; SymPy has no equal Rust/C++ replacement for the current cases |
| **C++** | Relay IMA ADPCM encoder (`crates/vclass-server/cpp/audio_codec.cpp`), plus browser-native WebCodecs/WebRTC/Opus/MediaRecorder; future SFU/ONNX/native media work | UI, local HTTP server, persistence, security boundary | `Languages.md` §1.3: selected native audio/video/speech components. The relay's PCM16→ADPCM sample loop is now custom C++ behind a tiny Rust FFI (ADR-054); the browser already runs native C++ for WebRTC/Opus |
| **SQL** | `infrastructure/database/schema/*.sql`: PostgreSQL schema, idempotent events, session lease | business logic in triggers (avoided) | data integrity belongs to the database; SQLite is the local file format |
| **Kotlin / Swift** | *not in the MVP* | — | responsive web + PWA first; two native apps multiply cost without an MVP benefit |

**Rule adopted:** a language is introduced or replaced only with a measured reason and a boundary recorded
in `docs/03-architecture/decision-log.md`. The only deletion precedent is the Node/Electron launcher,
removed after the Rust server passed its tests (ADR-048).

## 2. Component comparison — shipped vs target

| Component | Shipped | Alternative(s) | Licence (shipped) | Self-hostable | Why the alternative lost / is deferred |
|---|---|---|---|---|---|
| Web app | Vite + React + TypeScript SPA | Next.js, SvelteKit, Remix | MIT | yes | the classroom is a client-side realtime app; a Vite SPA keeps the offline build and the Rust static server simple. Next.js adds a second server/runtime with no classroom benefit |
| Board renderer | SVG/DOM objects + KaTeX | Konva, Fabric.js, raw Canvas2D, PixiJS | MIT | yes | the object model, hit testing, undo/redo and Bengali text are already exact and testable; a canvas rewrite is a product risk, not a measured speed-up |
| 3D avatar | Three.js lazy chunk (ADR-043) | Babylon.js, PlayCanvas, Unity WebGL | MIT | yes | Three.js is the smallest path from the existing rig; it is a beta, not a photoreal pipeline |
| Local server | Rust + Axum/Tokio | C++, Go, Node | MIT/Apache-2.0 | yes | C++ would remove memory safety from the security boundary; Go adds a second runtime to a single-teacher local server; Node was deleted |
| Online gateway | Go stdlib `net/http` + `httputil.ReverseProxy` | Gin, Fiber, chi, Rust, C++ | BSD-3-Clause (Go) | yes | stdlib already does routing, SSE proxy, token mapping and bounded uploads; a framework adds dependency surface, not measured latency |
| Realtime board | SSE + HTTP POST, one publisher per room | WebSocket hub, Centrifugo, Socket.IO | MIT (our code) | yes | SSE reconnects through proxies, works with the Rust relay, and the newest snapshot is the only thing that matters; WebSocket would add a second framing/ordering model |
| Two-way media | Browser WebRTC mesh + SSE signalling mailbox | LiveKit, mediasoup, Janus, Jitsi, custom SFU | browser-native | yes (target) | mesh is honest for a small class; 100+ cameras need an SFU. `SfuLink` joins LiveKit when configured and falls back to the mesh; no browser join or 100-student load test ran |
| TURN | configurable `VITE_TURN_*` + `deploy/media` coturn compose | coturn, LiveKit embedded TURN, managed TURN | BSD/Apache-2.0 | yes (target) | strict NAT/firewall needs a relay; the config exists, coturn was not run and no load test ran |
| AI service | Python + SymPy (optional sidecar) | Rust/C++ symbolic engine, ONNX-only | BSD-3 (SymPy) | yes | SymPy is exact for cubics/calculus/pairs; the offline TypeScript engine keeps working with the sidecar stopped |
| ASR | Browser Speech API (host-dependent) + WER/CER harness | faster-whisper, whisper.cpp, IndicConformer, Vosk, cloud STT | browser/vendor | partial | no bundled Bengali model; `vclass_ai/benchmark.py` measures WER/CER when a model/corpus exists. Cloud STT would violate the no-paid-API rule |
| TTS | browser/OS `speechSynthesis` (`SpeechCard`) | IndicF5, Kokoro/Piper, cloud TTS | browser/vendor | partial | no bundled Bengali voice and no viseme timeline; non-commercial models are prohibited (`docs/01-discovery/licensing-matrix.md`) |
| Local database | SQLite via `rusqlite` in Rust | PostgreSQL, DuckDB | MIT | yes | one file per classroom, crash recovery and offline restore already work |
| Remote database | PostgreSQL 17 schema | MySQL, CockroachDB | permissive | target | the schema is verified; no remote runtime store is wired into the gateway yet |
| Cache/lease | in-process Rust/Go maps | Valkey/Redis | BSD-3 | target | one gateway replica needs no external cache; multiple replicas will need it |
| Object storage | gateway local files (bounded) with `--data`, else memory | SeaweedFS, MinIO, S3 | Apache-2.0 | target | uploads are capped; local snapshots and no scanning are the MVP gap |
| Media SFU | not shipped | LiveKit, mediasoup, Janus, Jitsi | Apache-2.0 / MIT | target | a custom SFU is years of work; use a maintained one before 100+ cameras |
| Containers | Docker Compose (schema/tests) | Podman, K8s | Apache-2.0 | yes | Compose is the right tool until multi-region |
| CI/CD | GitHub Actions | GitLab CI, Drone | hosted free tier | n/a | zero-maintenance start |
| Password hashing | `scrypt` in Rust share tickets | Argon2id, bcrypt | MIT/Apache-2.0 | yes | share passwords are short-lived capabilities, not user accounts; Argon2id is the target when accounts exist |

## 3. Swap verdicts for the owner's request

The owner asked for C++ on the hottest path, Rust for safety, Go for distributed work and Python for AI/ML.
The shipped tree matches that allocation; the relay now has a custom C++ ADPCM kernel, while an SFU/TURN
media tier is still missing. The verdicts:

| Candidate swap | Verdict | Reason |
|---|---|---|
| TypeScript UI → C++/Rust UI | **No** | a browser cannot run React/DOM/Web Audio/WebRTC from a native view layer without replacing the product; `Languages.md` §1.1 makes TypeScript mandatory |
| Rust local server/store → C++ | **No** | the share/token checks and classroom file are the security boundary; C++ would trade memory safety for no measured win. The Rust relay is already sub-millisecond on loopback |
| Rust local server → Go | **No** | adds a second runtime and duplicates the single-writer/share model on a teacher's laptop; Go's role is the remote edge |
| Go gateway → Rust/C++ | **No** | Go is the distributed edge language in `Languages.md` §1.5; the gateway is stateless for routing and already shards rooms |
| Python SymPy → Rust/C++ | **No** | loses exact symbolic coverage for cubics/calculus/pairs; the sidecar is optional and fails closed |
| Browser audio DSP → C++ WASM | **No** | a measured trial showed C++→WASM slower than TypeScript at 1024 samples (`downsample` 2.26 µs vs 1.80 µs; `floatToPcm16` 3.99 µs vs 3.87 µs); the WASM copy dominates |
| Add C++ native media (ADPCM shipped; Opus/SFU/ONNX next) | **Yes, as new work — not a rewrite** | the relay's ADPCM kernel is shipped and cuts audio bandwidth ~4×; a self-hosted SFU/TURN or native ONNX kernel is still the missing performance tier for 100+ cameras. It must bring a benchmark, tests and a deployment |
| Board engine/maths → Rust/WASM | **Not yet** | the board updates synchronously inside a React render; a Rust/WASM kernel needs a profile proving the TypeScript loop is the bottleneck, plus a fallback |
| One teacher tab → multiple rooms with separate boards | **Not yet** | the board/quiz/feed/publisher lease is one room per tab; separate rooms need separate teacher windows/profiles until a room-scoped classroom state is built |

**No old-language file was deleted in this review because no working module was swapped.** Deleting a
tested Rust/TypeScript/Python module for a label would create two sources of truth and break the suite.

## 4. Scale: 100+ students, 100,000 teachers, 1,000,000 students

The current code is a small-class MVP, not a 1M-user service. The limits are architectural, not a missing
language label:

| Target | What is needed | Current state |
|---|---|---|
| 100+ students in one class | SFU (LiveKit/mediasoup) + TURN, simulcast/adaptive layers, audio mixing/forwarding; SSE board is fine | SfuLink + mesh fallback + SSE; TURN config and LiveKit token/deploy exist, but coturn/browser join/load test are missing; ADPCM audio is ~4× smaller than PCM16 but still not an SFU |
| 100,000 teachers | many Go gateway replicas + many Rust shards, sticky/room routing, external session/quiz/feed store | gateway route file and sharded rooms; quiz/feed snapshots are per-gateway directories; no shared multi-replica store |
| 1,000,000 students | SFU/TURN fleet, CDN/edge for static, sharded board fan-out, Postgres/Valkey, object storage, load tests | not tested; docs treat this as a fleet target |
| Separate rooms with different boards | room-scoped classroom state and publisher leases; one teacher window per room today | gateway shards rooms and feed/quiz are room-keyed; board/resume is per classroom file |

A language rewrite cannot fix these; the missing pieces are a media server (SFU/TURN), persistent
distributed stores, and load tests. `Languages.md` itself says Go is for the remote stage and C++ only for
selected native media, which is exactly the plan below.

## 5. What would change our minds

| If this happens | We would revisit |
|---|---|
| A profile shows the TypeScript board/maths loop above the frame budget on a low-end laptop | a Rust/WASM kernel behind a fallback, with the same tests |
| A native C++ Opus/ONNX kernel beats the browser path on the same samples | ship the C++ library behind Rust FFI or WASM, delete the replaced TypeScript/Rust path |
| LiveKit/mediasoup meets the 100+ camera target with a measured p95 latency | adopt it; keep the Go gateway for signalling/routing |
| Gateway fan-out becomes the p99 bottleneck above 5k sockets/replica | move board transport to Rust (measured, not guessed) |
| Bengali WER from IndicConformer is < 10 % on in-domain audio | make it the default ASR; Whisper only for English |
