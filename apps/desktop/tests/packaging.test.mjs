/**
 * The installer must carry every file the application imports.
 *
 * v0.1.0 shipped without `readiness.mjs`: `main.mjs` imported it, the packager did not copy it, and the
 * installed app died at startup with ERR_MODULE_NOT_FOUND. This test is the guard that was missing —
 * it reads the imports out of the entry points and insists the package lists name them.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const ELECTRON_DIR = fileURLToPath(new URL('../electron/', import.meta.url));
const CLASSROOM_DIR = fileURLToPath(new URL('..', import.meta.url));

const read = (path) => readFileSync(path, 'utf8');
const pkg = JSON.parse(read(join(ELECTRON_DIR, 'package.json')));
const build = pkg.build;

/** Relative module specifiers (`./x.mjs`) a file imports. */
function localImports(source) {
  const found = new Set();
  for (const match of source.matchAll(/(?:from|import)\s+'(\.[^']+)'/g)) {
    const spec = match[1].replace(/^\.\//, '');
    if (spec.endsWith('.mjs')) found.add(spec);
  }
  return [...found];
}

test('every module the Electron shell imports is inside the asar', () => {
  const imports = localImports(read(join(ELECTRON_DIR, 'main.mjs')));
  assert.ok(imports.length > 0, 'main.mjs should import at least one local module');
  for (const file of imports) {
    assert.ok(build.files.includes(file), `${file} is imported by main.mjs but missing from build.files`);
  }
});

test('no module in the shell directory is left out by accident', () => {
  const onDisk = readdirSync(ELECTRON_DIR).filter((name) => name.endsWith('.mjs'));
  for (const file of onDisk) {
    assert.ok(build.files.includes(file), `${file} exists but is not packaged; add it to build.files or delete it`);
  }
});

test('every module the classroom server imports is copied into resources', () => {
  const filter = new Set(build.extraResources.find((entry) => entry.to === 'classroom').filter);
  for (const file of localImports(read(join(CLASSROOM_DIR, 'server.mjs')))) {
    assert.ok(filter.has(file), `${file} is imported by server.mjs but missing from extraResources`);
  }
});

test('the store is taken from the workspace target, where cargo actually writes it', () => {
  const core = build.extraResources.find((entry) => entry.to === 'classroom/bin/vclass-core.exe');
  assert.ok(core, 'the SQLite store must be packaged');
  assert.ok(
    core.from.endsWith('target/release/vclass-core.exe'),
    `expected the workspace target, got ${core.from}`,
  );
  assert.ok(
    !core.from.includes('crates/vclass-core/target'),
    'this repository is a cargo workspace, so the binary is never under the crate directory',
  );
});

test('the packaged app keeps what the classroom needs to open a window', () => {
  const extra = build.extraResources.map((entry) => entry.to);
  assert.ok(extra.includes('classroom'), 'the classroom server and its modules');
  assert.ok(extra.includes('classroom/web'), 'the built web app the window loads');
  assert.ok(extra.includes('classroom/bin/vclass-core.exe'), 'the SQLite store');
  assert.equal(build.win.icon, '../../../assets/icon.ico', 'the installer icon is the multi-size .ico');
});
