import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { violations } from './check-languages.mjs';

test('a source file outside its language tree is reported', () => {
  const root = mkdtempSync(join(tmpdir(), 'vclass-lang-'));
  mkdirSync(join(root, 'services/gateway'), { recursive: true });
  mkdirSync(join(root, 'crates/vclass-server/cpp'), { recursive: true });
  writeFileSync(join(root, 'services/gateway/main.go'), 'package main\n');
  writeFileSync(join(root, 'crates/vclass-server/cpp/audio_codec.cpp'), '// c++\n');
  writeFileSync(join(root, 'services/gateway/wrong.rs'), 'fn main() {}\n');
  writeFileSync(join(root, 'crates/vclass-server/wrong.go'), 'package main\n');
  assert.deepEqual(violations(root).sort(), [
    'crates/vclass-server/wrong.go: belongs to Go online gateway',
    'services/gateway/wrong.rs: belongs to Rust local server/store',
  ]);
});
