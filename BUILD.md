# Building V-Class

| What | Command | Where it comes out |
|---|---|---|
| Classroom web app | `cd apps/web && npm ci && npm run build` | `apps/web/dist` (3.7 MB) |
| Classroom store (Rust, SQLite) | `cd crates/vclass-core && cargo build --release` | `crates/vclass-core/target/release/vclass-core[.exe]` |
| Optional maths service | `pip install sympy` (the launcher starts it) | `services/ai` on 127.0.0.1:8790 |
| Zero-dependency launcher | `cd apps/desktop && npm start` | serves `apps/web/dist` on the LAN |
| Desktop shell (Electron) | `cd apps/desktop/electron && npm ci && npm start` | a window; needs a display |
| **Windows installer** | push to `main` (or a `v*` tag) | artifact `v-class-windows-installer` |

## The installer build, step by step

`.github/workflows/release-windows.yml` on `windows-latest`:

1. `npm ci`, `tsc --noEmit`, `vitest run` in `apps/web` — the app that goes inside the installer.
2. `node --test tests/*.test.mjs` in `apps/desktop` — launcher, relay, share, store, shell parsers.
3. `npm run build` in `apps/web`.
4. `cargo build --release` in `crates/vclass-core`.
5. `npm ci` in `apps/desktop/electron`, then `electron-builder --win nsis`.
6. Upload `dist/V-Class-Setup-<version>-x64.exe`; a `v*` tag also attaches it to a release.

Two constraints this repository imposes on every workflow, both learned from real failures:

- **SHA-256 objects.** `init.defaultObjectFormat=sha256` must be in the job environment and the checkout
  must fetch refs (`fetch-depth: 0`); fetching a bare commit id fails.
- **Line endings.** `.gitattributes` pins LF. A source-shape test failed on Windows until it normalised CRLF.

The installer is built from `main` on every push, so no branch or pull request is needed. Note that
`workflow_dispatch` is unusable from the development sandbox (its git gateway rewrites commit ids, so
`actions/checkout` is handed a ref GitHub cannot fetch); a push to `main` is the reliable trigger.

## What the installer contains

- `resources/classroom/` — `server.mjs` and its modules (relay, share API, store API, AI proxy, guards,
  system-info, app-window).
- `resources/classroom/web/` — the built classroom.
- `resources/classroom/bin/vclass-core.exe` — the Rust store.
- Electron 33 (Chromium + Node), so no developer runtime is needed on the target machine.

Built and measured: 79.4 MiB for `V-Class-Setup-0.1.0-x64.exe` (run `52091215888`). Most of it is Chromium:
that is the price of an installer that needs nothing else on the teacher's machine.

Not bundled: Python/SymPy (optional maths service), speech models, TTS voices, a code-signing certificate.
`KNOWN_LIMITATIONS.md` says what each omission costs.
