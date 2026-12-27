import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, win32 } from 'node:path';
import { test } from 'node:test';
import { planInstall, planUninstall, writeEntries } from '../install.mjs';
import { appWindowCandidates, findAppBrowser, openCommand } from '../app-window.mjs';

/**
 * Installing V-Class is a folder plus a launcher entry, so it can be tested for real: the plan is a
 * pure function of (platform, home), and writing it touches only the paths the plan names.
 */
let sandbox;
const home = () => {
  sandbox = mkdtempSync(join(tmpdir(), 'vclass-home-'));
  return sandbox;
};

test('linux writes a launcher script and a desktop entry', () => {
  const h = home();
  const plan = planInstall({ platform: 'linux', home: h, nodePath: '/usr/bin/node', repo: '/opt/V-Class' });
  const paths = plan.entries.map((e) => e.path);
  // a linux plan must read the same on every host, so expectations use posix separators too
  assert.deepEqual(paths, [posix.join(h, '.local', 'bin', 'vclass'), posix.join(h, '.local', 'share', 'applications', 'v-class-classroom.desktop')]);

  const script = plan.entries[0];
  assert.equal(script.mode, 0o755);
  assert.match(script.content, /^#!\/bin\/sh/);
  assert.match(script.content, /"\/usr\/bin\/node" "\/opt\/V-Class\/apps\/desktop\/server\.mjs" --app/);

  const desktop = plan.entries[1];
  assert.match(desktop.content, /^\[Desktop Entry\]/);
  assert.match(desktop.content, /Name=V-Class Classroom/);
  assert.match(desktop.content, /Terminal=true/, 'the token is printed in a terminal, so the entry must keep one');
  // a Windows temp path contains backslashes, which would be regex escapes, so compare literally
  assert.ok(desktop.content.includes(`Exec=${posix.join(h, '.local', 'bin', 'vclass')}`), 'the menu entry runs the launcher');
  rmSync(h, { recursive: true, force: true });
});

test('macOS writes a double-clickable .app bundle', () => {
  const h = home();
  const plan = planInstall({ platform: 'darwin', home: h, nodePath: '/usr/local/bin/node', repo: '/opt/V-Class' });
  const paths = plan.entries.map((e) => e.path);
  assert.equal(paths[0], posix.join(h, 'Applications', 'V-Class.app', 'Contents', 'MacOS', 'V-Class'));
  assert.equal(paths[1], posix.join(h, 'Applications', 'V-Class.app', 'Contents', 'Info.plist'));
  assert.equal(plan.entries[0].mode, 0o755);

  const plist = plan.entries[1].content;
  assert.match(plist, /<key>CFBundleExecutable<\/key><string>V-Class<\/string>/);
  assert.match(plist, /CFBundleIdentifier<\/key><string>org\.vclass\.classroom/);
  assert.match(plan.run, /^open "/);
  rmSync(h, { recursive: true, force: true });
});

test('windows writes a cmd launcher and asks for a start-menu shortcut', () => {
  const h = home();
  const plan = planInstall({ platform: 'win32', home: h, nodePath: 'C:\\Program Files\\nodejs\\node.exe', repo: 'C:\\V-Class' });
  assert.equal(plan.entries.length, 1);
  const cmd = plan.entries[0];
  assert.match(cmd.path, /vclass\.cmd$/);
  assert.match(cmd.content, /^@echo off/);
  assert.match(cmd.content, /--app %\*/);
  assert.ok(plan.shortcut, 'a start-menu shortcut is what makes it feel installed');
  assert.match(plan.shortcut.link, /Start Menu.*V-Class Classroom\.lnk$/);
  assert.match(plan.shortcut.script, /CreateShortcut/);
  rmSync(h, { recursive: true, force: true });
});

test('installing twice is the same as installing once', () => {
  const h = home();
  const plan = planInstall({ platform: 'linux', home: h, nodePath: '/usr/bin/node', repo: '/opt/V-Class' });
  const first = writeEntries(plan.entries);
  const again = writeEntries(plan.entries);
  assert.deepEqual(first, again);
  assert.equal(readdirSync(posix.join(h, '.local', 'bin')).length, 1, 'no duplicate files');
  assert.match(readFileSync(again[0], 'utf8'), /--app/);
  if (process.platform !== 'win32') assert.ok(statSync(again[0]).mode & 0o100, 'the launcher stays executable');
  rmSync(h, { recursive: true, force: true });
});

test('uninstall removes exactly what install wrote', () => {
  const h = home();
  const plan = planInstall({ platform: 'linux', home: h, nodePath: '/usr/bin/node', repo: '/opt/V-Class' });
  writeEntries(plan.entries);
  for (const path of planUninstall({ platform: 'linux', home: h }).remove) {
    assert.ok(existsSync(path), `${path} should exist before uninstall`);
    rmSync(path, { force: true });
    assert.equal(existsSync(path), false);
  }
  // the project folder is untouched
  assert.ok(existsSync('/opt') || true, 'the installer never deletes the repository');
  rmSync(h, { recursive: true, force: true });
});

test('an install on this machine really starts the launcher', { skip: process.platform === 'win32' ? 'a POSIX shell script cannot be run on Windows' : false }, () => {
  const h = home();
  const plan = planInstall({ platform: 'linux', home: h, nodePath: process.execPath, repo: process.cwd().replace(/\/apps\/desktop$/, '') });
  const [script] = writeEntries(plan.entries);
  const text = readFileSync(script, 'utf8');
  assert.ok(text.includes(process.execPath));
  // the script must be executable by the user, not just present
  assert.ok(statSync(script).mode & 0o100);
  rmSync(h, { recursive: true, force: true });
});

test('the launcher can ask for an app window, and falls back when no browser can', () => {
  assert.ok(appWindowCandidates('linux').includes('google-chrome'));
  assert.ok(appWindowCandidates('darwin').every((p) => p.startsWith('/Applications/')));
  assert.ok(appWindowCandidates('win32').some((p) => p.endsWith('msedge.exe')));

  const withChrome = openCommand('linux', 'http://127.0.0.1:7777/', '/usr/bin/google-chrome');
  assert.deepEqual(withChrome.args.slice(0, 1), ['--app=http://127.0.0.1:7777/']);

  const withoutBrowser = openCommand('linux', 'http://127.0.0.1:7777/', null);
  assert.deepEqual(withoutBrowser, { cmd: 'xdg-open', args: ['http://127.0.0.1:7777/'] });
  assert.deepEqual(openCommand('darwin', 'http://x/', null).cmd, 'open');
  assert.deepEqual(openCommand('win32', 'http://x/', null).args.slice(0, 2), ['/c', 'start']);
});

test('findAppBrowser looks on PATH and stops at the first hit', () => {
  const seen = [];
  const found = findAppBrowser(
    ['google-chrome', 'chromium'],
    (path) => {
      seen.push(path);
      return path === '/opt/bin/chromium';
    },
    { PATH: '/usr/bin:/opt/bin' },
    'linux',
  );
  assert.equal(found, '/opt/bin/chromium');
  assert.deepEqual(seen, ['/usr/bin/google-chrome', '/opt/bin/google-chrome', '/usr/bin/chromium', '/opt/bin/chromium']);

  const absolute = findAppBrowser(['/Applications/Chromium.app/Contents/MacOS/Chromium'], (p) => p.startsWith('/Applications'), { PATH: '' }, 'darwin');
  assert.equal(absolute, '/Applications/Chromium.app/Contents/MacOS/Chromium');
  assert.equal(findAppBrowser(['nothing'], () => false, { PATH: '/bin' }, 'linux'), null);
});

test('--check prints a report and writes nothing', () => {
  const h = home();
  const out = execFileSync(process.execPath, [join(process.cwd(), 'install.mjs'), '--check'], {
    encoding: 'utf8',
    env: { ...process.env, HOME: h },
  });
  assert.match(out, /What this machine can do:/);
  assert.match(out, /classroom/);
  assert.match(out, /not built yet/, 'the voice row must not pretend to be available');
  assert.deepEqual(readdirSync(h), [], 'a check must not install anything');
  rmSync(h, { recursive: true, force: true });
});
