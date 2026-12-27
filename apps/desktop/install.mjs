#!/usr/bin/env node
/**
 * Install V-Class on this laptop or desktop, without a compiler.
 *
 * What "install" means here, honestly: the app is a folder plus a launcher entry. This script builds
 * the web app, optionally builds the Rust classroom store, and writes a real launcher for the current
 * OS — a `.desktop` entry on Linux, a double-clickable `.app` on macOS, a Start-menu shortcut on
 * Windows. The launcher opens the classroom in a browser app window (no tabs, no address bar).
 *
 * It is not a signed .exe/.dmg/.AppImage; that needs a Tauri build on a machine with the desktop
 * toolchain and is a separate, documented step (ADR-015, ADR-019).
 *
 * Usage:
 *   node install.mjs              install for the current user
 *   node install.mjs --check      report the hardware and what it can do, write nothing
 *   node install.mjs --uninstall  remove the launcher entries (the folder stays)
 *   node install.mjs --no-build   skip npm build / cargo build
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatReport, systemReport } from './system-info.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoDir = resolve(here, '..', '..');
const args = process.argv.slice(2);

const APP_ID = 'v-class-classroom';
const APP_NAME = 'V-Class Classroom';

const quote = (value) => `"${String(value).replace(/"/g, '\\"')}"`;

/** The shell script the launcher runs, on Linux and macOS. */
function unixLauncher({ nodePath, serverPath }) {
  return `#!/bin/sh
# V-Class classroom launcher (written by apps/desktop/install.mjs)
exec ${quote(nodePath)} ${quote(serverPath)} --app "$@"
`;
}

function windowsLauncher({ nodePath, serverPath }) {
  return `@echo off\r
rem V-Class classroom launcher (written by apps\\desktop\\install.mjs)\r
"${nodePath}" "${serverPath}" --app %*\r
`;
}

function macPlist() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key><string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key><string>org.vclass.classroom</string>
  <key>CFBundleVersion</key><string>0.1.0</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>V-Class</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`;
}

function linuxDesktop({ binPath }) {
  return `[Desktop Entry]
