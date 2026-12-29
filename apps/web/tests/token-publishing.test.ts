import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * The Android teacher app opens `https://<school>/#token=<token>`. Two things must follow from that
 * alone: the relay publishes, and a share can be created. Both used to need the teacher to retype the
 * token into the share panel, which is the "it does not work on the phone" report.
 */
describe('the fragment token is enough to teach', () => {
  const relay = readFileSync(resolve(__dirname, '../src/relay.ts'), 'utf8');
  const panel = readFileSync(resolve(__dirname, '../src/components/SharePanel.tsx'), 'utf8');

  it('readRelayConfig reads the token through teacherToken(), fragment first', () => {
    expect(relay).toContain("import { teacherToken } from './session-store';");
    expect(relay).toMatch(/const token = teacherToken\(\) \?\? params\.get\('token'\)/);
  });

  it('the share panel starts from the token the page already holds', () => {
    expect(panel).toMatch(/useState\(\(\) => readStored\(\)\?\.token \?\? teacherToken\(\) \?\? ''\)/);
    expect(panel).toContain('const held = readStored()?.token || teacherToken();');
    expect(panel).toMatch(/saveRelayConfig\(\{ base: location\.origin, room: readStored\(\)\?\.room \?\? 'classroom', token: held \}\)/);
  });
});

describe('an equation with no writing task open', () => {
  it('is written, not refused', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    const { results } = classroom.say('x^2 + 5x + 6 = 0');
    expect(results.some((result) => result.ok && result.action.kind === 'DICTATE')).toBe(true);
    const written = classroom.board.live().filter((obj) => obj.type === 'equation' || obj.type === 'text');
    expect(written.length).toBeGreaterThan(0);
    expect(written.some((obj) => obj.text.includes('5x'))).toBe(true);
  });

  it('still refuses a sentence that is not an equation', async () => {
    const { Classroom } = await import('../src/engine/classroom');
    const classroom = new Classroom();
    const { results } = classroom.say('আজ আমরা ভগ্নাংশ শিখব');
    expect(results.every((result) => result.action.kind !== 'DICTATE')).toBe(true);
  });
});
