# Testing V-Class

## Run everything

```bash
# classroom (893 tests in 75 files, all green; tsc, build)
cd apps/web && npm ci && npx tsc --noEmit && npx vitest run && npm run build

# Rust server: relay, share tickets, store API, AI proxy, hardware report, app launch (49 workspace tests)
cargo test -p vclass-server

# Go online gateway: teacher auth, proxy, SSE, quizzes, register, feed, shard routing (37 tests)
cd services/gateway && go vet ./... && go test ./... && go build ./...

# Rust classroom store (31 tests)
cargo test -p vclass-core

# maths service (49 tests)
python3 -m pytest services/ai
```

CI (`.github/workflows/verify.yml`) runs free-only, web, Rust server, Python and Rust core on every
push to `main`. The Windows job (`release-windows.yml`) builds the web app and `vclass-server.exe` into
`V-Class-windows-x64.zip` and runs the classroom suite there.

## What the tests actually check

- **Engine** — writing state machine (full 5×6 transition matrix), speech classification, deterministic
  maths with exact rationals, spoken Bengali numerals, intents for 41 spec sentences, plots, nouns, command
  registry and book with a version merge.
- **Server** — publisher lease and `409`, share sessions (password, expiry, revocation, ticket cookie,
  brute-force limit), store API, AI proxy (loopback only), hardware report (loopback only), and the
  ticket scope/expiry + scrypt + persistence tests in `crates/vclass-server`.
- **Profiles** — 8/16/32/64 GB and 2/4/8/16-core combinations map to the documented profiles, a GPU never
  silently promotes a machine, and an unknown machine never claims a strong profile.
- **UI** — React components under Vitest with real store instances, not mocks.

## What is not tested

- A GUI window on real Windows/macOS (the portable zip and NSIS installer are built in CI, and the
  installed server is started silently on `windows-latest`, but no browser window is opened).
- Audio: no bundled ASR or offline TTS. The energy-envelope lip-sync (`engine/lipsync.ts`) and the relay
  frame limits have unit tests, but no real browser voice-pack, microphone, acoustic, Bengali WER or
  on-device lip-sync accuracy has been measured.
- 3D: `engine/rig3d.ts` (pose, blink, clamping) is unit-tested and the Three.js scene was watched in this
  container's Chromium, but not on Windows/macOS, low-end GPUs or student devices, and no frame rate or GPU
  profile has been measured.
- Real network latency, many students, long 2-hour sessions, memory growth.
- Browser app-window behaviour: no display in the development container.
- Load, penetration, accessibility and licensing audits.

## Adding a test

Every new behaviour gets a test that exercises the real code path. If a test would need a mock to pass, the
design is usually wrong: inject the dependency (as the Rust `system.rs` hardware probe does) instead.
