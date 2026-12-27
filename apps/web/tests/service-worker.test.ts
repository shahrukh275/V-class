import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The service worker is not unit-testable in jsdom (no ServiceWorkerGlobalScope), but two of its rules are
 * load-bearing and easy to delete by accident: build assets are cache-first, and the launcher's live API
 * must never be cached. This pins both by reading the file.
 */
// read as it is, then normalise: a Windows checkout has CRLF, and the assertions below are about
// code shape, not about which newline the platform prefers (Windows CI found exactly this)
const source = readFileSync(fileURLToPath(new URL('../public/sw.js', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

describe('the offline app shell', () => {
  it('never caches the launcher API: saved classes and the command book are live state', () => {
    expect(source).toMatch(/pathname\.startsWith\('\/api\/'\)\s*\)\s*return/);
  });

  it('loads navigations from the network first, so a new build appears without clearing storage', () => {
    expect(source).toMatch(/request\.mode === 'navigate'/);
    expect(source).toMatch(/fetch\(request\)[\s\S]{0,200}caches\.match\('\.\/index\.html'\)/);
  });
});
