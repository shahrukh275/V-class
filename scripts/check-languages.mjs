#!/usr/bin/env node
/**
 * Language boundaries.
 *
 * C++ owns the native audio hot path, Rust the local server/store/security boundary, Go the online
 * gateway, Python the AI/SymPy sidecar, TypeScript the browser, and Java only the Android shell.
 * A new file in the wrong tree is a review failure, not a style preference. Build output,
 * node_modules, target and the generated APK web bundle are skipped.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['node_modules', 'target', 'build', 'dist', '.git', 'assets/web']);

export const RULES = [
  { ext: ['.cpp', '.cc', '.cxx', '.h', '.hpp'], allow: /^crates\/vclass-server\/cpp\//, owner: 'C++ native audio' },
  { ext: ['.rs'], allow: /^crates\//, owner: 'Rust local server/store' },
  { ext: ['.go'], allow: /^services\/gateway\//, owner: 'Go online gateway' },
  { ext: ['.py'], allow: /^(services\/ai\/|scripts\/)/, owner: 'Python AI/build tools' },
  { ext: ['.java'], allow: /^apps\/android\//, owner: 'Java Android shell' },
];

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

/** Returns `path: owner` for every source file outside its language boundary. */
export function violations(root) {
  const out = [];
  for (const dir of ['apps', 'crates', 'services']) {
    if (!existsSync(join(root, dir))) continue;
    for (const file of walk(join(root, dir))) {
      const rel = relative(root, file).replaceAll('\\', '/');
      const rule = RULES.find((candidate) => candidate.ext.some((ext) => rel.endsWith(ext)));
      if (rule && !rule.allow.test(rel)) out.push(`${rel}: belongs to ${rule.owner}`);
    }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const found = violations(process.cwd());
  if (found.length) {
    console.error(found.join('\n'));
    process.exit(1);
  }
  console.log('language boundaries: ok');
}
