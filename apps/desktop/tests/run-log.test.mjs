import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createLogger, logFileName, logLine } from '../electron/run-log.mjs';

test('one file per day, so the log is findable and bounded', () => {
  assert.equal(logFileName(new Date('2026-12-27T10:00:00Z')), 'vclass-2026-12-27.log');
});

test('a line says when, what, and what was said', () => {
  const line = logLine('ERR', 'boom\n', new Date('2026-12-27T10:00:00Z'));
  assert.equal(line, '[2026-12-27T10:00:00.000Z] ERR   boom\n');
});

test('entries append in order, in the directory asked for', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'vclass-log-')), 'logs');
  const fixed = new Date('2026-12-27T10:00:00Z');
  const logger = createLogger(dir, { now: () => fixed });
  logger.write('BOOT', 'started');
  logger.write('INFO', 'student joined');

  assert.equal(logger.path(), join(dir, 'vclass-2026-12-27.log'));
  const text = readFileSync(logger.path(), 'utf8');
  assert.match(text, /BOOT\s+started/);
  assert.match(text, /INFO\s+student joined/);
  assert.ok(text.indexOf('started') < text.indexOf('student joined'), 'later entries stay later');
});

test('a logger that cannot write never throws: the lesson matters more than the log', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'vclass-log-')), 'not-a-directory');
  writeFileSync(file, 'x');
  const logger = createLogger(file); // the "directory" is a file, so mkdir fails
  assert.doesNotThrow(() => logger.write('ERR', 'swallowed'));
});
