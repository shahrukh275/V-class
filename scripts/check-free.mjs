#!/usr/bin/env node
/**
 * Free-only gate.
 *
 * V-Class must run with no paid service, no metered API and no non-commercial model. This script
 * fails the build when a runtime dependency is not on the reviewed free list, or when shipped code
 * mentions a paid media/AI/cloud endpoint or a credential for one. Documentation may discuss paid
 * alternatives; only code and manifests are scanned.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Reviewed runtime dependencies and their licences. A new one needs a human licence check first. */
export const FREE_RUNTIME = {
  katex: 'MIT',
  'pdfjs-dist': 'Apache-2.0',
  'livekit-client': 'Apache-2.0',
  qrcode: 'MIT',
  react: 'MIT',
  'react-dom': 'MIT',
  three: 'MIT',
};

export const FREE_DEV = {
  '@types/katex': 'MIT',
  '@types/qrcode': 'MIT',
  '@types/react': 'MIT',
  '@types/react-dom': 'MIT',
  '@types/three': 'MIT',
  '@vitejs/plugin-react': 'MIT',
  jsdom: 'MIT',
  typescript: 'Apache-2.0',
  vite: 'MIT',
  vitest: 'MIT',
};

export const FREE_PYTHON = { sympy: 'BSD-3-Clause' };
export const FREE_RUST = {
  rusqlite: 'MIT',
  serde: 'MIT OR Apache-2.0',
  serde_json: 'MIT OR Apache-2.0',
  sha2: 'MIT OR Apache-2.0',
  tempfile: 'MIT OR Apache-2.0',
  axum: 'MIT',
  tokio: 'MIT',
  'tokio-stream': 'MIT',
  'tokio-util': 'MIT',
  rand: 'MIT OR Apache-2.0',
  hmac: 'MIT OR Apache-2.0',
  hex: 'MIT OR Apache-2.0',
  base64: 'MIT OR Apache-2.0',
  scrypt: 'MIT OR Apache-2.0',
  argon2: 'MIT OR Apache-2.0',
  subtle: 'BSD-3-Clause',
  reqwest: 'MIT OR Apache-2.0',
  'if-addrs': 'MIT OR Apache-2.0',
  sysinfo: 'MIT',
  tower: 'MIT',
  'http-body-util': 'MIT',
  'vclass-core': 'MIT',
  cc: 'MIT OR Apache-2.0',
};

/** Hosts that mean a metered service. Keep this list about services, not licences. */
export const PAID_HOSTS = [
  'api.openai.com',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
  'api.deepgram.com',
  'api.elevenlabs.io',
  'api.twilio.com',
  'api.agora.io',
  'api.daily.co',
  'api.livekit.cloud',
  'api.mux.com',
  'api.stripe.com',
  'api.cloudinary.com',
  'api.mapbox.com',
  'firebaseio.com',
  'supabase.co',
  'amazonaws.com',
  'management.azure.com',
  'sentry.io',
  'datadoghq.com',
  'auth0.com',
  'clerk.com',
  'vonage.com',
];

/** Environment variables that belong to a paid provider. */
export const PAID_KEYS = [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'DEEPGRAM_API_KEY',
  'ELEVENLABS_API_KEY',
  'TWILIO_AUTH_TOKEN',
  'AGORA_APP_ID',
  'LIVEKIT_API_SECRET',
  'DAILY_API_KEY',
  'MUX_TOKEN_SECRET',
  'STRIPE_SECRET_KEY',
];

const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.py', '.rs', '.json', '.toml', '.yml', '.yaml', '.sql']);

/** Returns `file:line: what` for every paid host or credential found in `text`. */
export function scanText(text, file = 'input') {
  const hits = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    const at = `${file}:${index + 1}`;
    for (const host of PAID_HOSTS) if (line.includes(host)) hits.push(`${at}: paid service host ${host}`);
    for (const key of PAID_KEYS) if (line.includes(key)) hits.push(`${at}: paid provider credential ${key}`);
  });
  return hits;
}

/** Checks a parsed package.json dependency map against a reviewed free list. */
export function manifestProblems(deps, allowed, kind = 'runtime') {
  const problems = [];
  for (const name of Object.keys(deps ?? {})) {
    if (!(name in allowed)) problems.push(`${kind} dependency ${name} is not on the free list — check its licence and add it`);
  }
  return problems;
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist' || name === 'target' || name === 'tests') continue;
    if (name === 'build') continue; // generated (Android/Gradle) output, not product source
    if (name === 'web' && dir.replaceAll('\\', '/').endsWith('/src/main/assets')) continue; // APK-packed web build
    if (name.includes('.test.')) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, files);
    else if (CODE_EXT.has(extname(name))) files.push(path);
  }
  return files;
}


/** Product source under these roots must not be hand-written JavaScript; the UI is TypeScript. */
export function languageProblems(root) {
  const problems = [];
  for (const dir of ['apps', 'crates', 'services']) {
    for (const file of walk(join(root, dir))) {
      const rel = file.slice(root.length + 1).replaceAll('\\', '/');
      if (rel.startsWith('apps/web/public/')) continue; // generated service worker
      if (/\.(js|mjs|cjs)$/.test(rel)) {
        problems.push(`${rel}: hand-written JavaScript product source is not allowed; use TypeScript`);
      }
    }
  }
  return problems;
}

/** Runs the whole gate against a repository root; returns the list of problems. */
export function checkRepo(root) {
  const problems = [];
  const web = JSON.parse(readFileSync(join(root, 'apps/web/package.json'), 'utf8'));
  problems.push(...manifestProblems(web.dependencies, FREE_RUNTIME, 'web runtime'));
  problems.push(...manifestProblems(web.devDependencies, FREE_DEV, 'web dev'));

  const requirements = readFileSync(join(root, 'services/ai/requirements.txt'), 'utf8');
  for (const line of requirements.split(/\r?\n/)) {
    const name = line.trim().match(/^([A-Za-z0-9_.-]+)/)?.[1];
    if (name && !line.trim().startsWith('#') && !(name in FREE_PYTHON)) {
      problems.push(`python dependency ${name} is not on the free list`);
    }
  }

  for (const manifest of ['crates/vclass-core/Cargo.toml', 'crates/vclass-server/Cargo.toml']) {
    const cargo = readFileSync(join(root, manifest), 'utf8');
    for (const match of cargo.matchAll(/^([A-Za-z0-9_-]+)\s*=\s*(?:"|\{)/gm)) {
      const name = match[1];
      if (['name', 'version', 'edition', 'license', 'description', 'path', 'workspace', 'resolver', 'lto', 'codegen-units', 'strip'].includes(name)) continue;
      if (!(name in FREE_RUST)) problems.push(`${manifest}: rust dependency ${name} is not on the free list`);
    }
  }

  problems.push(...languageProblems(root));

  for (const dir of ['apps/web/src', 'apps/desktop', 'services/ai', 'crates/vclass-core/src', 'crates/vclass-server/src', 'crates/vclass-server/cpp', 'scripts']) {
    for (const file of walk(join(root, dir))) {
      if (file.endsWith('check-free.mjs')) continue;
      problems.push(...scanText(readFileSync(file, 'utf8'), file.slice(root.length + 1)));
    }
  }
  return problems;
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const root = resolve(process.argv[2] ?? process.cwd());
  const problems = checkRepo(root);
  if (problems.length) {
    console.error('free-only gate failed:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log('free-only gate: runtime and dev dependencies are on the reviewed free list; no paid host or credential in shipped code.');
}
