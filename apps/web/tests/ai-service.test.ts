import { describe, expect, it, vi } from 'vitest';
import {
  aiBaseFrom,
  makeAiClient,
  needsService,
  probeAiService,
  validateRemoteAction,
} from '../src/engine/ai-client';
import { Classroom } from '../src/engine/classroom';

const json = (body: unknown, ok = true) =>
  Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);

describe('finding the local AI service', () => {
  it('accepts a loopback address from the query string', () => {
    expect(aiBaseFrom('?ai=http://127.0.0.1:8790')).toBe('http://127.0.0.1:8790');
    expect(aiBaseFrom('?view=student&ai=http://localhost:8790/')).toBe('http://localhost:8790');
  });

  it('refuses an address that is not on this machine', () => {
    expect(aiBaseFrom('?ai=https://ai.example.com')).toBeNull();
    expect(aiBaseFrom('?ai=http://192.168.1.5:8790')).toBeNull();
    expect(aiBaseFrom('?ai=javascript:alert(1)')).toBeNull();
  });

  it('accepts the launcher\'s same-origin path', () => {
    expect(aiBaseFrom('?ai=/api/ai')).toBe('/api/ai');
  });

  it('falls back to the server meta tag', () => {
    const doc = {
      querySelector: () => ({ getAttribute: () => 'http://127.0.0.1:8790' }),
    };
    expect(aiBaseFrom('', doc)).toBe('http://127.0.0.1:8790');
  });

  it('reports absence when nothing answers', async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new Error('refused'))) as unknown as typeof fetch;
    expect(await probeAiService('http://127.0.0.1:8790', fetchImpl)).toBe(false);
  });

  it('recognises the service by its health answer', async () => {
    const okFetch = vi.fn(() => json({ ok: true, service: 'vclass-ai' })) as unknown as typeof fetch;
    expect(await probeAiService('http://127.0.0.1:8790', okFetch)).toBe(true);
    const wrong = vi.fn(() => json({ ok: true, service: 'something-else' })) as unknown as typeof fetch;
    expect(await probeAiService('http://127.0.0.1:8790', wrong)).toBe(false);
  });
});

describe('the client reads only the shape it knows', () => {
  const outcome = {
    op: 'integrate',
    title: 'যোগজ',
    steps: [{ latex: 'x^{2}', note: 'given' }, { latex: '\\frac{x^{3}}{3} + x', note: 'antiderivative' }],
    resultLatex: '\\frac{x^{3}}{3} + x',
  };

  it('maps a service answer into an outcome', async () => {
    const fetchImpl = vi.fn(() => json({ ok: true, outcome })) as unknown as typeof fetch;
    const client = makeAiClient('http://127.0.0.1:8790', fetchImpl);
    expect(await client.solve('integrate', 'x^2')).toMatchObject({ op: 'integrate', resultLatex: outcome.resultLatex });
  });

  it('returns nothing for a refusal or a malformed answer', async () => {
    const refusing = vi.fn(() => json({ ok: false, error: 'no' })) as unknown as typeof fetch;
    expect(await makeAiClient('http://127.0.0.1:8790', refusing).solve('solve', 'x^2 +')).toBeNull();
    const malformed = vi.fn(() => json({ ok: true, outcome: { op: 'solve' } })) as unknown as typeof fetch;
    expect(await makeAiClient('http://127.0.0.1:8790', malformed).solve('solve', 'x^2 = 4')).toBeNull();
  });
});

describe('a proposal from outside is validated before anything uses it', () => {
  it('accepts a mathematics action with a readable input', () => {
    expect(validateRemoteAction({ kind: 'MATH', op: 'integrate', input: 'x^2 + 1' })).toEqual({
      kind: 'MATH',
      op: 'integrate',
      input: 'x^2 + 1',
    });
  });

  it('refuses other action kinds, unknown operations and unreadable input', () => {
    expect(validateRemoteAction({ kind: 'CLEAR_BOARD' })).toBeNull();
    expect(validateRemoteAction({ kind: 'ERASE_REFERENCED', query: 'abc' })).toBeNull();
    expect(validateRemoteAction({ kind: 'MATH', op: 'exec', input: 'x' })).toBeNull();
    expect(validateRemoteAction({ kind: 'MATH', op: 'solve', input: "__import__('os')" })).toBeNull();
    expect(validateRemoteAction({ kind: 'MATH', op: 'solve', input: 'x'.repeat(300) })).toBeNull();
    expect(validateRemoteAction(null)).toBeNull();
  });

  it('knows which operations are outside the offline engine', () => {
    expect(needsService('integrate')).toBe(true);
    expect(needsService('solve')).toBe(false);
  });
});

