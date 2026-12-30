# Installing V-Class

Two ways in. Use the first for a Windows classroom with no developer tools; use the second to build from
source on any OS.

## 1. Windows installer (recommended)

Download `V-Class-Setup-x64.exe` from the repository's Actions artifacts (or from a release once one is
published) and run it. It installs per-user under `%LOCALAPPDATA%\V-Class`, creates Desktop and Start
Menu shortcuts, and registers an uninstaller in Windows Settings. It does not need administrator rights.

Uninstall removes the program but **preserves** `%USERPROFILE%\.vclass` (the classroom SQLite file and
share definitions) unless you delete that folder yourself.

## 1b. Windows portable zip

Download `V-Class-windows-x64.zip`, unzip it, and run `start.bat`.

| | |
|---|---|
| Needs to be installed separately | **nothing** for the core classroom; a Chromium-family browser gives the app window |
| Where the app goes | wherever you unzipped it, or `%LOCALAPPDATA%\V-Class` from the installer |
| Where classes go | `%USERPROFILE%\.vclass\classroom.sqlite` |
| Start | `start.bat` (runs `vclass-server.exe --root web --app`) |
| Signature | **unsigned** — Windows SmartScreen will warn until a code-signing certificate is configured |

First run: the server opens the teacher view and prints the teacher token. **Class → Share** hands the
student link to the same Wi-Fi. Everything except remote classrooms works offline.

The installer is built by `.github/workflows/release-windows.yml` with NSIS on `windows-latest`; it is
**not** built in this Linux development container. CI silently installs the NSIS setup on a
`windows-latest` runner and starts the installed server; no GUI window is opened
yet. There is still no Tauri bundle or macOS/Linux installer.

## 2. From source, on Windows, macOS or Linux

Needs Rust (for the server) and Node.js 18+ (to build the web app). After the build the classroom runs
offline; the server does not need Node.

```bash
git clone https://github.com/shahrukh275/V-class.git
cd V-class/apps/web && npm ci && npm run build
cd ../..
cargo build --release -p vclass-server
./target/release/vclass-server --root apps/web/dist --app
```

The server prints the teacher token and the LAN address students should open.

Optional extras:

- `pip install sympy` enables the optional local maths service (cubics, calculus, equation pairs). Without
  it the offline TypeScript engine still answers, and the server says `AI service: not started`.
- `--data <file>` moves the SQLite classroom file; `--no-store` keeps classes in the browser only.

## Hardware

Target: Windows 10/11 x64, 8 GB RAM minimum, 16 GB recommended, any supported Intel Core i3/i5/i7/i9 or AMD
Ryzen, integrated graphics is enough, SSD recommended, a microphone only for voice features.

**Class → This computer** (from the running server's `/api/system`) reports the machine's profile: `low`
(under 8 GB or under 4 cores), `balanced` (8 GB with 4+ cores, or 16 GB with fewer than 8), `high` (16 GB
with 8+ cores), `advanced` (32 GB+). The profile changes budgets, not features: the board, the classroom
and the local database work on every profile.

**Not tested on real target hardware yet.** No benchmark in this repository was produced on a Core i3
laptop; the numbers in `docs/06-delivery/mvp-verification.md` come from the development container.
