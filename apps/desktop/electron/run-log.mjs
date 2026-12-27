/**
 * A log the teacher can send when something breaks.
 *
 * The first installed build died with a dialog and nothing else: no file, no stack, no way to tell
 * what happened. Every crash and every line the classroom server prints now lands in a dated file next
 * to the classes, and the dialogs say where it is.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** One file per day, so a log never grows without bound and is easy to find. */
export function logFileName(date = new Date()) {
  return `vclass-${date.toISOString().slice(0, 10)}.log`;
}

export function logLine(kind, text, date = new Date()) {
  const body = String(text).replace(/\s+$/u, '');
  return `[${date.toISOString()}] ${String(kind).padEnd(5)} ${body}\n`;
}

/**
 * Append to the log under `dir`. Returns the path it writes to. A logger that cannot write must never
 * take the application down with it, so failures are swallowed on purpose.
 */
export function createLogger(dir, { now = () => new Date() } = {}) {
  const file = () => join(dir, logFileName(now()));
  return {
    path: file,
    write(kind, text) {
      try {
        mkdirSync(dir, { recursive: true });
        appendFileSync(file(), logLine(kind, text, now()));
      } catch {
        /* a log is a courtesy; losing it must not lose the lesson */
      }
    },
  };
}