describe('the classroom uses the service only when it has to', () => {
  const outcome = {
    op: 'integrate',
    title: 'যোগজ / integral',
    steps: [
      { latex: 'x^{2} + 1', note: 'given' },
      { latex: 'C + \\frac{x^{3}}{3} + x', note: 'antiderivative' },
    ],
    resultLatex: 'C + \\frac{x^{3}}{3} + x',
  };

  it('solves calculus through the service and writes it to the board', async () => {
    const c = new Classroom();
    const remote = vi.fn(() => Promise.resolve(outcome));
    c.setAiService({ math: remote });

    const result = await c.runMathActionWithAi('integrate', 'x^2 + 1');

    expect(result.ok).toBe(true);
    expect(remote).toHaveBeenCalledWith('integrate', 'x^2 + 1');
    expect(c.getMathEngine()).toBe('sympy');
    expect(c.board.live().some((o) => o.latex?.includes('frac{x^{3}}{3}'))).toBe(true);
  });

  it('keeps the local answer for what the local engine knows', async () => {
    const c = new Classroom();
    const remote = vi.fn(() => Promise.resolve(outcome));
    c.setAiService({ math: remote });

    const result = await c.runMathActionWithAi('solve', 'x^2 + 5x + 6 = 0');

    expect(result.ok).toBe(true);
    expect(remote).not.toHaveBeenCalled();
    expect(c.getMathEngine()).toBe('local');
  });

  it('says plainly when a service is needed and absent', async () => {
    const c = new Classroom();
    const result = await c.runMathActionWithAi('integrate', 'x^2 + 1');
    expect(result.ok).toBe(false);
    expect(result.message).toContain('not in the offline engine');
  });

  it('escalates an unknown sentence, and an invalid proposal changes nothing', async () => {
    const c = new Classroom();
    c.setAiService({
      math: vi.fn(() => Promise.resolve(outcome)),
      intent: vi.fn(() => Promise.resolve({ kind: 'MATH', op: 'integrate', input: 'x^2 + 1' })),
    });
    const escalated = await c.sayWithAi('এই রাশিটির সমাকলন করো x^2 + 1');
    expect(escalated.escalated).toBe(true);
    expect(c.board.live().length).toBeGreaterThan(0);

    const before = c.board.live().length;
    c.setAiService({ intent: vi.fn(() => Promise.resolve({ kind: 'CLEAR_BOARD' })) });
    const refused = await c.sayWithAi('এই রাশিটির সমাকলন করো x^2 + 1');
    expect(refused.escalated).toBe(true);
    expect(c.board.live()).toHaveLength(before);
  });
});

describe('the message a teacher reads is plain text, whatever emitted the LaTeX', () => {
  it('renders a SymPy fraction and exponent readably', async () => {
    const { plainFromLatex } = await import('../src/engine/classroom');
    expect(plainFromLatex('C + \\frac{x^{3}}{3} + x')).toBe('C + x^3/3 + x');
    expect(plainFromLatex('\\frac{1}{3}')).toBe('1/3');
    expect(plainFromLatex('\\left(x - 3\\right) \\left(x + 3\\right)')).toBe('(x - 3) (x + 3)');
    expect(plainFromLatex('\\sqrt{2} \\cdot \\pi')).toBe('sqrt(2) * pi');
  });
});

describe('the activity list tells the truth about an escalated sentence', () => {
  const outcome = {
    op: 'integrate',
    title: 'যোগজ / integral',
    steps: [{ latex: 'x^{2} + 1', note: 'given' }, { latex: 'C + \\frac{x^{3}}{3} + x', note: 'antiderivative' }],
    resultLatex: 'C + \\frac{x^{3}}{3} + x',
  };

  it('withdraws the first-pass "not understood" once the service answers', async () => {
    const c = new Classroom();
    c.setAiService({
      math: vi.fn(() => Promise.resolve(outcome)),
      intent: vi.fn(() => Promise.resolve({ kind: 'MATH', op: 'integrate', input: 'x^2 + 1' })),
    });
    const sentence = 'এই রাশিটির সমাকলন করো x^2 + 1';
    await c.sayWithAi(sentence);

    const entries = c.log.filter((entry) => entry.transcript === sentence);
    expect(entries).toHaveLength(1);
    expect(entries[0].kind).toBe('action');
    expect(entries[0].message).toContain('C + x^3/3 + x');
  });

  it('keeps the failure when the service has nothing to offer', async () => {
    const c = new Classroom();
    c.setAiService({ intent: vi.fn(() => Promise.resolve(null)) });
    const sentence = 'এই রাশিটির সমাকলন করো x^2 + 1';
    await c.sayWithAi(sentence);
    const entries = c.log.filter((entry) => entry.transcript === sentence);
    expect(entries.some((entry) => entry.kind === 'error')).toBe(true);
  });
});

describe('a maths action the local engine refuses is escalated too', () => {
  it('solves a Bengali quartic sentence the fast engine could not read', async () => {
    const c = new Classroom();
    // a quartic with an odd power has no substitution the offline engine owns (a *biquadratic* is answered since
    // ADR-158, so `x^4 - 5x^2 + 4 = 0` is no longer an escalation)
    const intent = vi.fn(() => Promise.resolve({ kind: 'MATH', op: 'solve', input: 'x^4 - x + 1 = 0' }));
    c.setAiService({
      intent,
      math: vi.fn(() =>
        Promise.resolve({
          op: 'solve',
          title: 'সমাধান',
          steps: [
            { latex: 'x^{4} - x + 1 = 0', note: 'given' },
            { latex: 'x = -1.2207, x = 0.7245 - 0.4606i', note: 'roots' },
          ],
          resultLatex: 'x = -1.2207, x = 0.7245 - 0.4606i',
        }),
      ),
    });

    // an odd-powered quartic is outside the offline engine, so this is a real escalation
    const sentence = 'x^4 - x + 1 = 0 এর সমাধান করো';
    const { escalated, results } = await c.sayWithAi(sentence);

    expect(escalated).toBe(true);
    expect(intent).toHaveBeenCalledWith(sentence);
    expect(results[0].ok).toBe(true);
    expect(results[0].message).toContain('x = -1.2207');
    expect(c.getMathEngine()).toBe('sympy');
    expect(c.log.filter((entry) => entry.transcript === sentence)).toHaveLength(1);
  });
});
