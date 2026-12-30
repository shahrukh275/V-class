// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearHands, fetchHands, lowerHand, raiseHand, readStudentName, saveStudentName } from '../src/hands';

vi.mock('../src/relay', () => ({
  readRelayConfig: () => ({ base: 'https://school.example', room: 's_a_hand', token: 'relay-token' }),
}));
vi.mock('../src/roomfeed', () => ({ feedRoom: () => 's_a_hand' }));
vi.mock('../src/session-store', () => ({ teacherToken: () => 'teacher-token' }));

function response(body: unknown, ok = true): Response {
  return { ok, status: ok ? 200 : 400, json: async () => body } as Response;
}

describe('raise-hand client', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('raises a hand with the trimmed name and remembers it', async () => {
    const fetchMock = vi.fn(async () => response({ ok: true, count: 1 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(raiseHand('  Rima  ')).resolves.toBe(1);
    expect(readStudentName()).toBe('Rima');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://school.example/api/gateway/hand/s_a_hand');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Rima' });
  });

  it('refuses an empty name before it reaches the gateway', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(raiseHand('   ')).rejects.toThrow(/name/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads the waiting list only with the teacher token', async () => {
    const fetchMock = vi.fn(async () => response({ hands: [{ name: 'Rima', at: 5 }] }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchHands()).resolves.toEqual([{ name: 'Rima', at: 5 }]);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)['x-vclass-token']).toBe('teacher-token');
  });

  it('lowers one hand by encoded name and clears the room', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ hands: [] }))
      .mockResolvedValueOnce(response({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(lowerHand('Rima Ahmed')).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe('https://school.example/api/gateway/hand/s_a_hand?name=Rima%20Ahmed');
    await clearHands();
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('DELETE');
  });

  it('uses the LAN relay endpoint and the relay token in relay mode', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ ok: true, count: 1 }))
      .mockResolvedValueOnce(response({ hands: [] }));
    vi.stubGlobal('fetch', fetchMock);
    await raiseHand('Rima', 'relay');
    expect(fetchMock.mock.calls[0][0]).toBe('https://school.example/api/classroom/s_a_hand/hand');
    await fetchHands('relay');
    const [, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)['x-vclass-token']).toBe('relay-token');
  });

  it('persists a student name for the next visit', () => {
    saveStudentName('Karim');
    expect(readStudentName()).toBe('Karim');
  });
});
