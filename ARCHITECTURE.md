# Architecture (short version)

The long documents live in `docs/`; this is the map.

```
apps/web                React + TypeScript classroom (teacher view, student view, board engine,
                        intent parser, exact maths, plots, command book, replay, persistence,
                        Web Audio/WebRTC client, local recording)
crates/vclass-server    Rust: HTTP + SSE relay + WebRTC signalling + share API + store API +
                        AI proxy + hardware report + static app; one binary, no Node/Electron
crates/vclass-core      Rust: SQLite classroom file, append-only snapshots, integrity checks
services/gateway        Go: public internet edge, teacher-token shards, room routing, SSE proxy,
                        quiz/exam API, class feed and bounded PDF/image uploads
services/ai             Python + SymPy: optional maths service, loopback only
```

- **One writer.** `Classroom` in `apps/web/src/engine` is the only writer of classroom state; views
  subscribe through `useSyncExternalStore`. The server is a transport, never a second source of truth.
- **Deterministic maths.** No model does arithmetic. Exact rationals in TypeScript; SymPy only when the local
  engine refuses, and only for a validated operation name.
- **Commands are data.** A spoken sentence becomes a registry entry (`SYSTEM.BOARD.ERASE_FORMULA`, …) with
  parameters that are validated. Nothing executable crosses from speech or AI into the engine.
- **Fail-closed boundaries.** Teacher routes need a token or a loopback same-origin peer; the student stream
  needs a share ticket; the AI proxy and the hardware report are loopback-only. The gateway only proxies a
  loopback upstream and maps teacher tokens to shards.
- **One application, many machines.** The hardware profile changes budgets (board objects, background
  tasks, 3D allowed) — never the feature set, and never the release format.

## Language roles

TypeScript is the browser UI and client engine because only the browser can run React/DOM/Web Audio/WebRTC.
Rust is the local server, classroom file and security boundary because it must be memory-safe. Go is the
internet gateway and distributed edge. Python is the optional SymPy sidecar. C++ owns the relay's native
IMA ADPCM sample loop and is browser-native WebRTC/Opus/MediaRecorder; a self-hosted SFU/TURN/ONNX kernel
is the missing native-media tier.

**No blind swap.** The measured C++→WASM audio trial was slower than TypeScript, so no WASM hot path was
shipped; the native C++ relay codec is a new kernel behind Rust validation (ADR-054). The audit and entry
criteria are in `docs/03-architecture/language-boundaries.md` (ADR-049); the current component/scale matrix
is `docs/03-architecture/language-and-stack-matrix.md`.

## Scale

The shipped app is a small-class MVP. 100+ camera streams in one room need an SFU (LiveKit/mediasoup) and
TURN. 100,000 teachers / 1,000,000 students need many gateway replicas, many Rust shards, persistent
quiz/feed/session stores and load tests. A language rewrite does not remove those limits.

Decisions with their reasoning: `docs/03-architecture/decision-log.md` (ADR-001 … ADR-056).
