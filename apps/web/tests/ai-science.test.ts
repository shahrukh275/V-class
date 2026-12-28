import { describe, expect, it, vi } from 'vitest';
import { makeAiClient } from '../src/engine/ai-client';

const outcome = {
  op: 'molar',
  title: 'Molar mass',
  steps: [{ latex: '\\mathrm{H_{2}O}', note: 'formula' }],
  resultLatex: 'M = 18.015\\;\\text{g/mol}',
};

function response(body: unknown, ok = true) {
  return { ok, json: async () => body } as unknown as Response;
}

describe('the Python science route', () => {
  it('posts to /science and accepts a well-shaped outcome', async () => {
    const calls: string[] = [];
    const fake = vi.fn(async (url: string) => {
      calls.push(String(url));
      return response({ ok: true, outcome });
    }) as unknown as typeof fetch;
    const client = makeAiClient('/api/ai', fake);
    const got = await client.science?.('molar-mass', 'H2O');
    expect(calls[0]).toBe('/api/ai/science');
    expect(got?.resultLatex).toContain('M = 18.015');
  });

  it('returns null when the service is absent (502)', async () => {
    const fake = vi.fn(async () => response({ ok: false }, false)) as unknown as typeof fetch;
    const client = makeAiClient('/api/ai', fake);
    expect(await client.science?.('balance', 'H2 + O2 = H2O')).toBeNull();
  });

  it('rejects a malformed outcome instead of trusting it', async () => {
    const fake = vi.fn(async () => response({ ok: true, outcome: { op: 'molar' } })) as unknown as typeof fetch;
    const client = makeAiClient('/api/ai', fake);
    expect(await client.science?.('molar-mass', 'H2O')).toBeNull();
  });
});
