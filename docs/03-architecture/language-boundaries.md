# Language boundaries — what is TypeScript, Rust, C++, Python and Go

This page is the audit behind ADR-049. `Languages.md` is the owner's allocation: TypeScript for the
interface, Rust for the local core/backend/security, Go for the internet gateway and distributed services, C++ only
for native audio/video/speech work, and Python only for AI/scientific modules.

## Current allocation

| Module | Language | Why this language | Swap now? |
|---|---|---|---|
| Teacher view, student view, board engine, intent parser, maths, replay, share panel | TypeScript | The browser runs JavaScript; React and the Web Audio/WebRTC APIs are browser APIs. `Languages.md` §1.1 makes TypeScript mandatory for every UI module. | **No** — C++/Rust cannot replace the DOM or React safely. |
| `crates/vclass-server` — static app, SSE relay, audio fan-out, RTC mailbox, share tickets, store API, AI proxy, system report | Rust | `Languages.md` §1.2 assigns the local backend, realtime server, authentication, authorization and security to Rust. Axum/Tokio already meet the measured LAN latency. | **No** — C++ would remove memory safety from the security boundary; Go would add a second runtime to a single-teacher local server. |
| `crates/vclass-core` — SQLite classroom file, checksums, revisions, command book | Rust | The same §1.2 assignment: database management, backup and recovery, offline synchronization. | **No** — moving the database layer to Go/C++ adds no measured speed and weakens the safety story. |
| `services/ai` — SymPy maths, intent second opinion | Python | `Languages.md` §1.4 assigns symbolic mathematics and AI/ML to Python; SymPy has no equal Rust/C++ replacement for these cases. | **No** — a rewrite would lose SymPy's exactness and the optional sidecar already fails closed. |
| Browser board state and exact maths (`apps/web/src/engine/classroom.ts`, `engine/math/*`) | TypeScript | The board must update synchronously inside a React render and the student view has no local server. `Languages.md` §1.2/§7 assigns the desktop core and Rust calculation to Rust, but that is a native/WASM boundary, not a reason to put an HTTP hop in front of every keystroke. | **No for the browser MVP** — a Rust/WASM kernel needs a measured board/maths bottleneck and a fallback; a network round-trip would be slower. |
| Browser audio decode/playback (`apps/web/src/engine/audio.ts`) | TypeScript | The samples come from the browser's `AudioWorklet`/`MediaStream`; the hot path is the browser audio callback, and the compact ADPCM decoder is a pure loop over a small frame. | **No** — a C++→WASM decoder measured slower than TypeScript; the native C++ side sits on the relay instead (ADR-054). |
| Relay audio encode (`crates/vclass-server/cpp/audio_codec.cpp`) | C++ | `Languages.md` §1.3 assigns native audio processing to C++. The PCM16→IMA ADPCM loop is allocation-free, stateless per frame and called once per published teacher frame. | **Shipped** — Rust validates and owns the socket; C++ only touches the sample loop (ADR-054). Opus/SFU/ONNX remain the next native-media work. |
| Opus codec, noise suppression, native VAD | browser-native | `Languages.md` §1.3 assigns native audio/speech processing to C++. | **C++ already runs inside the browser** — WebRTC/Opus/MediaRecorder and the browser's noise suppression are native C++ code, reached through TypeScript APIs. |
| `services/gateway` — public TLS listener, teacher-token mapping, shard routing, HTTP/SSE proxy, online quiz/exam API, room feed and file uploads | Go | `Languages.md` §1.5 assigns remote/cloud/distributed services to Go. The gateway now routes teacher tokens and `s_<shard>_` rooms to many Rust processes, so it is the distributed edge, not a single-upstream helper. | **Shipped (expanded)** — stdlib only; Rust stays the local core and security boundary. |
| Internet media transport (STUN/TURN/SFU) | config/deploy scaffold (`iceServers`, `deploy/media`, gateway token route) | C++/Go would own an SFU at scale; the browser already runs a native C++ WebRTC/Opus stack. | **Not yet** — TURN ICE, LiveKit token/deploy files and `SfuLink` exist, but coturn, a browser join and a 100-student load test did not run. |

## What was actually deleted

The old Node/Electron implementation was the only wrong-language code in the working tree. Commit
`399e8e6` deleted `apps/desktop/*.mjs`, the Electron shell and their 103 Node tests. `apps/desktop` now
contains only a README that points at `crates/vclass-server`. No `.go` or `.cpp` source existed before this
audit, so there was no old C++/Go file to delete. The Go gateway was added afterwards as new code, not as
a replacement for a working Rust/TypeScript module.

## Sharded Go gateway (ADR-051)

The single-upstream gateway could not meet the owner's multi-room target: every teacher token pointed at
one Rust process. The gateway now accepts a route file with several shards. A teacher token selects the
shard that owns that teacher; a student request selects the shard from the `s_<shard>_` prefix in the room
id. Each Rust process is started with `VCLASS_ROOM_PREFIX` and owns its own classroom file, share list and
relay. No global share-id registry is needed, and the gateway can be replicated for routing.

This is a **Go expansion, not a Rust replacement**: the Rust core still owns the classroom file, tickets
and relay. The Rust relay caps became configurable (`VCLASS_MAX_ROOMS`, default 4096; `VCLASS_MAX_VIEWERS`,
default 1000) because a shard is still one process. The 100,000-teacher/1,000,000-student target is a fleet
of shards plus an SFU/TURN tier for camera video, not one binary. `SfuLink` now tries LiveKit and keeps
the browser mesh as the fallback; the mesh is still documented as suitable for a small class.

