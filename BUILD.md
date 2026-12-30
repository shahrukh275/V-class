# Building V-Class

| What | Command | Where it comes out |
|---|---|---|
| Classroom web app | `cd apps/web && npm ci && npm run build` | `apps/web/dist` |
| Rust server (relay, share, store API, AI proxy, static) | `cargo build --release -p vclass-server` | `target/release/vclass-server[.exe]` |
| Rust classroom store | `cargo build --release -p vclass-core` | `target/release/vclass-core[.exe]` (the server links the library directly) |
| Optional maths service | `pip install sympy` (the server starts it when present) | `services/ai` on 127.0.0.1:8790 |
| **Windows portable zip** | push to `main` (or a `v*` tag) | artifact `v-class-windows-x64` |
| **Windows per-user installer** | same workflow, after the zip | `dist/V-Class-Setup-x64.exe` |

## The Windows build, step by step

`.github/workflows/release-windows.yml` on `windows-latest`:

1. `npm ci`, `tsc --noEmit`, `vitest run` in `apps/web`.
2. `npm run build` in `apps/web`.
3. `cargo build --release -p vclass-server`.
4. Assemble `V-Class/vclass-server.exe`, `V-Class/web/*`, `README.md` and `start.bat`.
5. Zip it as `V-Class-windows-x64.zip`.
6. Install NSIS with Chocolatey, run `makensis packaging/windows/vclass.nsi`, and
   produce `V-Class-Setup-x64.exe` beside the zip.
7. Upload both artifacts; a `v*` tag attaches both to a release.

There is **no** Electron and no Tauri bundle. The installer is a per-user NSIS package (no administrator
rights); it installs `vclass-server.exe` + `web/`, creates Desktop/Start Menu shortcuts, registers an
uninstaller, and preserves `%USERPROFILE%\.vclass` on uninstall. The portable zip remains for users who
do not want an installer.

Two constraints this repository imposes on every workflow, both learned from real failures:

- **SHA-256 objects.** `init.defaultObjectFormat=sha256` must be in the job environment and the checkout
  must fetch refs (`fetch-depth: 0`); fetching a bare commit id fails.
- **Line endings.** `.gitattributes` pins LF.

The zip is built from `main` on every push, so no branch or pull request is needed. Note that
`workflow_dispatch` is unusable from the development sandbox (its git gateway rewrites commit ids, so
`actions/checkout` is handed a ref GitHub cannot fetch); a push to `main` is the reliable trigger.

## What the zip contains

- `vclass-server.exe` — static app, SSE relay, WebRTC signalling, share tickets, store API, AI proxy and
  hardware report, all in one Rust binary.
- `web/` — the built classroom.
- `start.bat` — runs `vclass-server.exe --root web --app`.
- `README.md` — the same run instructions.

The Windows release bundles Python 3.12 + SymPy and optionally the 357 MB int8 Bengali ASR graph; a
source checkout does not. Not bundled: a code-signing certificate, WebView2, and neural TTS weights.
`KNOWN_LIMITATIONS.md` says what each omission costs.
