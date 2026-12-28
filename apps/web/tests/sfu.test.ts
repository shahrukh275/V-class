import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSfuToken } from '../src/engine/sfu';

const config = { base: 'https://class.example.com', room: 'class-1', token: 'teacher-secret' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SFU token client', () => {
  it('asks the gateway for a teacher token and returns the join details', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          url: 'wss://livekit.example.com',
          token: 'jwt',
          room: 'class-1',
          identity: 'teacher-1',
          canPublish: true,
          roomAdmin: true,
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchSfuToken(config, 'teacher-1', true, true)).resolves.toEqual({
      url: 'wss://livekit.example.com',
      token: 'jwt',
      room: 'class-1',
      identity: 'teacher-1',
      canPublish: true,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/gateway/sfu/token?room=class-1&identity=teacher-1&publish=1');
    expect((init as RequestInit).headers).toEqual({ 'x-vclass-token': 'teacher-secret' });
  });

  it('does not send a teacher credential for a student token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ url: 'wss://lk', token: 'jwt', room: 'class-1', identity: 'student-1', canPublish: true }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await fetchSfuToken(config, 'student-1', false);
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toBeUndefined();
  });

  it('requests the publish grant for a student who joins with a camera', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ url: 'wss://lk', token: 'jwt', room: 'class-1', identity: 'student-1', canPublish: true }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await fetchSfuToken(config, 'student-1', false, true);
    expect(fetchMock.mock.calls[0][0]).toContain('publish=1');
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toBeUndefined();
  });

  it('rejects a 503 so the caller can keep the browser mesh', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not configured', { status: 503 })));
    await expect(fetchSfuToken(config, 'teacher-1', true, true)).rejects.toThrow('SFU token 503');
  });

  it('rejects a response for another room', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ url: 'wss://lk', token: 'jwt', room: 'other', identity: 'teacher-1' }), { status: 200 }),
      ),
    );
    await expect(fetchSfuToken(config, 'teacher-1', true, true)).rejects.toThrow('incomplete');
  });
});
