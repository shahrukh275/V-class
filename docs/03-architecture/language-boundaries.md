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
| Browser PCM16 audio (`apps/web/src/engine/audio.ts`) | TypeScript | The samples come from the browser's `AudioWorklet`/`MediaStream`; the hot path is the browser audio callback. | **No for now** — C++ enters only through a native Tauri boundary or a measured WASM kernel, and Tauri is not built (ADR-019). |
| Opus codec, noise suppression, native VAD | not shipped | `Languages.md` §1.3 assigns native audio/speech processing to C++. | **Not yet** — there is no native audio pipeline to replace; the current PCM16 path is the honest offline baseline. |
| `services/gateway` — public TLS listener, teacher-token mapping, HTTP/SSE proxy, online quiz/exam API | Go | `Languages.md` §1.5 assigns remote/cloud/distributed services to Go. The online classroom now exists, so the gateway is a real remote edge, not dead code. | **Shipped** — stdlib only; Rust stays the local core and security boundary. |
| Internet media transport (STUN/TURN/SFU) | not shipped | C++/Go would own an SFU at scale; the browser already runs a native C++ WebRTC/Opus stack. | **Not yet** — a self-hosted TURN (coturn) or SFU is the next measured step; a custom C++ media engine is not justified. |

## What was actually deleted

The old Node/Electron implementation was the only wrong-language code in the working tree. Commit
`399e8e6` deleted `apps/desktop/*.mjs`, the Electron shell and their 103 Node tests. `apps/desktop` now
contains only a README that points at `crates/vclass-server`. No `.go` or `.cpp` source existed before this
audit, so there was no old C++/Go file to delete. The Go gateway was added afterwards as new code, not as
a replacement for a working Rust/TypeScript module.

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
   deployment. **Done:** `services/gateway` is the public edge and quiz API; the local single-teacher
   server stays Rust and Go is not a replacement for it.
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
