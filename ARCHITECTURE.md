# Architecture (short version)

The long documents live in `docs/`; this is the map.

```
apps/web                React + TypeScript classroom (teacher view, student view, board engine,
                        intent parser, exact maths, plots, command book, replay, persistence)
crates/vclass-server    Rust: HTTP + SSE relay + WebRTC signalling + share API + store API +
                        AI proxy + hardware report + static app; one binary, no Node/Electron
crates/vclass-core      Rust: SQLite classroom file, append-only snapshots, integrity checks
apps/desktop            README only: how to run the Rust server (no Node, no Electron)
services/ai             Python + SymPy: optional maths service, loopback only
```

- **One writer.** `Classroom` in `apps/web/src/engine` is the only writer of classroom state; views
  subscribe through `useSyncExternalStore`. The server is a transport, never a second source of truth.
- **Deterministic maths.** No model does arithmetic. Exact rationals in TypeScript; SymPy only when the local
  engine refuses, and only for a validated operation name.
- **Commands are data.** A spoken sentence becomes a registry entry (`SYSTEM.BOARD.ERASE_FORMULA`, …) with
  parameters that are validated. Nothing executable crosses from speech or AI into the engine.
- **Fail-closed boundaries.** Teacher routes need a token or a loopback same-origin peer; the student stream
  needs a share ticket; the AI proxy and the hardware report are loopback-only.
- **One application, many machines.** The hardware profile changes budgets (board objects, background
  tasks, 3D allowed) — never the feature set, and never the release format.

Decisions with their reasoning: `docs/03-architecture/decision-log.md` (ADR-001 … ADR-034).
