# Testing V-Class

## Run everything

```bash
# classroom (488 tests in 35 files, tsc, build)
cd apps/web && npm ci && npx tsc --noEmit && npx vitest run && npm run build

# launcher, relay, share sessions, store, installer plan, hardware report (94 tests)
cd apps/desktop && node --test tests/*.test.mjs

# maths service (29 tests)
python3 -m pytest services/ai

# classroom store (31 tests)
cd crates/vclass-core && cargo test
```

CI (`.github/workflows/verify.yml`) runs all four on every push to `main`. The Windows job
(`release-windows.yml`) additionally builds the `.exe` and runs the classroom and launcher suites on
Windows — which is where a CRLF bug in the service-worker test was found.

## What the tests actually check

- **Engine** — writing state machine (full 5×6 transition matrix), speech classification, deterministic
  maths with exact rationals, spoken Bengali numerals, intents for 41 spec sentences, plots, nouns, command
  registry and book with a version merge.
- **Server** — publisher lease and `409`, share sessions (password, expiry, revocation, ticket cookie,
  brute-force limit), store API, AI proxy (loopback only), hardware report (loopback only), stdout parsing
  for the desktop shell.
- **Install** — the per-OS plan is a pure function and is asserted (paths, contents, modes); installing
  twice changes nothing; uninstall removes exactly what install wrote; `--check` writes nothing.
- **Profiles** — 8/16/32/64 GB and 2/4/8/16-core combinations map to the documented profiles, a GPU never
  silently promotes a machine, and an unknown machine never claims a strong profile.
- **UI** — React components under Vitest with real store instances, not mocks.

## What is not tested

- Anything on real Windows/macOS hardware (the installer is built in CI, never launched by this project).
- Audio: no bundled ASR or offline TTS. The energy-envelope lip-sync (`engine/lipsync.ts`) and the relay
  frame limits have unit tests, but no real browser voice-pack, microphone, acoustic, Bengali WER or
  on-device lip-sync accuracy has been measured.
- 3D: `engine/rig3d.ts` (pose, blink, clamping) is unit-tested and the Three.js scene was watched in this
  container's Chromium, but not on Windows/macOS, low-end GPUs or student devices, and no frame rate or GPU
  profile has been measured.
- Real network latency, many students, long 2-hour sessions, memory growth.
- Electron window behaviour: no display in the development container.
- Load, penetration, accessibility and licensing audits.

## Adding a test

Every new behaviour gets a test that exercises the real code path. If a test would need a mock to pass, the
design is usually wrong: inject the dependency (as `system-info.mjs` does with its GPU probe) instead.