Type=Application
Name=${APP_NAME}
GenericName=AI virtual classroom
Comment=Offline classroom: a real teacher speaks, a virtual teacher writes
Exec=${binPath}
Terminal=true
Categories=Education;Teaching;
StartupNotify=false
`;
}

/**
 * Pure: what the install writes, for a given OS and home directory. Tests drive this without
 * touching a real profile.
 */
export function planInstall({ platform = process.platform, home = homedir(), nodePath = process.execPath, repo = repoDir } = {}) {
  // a Linux plan must look the same wherever it is computed: use the target OS's separator, not the host's
  const join = platform === 'win32' ? win32.join : posix.join;
  const serverPath = join(repo, 'apps', 'desktop', 'server.mjs');
  if (platform === 'darwin') {
    const root = join(home, 'Applications', 'V-Class.app');
    return {
      entries: [
        { path: join(root, 'Contents', 'MacOS', 'V-Class'), content: unixLauncher({ nodePath, serverPath }), mode: 0o755 },
        { path: join(root, 'Contents', 'Info.plist'), content: macPlist(), mode: 0o644 },
      ],
      run: `open ${quote(root)}`,
    };
  }
  if (platform === 'win32') {
    const dir = join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'V-Class');
    const cmdPath = join(dir, 'vclass.cmd');
    const startMenu = join(process.env.APPDATA || join(home, 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
    return {
      entries: [{ path: cmdPath, content: windowsLauncher({ nodePath, serverPath }), mode: 0o644 }],
      run: `"${cmdPath}"`,
      // a shortcut is created by PowerShell after the .cmd exists; the .cmd alone already works
      shortcut: {
        link: join(startMenu, `${APP_NAME}.lnk`),
        target: cmdPath,
        script:
          `$s=(New-Object -ComObject WScript.Shell).CreateShortcut(${JSON.stringify(join(startMenu, `${APP_NAME}.lnk`))});` +
          `$s.TargetPath=${JSON.stringify(cmdPath)};$s.WorkingDirectory=${JSON.stringify(dir)};` +
          `$s.IconLocation='%SystemRoot%\\System32\\shell32.dll,14';$s.Save()`,
      },
    };
  }
  const binPath = join(home, '.local', 'bin', 'vclass');
  const dataHome = process.env.XDG_DATA_HOME || join(home, '.local', 'share');
  return {
    entries: [
      { path: binPath, content: unixLauncher({ nodePath, serverPath }), mode: 0o755 },
      { path: join(dataHome, 'applications', `${APP_ID}.desktop`), content: linuxDesktop({ binPath }), mode: 0o644 },
    ],
    run: binPath,
  };
}

/** Pure: everything install wrote, so uninstall removes exactly that and nothing else. */
export function planUninstall({ platform = process.platform, home = homedir() } = {}) {
  const join = platform === 'win32' ? win32.join : posix.join;
  if (platform === 'darwin') return { remove: [join(home, 'Applications', 'V-Class.app')] };
  if (platform === 'win32') {
    return {
      remove: [
        join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'V-Class'),
        join(
          process.env.APPDATA || join(home, 'AppData', 'Roaming'),
          'Microsoft',
          'Windows',
          'Start Menu',
          'Programs',
          `${APP_NAME}.lnk`,
        ),
      ],
    };
  }
  const dataHome = process.env.XDG_DATA_HOME || join(home, '.local', 'share');
  return { remove: [join(home, '.local', 'bin', 'vclass'), join(dataHome, 'applications', `${APP_ID}.desktop`)] };
}

export function writeEntries(entries) {
  for (const entry of entries) {
    mkdirSync(dirname(entry.path), { recursive: true });
    writeFileSync(entry.path, entry.content, { mode: entry.mode });
    try {
      chmodSync(entry.path, entry.mode);
    } catch {
      /* Windows: mode is advisory, the file already exists */
    }
  }
  return entries.map((e) => e.path);
}

function newestMtime(dir) {
  let newest = 0;
  const walk = (current) => {
    for (const name of readdirSync(current, { withFileTypes: true })) {
      if (name.name === 'node_modules' || name.name === 'dist') continue;
      const full = join(current, name.name);
      if (name.isDirectory()) walk(full);
      else newest = Math.max(newest, statSync(full).mtimeMs);
    }
  };
  if (existsSync(dir)) walk(dir);
  return newest;
}

function buildWeb() {
  const web = join(repoDir, 'apps', 'web');
  const distIndex = join(web, 'dist', 'index.html');
  const needsBuild = !existsSync(distIndex) || newestMtime(join(web, 'src')) > statSync(distIndex).mtimeMs;
  if (!existsSync(join(web, 'node_modules'))) {
    console.log('installing web dependencies (first run only)…');
    execFileSync('npm', ['ci', '--silent'], { cwd: web, stdio: 'inherit' });
  }
  if (needsBuild) {
    console.log('building the classroom…');
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: web, stdio: 'inherit' });
  } else {
    console.log('the classroom build is up to date.');
  }
}

function buildStore() {
  const binary = process.platform === 'win32' ? 'vclass-core.exe' : 'vclass-core';
  if (existsSync(join(repoDir, 'crates', 'vclass-core', 'target', 'release', binary))) {
    console.log('the classroom store is already built.');
    return;
  }
  try {
    console.log('building the classroom store (Rust, one time)…');
    execFileSync('cargo', ['build', '--release'], { cwd: join(repoDir, 'crates', 'vclass-core'), stdio: 'inherit' });
  } catch {
    console.log('cargo is not available: classes will stay in the browser instead of a file.');
    console.log('install Rust (https://rustup.rs) and run this installer again to store classes on disk.');
  }
}

async function main() {
  if (args.includes('--check')) {
    const report = await systemReport();
    console.log(args.includes('--json') ? JSON.stringify(report, null, 2) : formatReport(report));
    return 0;
  }

  if (args.includes('--uninstall')) {
    const { remove } = planUninstall();
    for (const path of remove) {
      const existed = existsSync(path);
      rmSync(path, { recursive: true, force: true });
      console.log(`${existed ? 'removed' : 'already gone'}: ${path}`);
    }
    console.log('The project folder and your classes were left alone.');
    return 0;
  }

  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) {
    console.error(`Node ${process.version} is too old: V-Class needs Node 18 or newer (nodejs.org).`);
    return 1;
  }

  if (!args.includes('--no-build')) buildWeb();
  if (!args.includes('--no-build')) buildStore();

  const plan = planInstall();
  const written = writeEntries(plan.entries);
  if (plan.shortcut) {
    try {
      execFileSync('powershell', ['-NoProfile', '-Command', plan.shortcut.script], { stdio: 'ignore' });
      written.push(plan.shortcut.link);
    } catch {
      console.log('could not create the Start-menu shortcut; the .cmd below still works.');
    }
  }

  console.log('');
  console.log('V-Class is installed for this user:');
  for (const path of written) console.log(`  ${path}`);
  console.log('');
  console.log(`Start it with: ${plan.run}`);
  if (process.platform === 'linux') console.log('It is also in your application menu as "V-Class Classroom".');
  if (process.platform === 'darwin') console.log('It is also in ~/Applications — drag it to /Applications if you like.');
  if (process.platform === 'win32') console.log('It is also in the Start menu as "V-Class Classroom".');
  console.log('The first window prints the teacher token and the address students should open.');
  console.log('Remove the launcher with: node install.mjs --uninstall');
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().then((code) => process.exit(code));
}
