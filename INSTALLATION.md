# Installing V-Class

Two ways in. Use the first one if you want a normal Windows application; use the second if you are a
developer or your OS has no installer yet.

## 1. Windows installer (the product)

Download `V-Class-Setup-<version>-x64.exe` from the repository's Actions artifacts (or from a release once
one is published) and run it.

| | |
|---|---|
| Needs to be installed separately | **nothing** — the installer carries Chromium, Node and the classroom server |
| Where the app goes | `%LOCALAPPDATA%\Programs\V-Class` (per-user, no administrator rights required) |
| Where classes go | `%APPDATA%\V-Class\classroom.sqlite` |
| Shortcuts | Desktop and Start menu, "V-Class" |
| Uninstall | Settings → Apps → V-Class. **Your classes are kept** unless you tick "delete my class data" |
| Signature | **unsigned** — Windows SmartScreen will warn until a code-signing certificate is configured |

First run: the window opens on the teacher view. **Class → Copy student link** hands the address to
students on the same Wi-Fi. Everything except remote classrooms works offline.

The installer is built by `.github/workflows/release-windows.yml` on `windows-latest`. It is **not** built
in the development container: there is no Windows toolchain or display here, so any claim of a local
installer build would be false.

## 2. From source, on Windows, macOS or Linux

Needs [Node.js 18+](https://nodejs.org) once. After the first build the classroom runs offline.

```bash
git clone https://github.com/shahrukh275/V-class.git
cd V-class/apps/desktop
node install.mjs
```

That writes a launcher for this OS: a Start-menu shortcut plus `vclass.cmd` on Windows, a double-clickable
`V-Class.app` on macOS, a menu entry plus `~/.local/bin/vclass` on Linux. The launcher opens the classroom
in a browser app window (Chrome/Edge/Brave/Chromium) and prints the teacher token.

Optional extras:

- `cargo build --release` in `crates/vclass-core` stores classes in SQLite on disk. Without it classes live
  in the browser. The Windows installer ships this binary already.
- `pip install sympy` enables the optional local maths service (cubics, calculus, equation pairs).

Check what the machine can do without installing anything:

```bash
node install.mjs --check
```

Remove the launcher (your classes stay): `node install.mjs --uninstall`.

## Hardware

Target: Windows 10/11 x64, 8 GB RAM minimum, 16 GB recommended, any supported Intel Core i3/i5/i7/i9 or AMD
Ryzen, integrated graphics is enough, SSD recommended, a microphone only for voice features.

**Class → This computer** (and `node install.mjs --check`) reports the machine's profile: `low` (under 8 GB
or under 4 cores), `balanced` (8 GB with 4+ cores, or 16 GB with fewer than 8), `high` (16 GB with 8+
cores), `advanced` (32 GB+). The profile changes budgets, not features: the board, the classroom and the
local database work on every profile.

**Not tested on real target hardware yet.** No benchmark in this repository was produced on a Core i3
laptop; the numbers in `docs/06-delivery/mvp-verification.md` come from the development container.