## Room feed and materials (ADR-052)

The online class now also needs teacher messages/links/PDFs, private student messages and exam-paper
photos. These live in `services/gateway/feed.go` in Go: the gateway is the public edge and already owns
the room-scoped quiz service. Rust still owns the local classroom file, share tickets and relay; the feed
does not enter the Rust core. TypeScript renders the composer and list; the browser's `FormData` uploads
the file; Go validates the magic bytes and stores it in memory with size/count caps, or in local
`feed-files/` blobs when the gateway runs with `--data`.

No new language swap follows from this. C++ now owns the relay's ADPCM sample loop (ADR-054); the
gateway quiz/exam snapshot is a Go persistence improvement (ADR-055), not a swap; the
browser's `MediaRecorder` and WebRTC/Opus path was already native C++, and a custom SFU/TURN still has no
measured boundary or load test. Python
stays the optional SymPy sidecar. The feed is an expansion of Go's existing remote-edge role, not a
replacement for a working Rust/TypeScript module.

## Scale review (2026-12-27) — 100+ students, 100,000 teachers, 1,000,000 students

The owner's new scale target does not change the language verdicts; it exposes missing architecture.

| Target | Language answer | Missing component |
|---|---|---|
| 100+ students in one room | TypeScript stays the client; C++ stays the native codec/WebRTC layer; Go/Rust keep routing and board fan-out | an SFU (LiveKit) and TURN. `SfuLink` + mesh fallback exist; a deployed coturn, browser join and 100-student load test are missing. The SSE audio path is 4-bit ADPCM (~4× smaller) but that is not a 100-camera design |
| 100,000 teachers | Go gateway replicas plus many Rust shards | external session/quiz/feed store (Postgres/Valkey) and load tests; quiz/feed snapshots are per-gateway directories |
| 1,000,000 students | same, plus an edge/CDN and an SFU fleet | capacity, load tests and a production TURN/SFU deployment; this is a fleet target, not one binary |
| Separate rooms with separate boards | Go routes `s_<shard>_` rooms; Rust owns each shard's classroom file | room-scoped classroom state in one teacher window; today one teacher tab publishes one room and the resume slot is per classroom file |

A rewrite of TypeScript into C++ or Rust would not remove any of those limits. The correct next swaps are
**new C++/SFU media work** and **new Go distributed-store work**, not deletion of the working layers. The
detailed matrix is `docs/03-architecture/language-and-stack-matrix.md` §3–§4.

## Measured C++ trial — the browser audio path is not a win

Before keeping the TypeScript DSP, a freestanding C++ kernel (no libc) was compiled to WebAssembly and
benchmarked on this machine with Node 24 against the exact TypeScript functions it would replace. Input was
1024 float samples at 48 kHz; 20,000 iterations after warm-up.

| Operation | TypeScript | C++ → WASM | Result |
|---|---:|---:|---|
| `downsample` to 16 kHz | 1.80 µs | 2.26 µs | C++ slower |
| `floatToPcm16` | 3.87 µs | 3.99 µs | C++ slower |
| `rms` | 1.03 µs | 1.03 µs | equal |

The copy into and out of WASM linear memory costs more than the arithmetic saves at browser frame sizes.
C++ becomes the right choice at a native boundary where the samples are already native (Tauri audio, Opus,
noise suppression), not as an extra WASM hop around a JavaScript loop. The trial is why the TypeScript
audio kernel stays; the source was not committed because it had no caller.

The relay codec is that native boundary: `cpp/audio_codec.cpp` runs in the Rust process, not in a browser
WASM sandbox, and measured ~7.1 µs encode+decode per 960-sample frame (ADR-054). It is a new kernel, not
a rewrite of the measured TypeScript DSP.

## When a swap becomes justified

The two browser-side deviations from the literal `Languages.md` table are deliberate: the board state
and exact maths run locally in TypeScript because a student browser has no Rust core, and the native
desktop core (Tauri/WASM) is not built yet. They are the first candidates for a Rust/WASM kernel **after** a
profile shows the TypeScript loop is the bottleneck; they are not candidates for a blind rewrite. Go now
satisfies the remote-stage condition; C++ still needs a native/WASM boundary and a measured bottleneck.

A language change is a performance decision only when there is a measurement and a boundary:

1. **C++** — a native media/ONNX/audio kernel behind Rust FFI or a WASM module, with a benchmark showing
   the TypeScript or Rust path is the bottleneck. The browser UI and the local HTTP server stay
   TypeScript/Rust.
2. **Go** — a remote classroom/cloud gateway that runs on more than one machine, with its own tests and
   deployment. **Done and expanded:** `services/gateway` is the public edge, quiz API and shard router;
   the local single-teacher server stays Rust and Go is not a replacement for it.
3. **Python** — only AI/scientific work that genuinely needs SymPy/ONNX/PyTorch; the classroom must keep
   working with the sidecar stopped.

Until one of those is true, swapping working code would add risk without a measured latency or safety win.
The rule in `Instructions.md` is explicit: inspect first, preserve working components, and do not rewrite
blindly.

## Verification of this audit

```bash
# the only runtime source languages in the tree
find apps crates services -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.rs' -o -name '*.py' -o -name '*.cpp' -o -name '*.go' \) | sed 's/.*\.//' | sort | uniq -c

# the Rust server is the desktop runtime
cargo test -p vclass-server
cargo build --release -p vclass-server

# the Go gateway (online edge + quiz API)
cd services/gateway && go vet ./... && go test ./... && go build ./...

# the UI and board still build and pass
cd apps/web && npx tsc --noEmit && npm test && npm run build
```
