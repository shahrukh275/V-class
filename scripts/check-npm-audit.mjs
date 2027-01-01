#!/usr/bin/env node
// npm audit gate for the shipped browser bundle.
//
// `npm audit --audit-level=high` is the right default, but a pinned dependency can carry a high
// advisory we cannot patch yet. An exception is allowed only when it names the advisory, says why,
// points at the mitigation in the source, and expires — and a stale entry fails the build too, so
// the list cannot rot. Run from the repository root: `node scripts/check-npm-audit.mjs`.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ALLOW = [
  {
    id: 'GHSA-wgrm-67xf-hhpq',
    package: 'pdfjs-dist',
    reason:
      'PDF.js 2.16 is pinned for the Android 11 WebView (a newer build needs syntax that WebView rejects). ' +
      'isEvalSupported: false is the vendor mitigation for this range and tests/pdf-import.test.ts pins it.',
    mitigation: { file: 'apps/web/src/pdf-import.ts', must: 'isEvalSupported: false' },
    until: '2027-07-01',
  },
];

function audit() {
  try {
    const out = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
      cwd: join(root, 'apps/web'),
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    return JSON.parse(out);
  } catch (error) {
    // npm exits 1 when it finds anything; the JSON report is still on stdout.
    const out = error.stdout?.toString() ?? '';
    if (!out.trim()) throw error;
    return JSON.parse(out);
  }
}

const report = audit();
const found = Object.entries(report.vulnerabilities ?? {})
  .filter(([, item]) => item.severity === 'high' || item.severity === 'critical')
  .map(([name, item]) => ({
    name,
    severity: item.severity,
    ids: (item.via ?? [])
      .filter((via) => typeof via === 'object')
      .map((via) => ({ id: (via.url ?? '').split('/').pop(), title: via.title, url: via.url })),
  }));

const problems = [];
const used = new Set();

for (const item of found) {
  for (const advisory of item.ids.length ? item.ids : [{ id: undefined }]) {
    const allowed = ALLOW.find(
      (entry) => entry.package === item.name && (advisory.id ? entry.id === advisory.id : false),
    );
    if (!allowed) {
      problems.push(
        `${item.severity}: ${item.name} — ${advisory.id ?? 'unknown advisory'} ${advisory.title ?? ''} ${advisory.url ?? ''}`.trim(),
      );
      continue;
    }
    used.add(allowed.id);
    if (Date.parse(allowed.until) < Date.now()) {
      problems.push(`the exception for ${allowed.id} expired on ${allowed.until}; fix or re-justify it`);
    }
    const path = join(root, allowed.mitigation.file);
    if (!existsSync(path)) {
      problems.push(`${allowed.id}: the mitigation file ${allowed.mitigation.file} is gone`);
    } else if (!readFileSync(path, 'utf8').includes(allowed.mitigation.must)) {
      problems.push(`${allowed.id}: ${allowed.mitigation.file} no longer contains "${allowed.mitigation.must}"`);
    }
  }
}

for (const entry of ALLOW) {
  if (!used.has(entry.id)) {
    problems.push(`the exception for ${entry.id} is stale — npm no longer reports it; remove the entry`);
  }
}

if (problems.length) {
  console.error('npm audit gate failed:');
  for (const line of problems) console.error(`  - ${line}`);
  process.exit(1);
}

console.log(
  `npm audit gate: no unexplained high or critical runtime advisory (${found.length} allowed: ${[...used].join(', ') || 'none'})`,
);
