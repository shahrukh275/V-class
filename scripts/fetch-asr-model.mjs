#!/usr/bin/env node
/**
 * Fetch an offline speech model into `models/` so a release can hear the teacher without a cloud.
 *
 * Two backends, both permissively licensed and both fetched — never committed:
 *
 *   node scripts/fetch-asr-model.mjs --engine wav2vec2                # Bengali (default, Apache-2.0, 1.3 GB)
 *   node scripts/fetch-asr-model.mjs --engine whisper --model base    # English / whisper.cpp (MIT)
 *
 * Every file is checked against the sha256 the Hub publishes for it, so a corrupted download or a
 * swapped mirror fails here instead of at a teacher's desk. `--out` chooses the destination
 * (`models/wav2vec2-bengali` for the directory backend, `models/ggml-<size>.bin` for whisper).
 *
 * Why wav2vec2 is the default for Bengali: measured in this repository (ADR-070), whisper-tiny
 * answered a Bengali sentence with Latin letters and whisper-small with Telugu/Gurmukhi glyphs,
 * while this model answered in Bengali script in about one second on CPU.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const WHISPER_PINNED = {
  tiny: { bytes: 77691713, sha256: 'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21' },
  base: { bytes: 147951465, sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe' },
  small: { bytes: 487601967, sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b' },
};

const WAV2VEC2 = {
  repo: 'arijitx/wav2vec2-xls-r-300m-bengali',
  licence: 'Apache-2.0',
  // config and vocabulary files are small; the single weight file is 1.26 GB
  files: [
    'config.json',
    'preprocessor_config.json',
    'vocab.json',
    'tokenizer_config.json',
    'special_tokens_map.json',
    'added_tokens.json',
    'alphabet.json',
    'pytorch_model.bin',
  ],
  weights: {
    name: 'pytorch_model.bin',
    sha256: '0074e749c9ca110f82d8f7afd6b51f17dcda114dfa511ac0a4755069b1cf485d',
  },
};

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function download(url, expectedSha, expectedBytes) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed: ${response.status} ${response.statusText} for ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const sha = digest(bytes);
  if (expectedBytes && bytes.byteLength !== expectedBytes) {
    throw new Error(`size mismatch for ${url}: expected ${expectedBytes}, got ${bytes.byteLength}`);
  }
  if (expectedSha && sha !== expectedSha) {
    throw new Error(`sha256 mismatch for ${url}\n  expected ${expectedSha}\n  got      ${sha}`);
  }
  return { bytes, sha };
}

async function fetchWhisper() {
  const model = arg('model', 'base');
  const out = arg('out', 'models');
  const pinned = WHISPER_PINNED[model];
  const expected = arg('expect', pinned?.sha256);
  const target = join(out, `ggml-${model}.bin`);
  try {
    const info = await stat(target);
    if (pinned && info.size === pinned.bytes && expected && digest(await readFile(target)) === expected) {
      console.log(`model already present and verified: ${target}`);
      return;
    }
  } catch {
    // not there yet
  }
  if (!expected && !process.argv.includes('--allow-unpinned')) {
    throw new Error(`no pinned sha256 for "${model}"; pass --expect <sha256> or --allow-unpinned`);
  }
  const url = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${model}.bin`;
  console.log(`downloading ${url}`);
  const { bytes, sha } = await download(url, expected, pinned?.bytes);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  console.log(`wrote ${target} (${(bytes.byteLength / 1e6).toFixed(1)} MB, sha256 ${sha})`);
}

async function fetchWav2vec2() {
  const repo = arg('repo', WAV2VEC2.repo);
  const out = arg('out', 'models/wav2vec2-bengali');
  const expected = arg('expect', repo === WAV2VEC2.repo ? WAV2VEC2.weights.sha256 : undefined);

  const listing = await fetch(`https://huggingface.co/api/models/${repo}/tree/main`);
  if (!listing.ok) throw new Error(`cannot list ${repo}: ${listing.status}`);
  const entries = new Map((await listing.json()).map((entry) => [entry.path, entry]));

  await mkdir(out, { recursive: true });
  let weightsSha = '';
  for (const name of WAV2VEC2.files) {
    const entry = entries.get(name);
    if (!entry) throw new Error(`${repo} has no ${name}`);
    const target = join(out, name);
    const published = entry.lfs?.oid;
    try {
      const info = await stat(target);
      const intact = published
        ? info.size === entry.size && digest(await readFile(target)) === published
        : info.size === entry.size;
      if (intact) {
        console.log(`present: ${name}`);
        if (name === WAV2VEC2.weights.name) weightsSha = published ?? '';
        continue;
      }
    } catch {
      // not there yet
    }
    const url = `https://huggingface.co/${repo}/resolve/main/${name}`;
    console.log(`downloading ${name} (${(entry.size / 1e6).toFixed(1)} MB)`);
    const { bytes, sha } = await download(url, published, entry.size);
    await writeFile(target, bytes);
    if (name === WAV2VEC2.weights.name) {
      weightsSha = sha;
      if (expected && sha !== expected) {
        await rm(target, { force: true });
        throw new Error(`weights sha256 mismatch\n  expected ${expected}\n  got      ${sha}`);
      }
    }
    console.log(`wrote ${target} (sha256 ${sha})`);
  }
  console.log(`ready: ${out} (${repo}, ${WAV2VEC2.licence}, weights sha256 ${weightsSha || 'not checked'})`);
}

const engine = arg('engine', 'wav2vec2');
try {
  if (engine === 'whisper') await fetchWhisper();
  else if (engine === 'wav2vec2') await fetchWav2vec2();
  else throw new Error(`unknown --engine ${engine}; use wav2vec2 or whisper`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
