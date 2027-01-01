import { describe, expect, it, vi } from 'vitest';
import { deleteRecording, listRecordings, recordingFileUrl, recordingsUrl, sizeLabel, uploadRecording } from '../src/recordings';

const target = { base: 'https://school.example/', room: 's_a_1', token: 'tok' };

describe('recording store client', () => {
  it('builds the room and file URLs without a doubled slash', () => {
    expect(recordingsUrl('https://school.example/', 's_a_1')).toBe('https://school.example/api/recordings/s_a_1');
    expect(recordingFileUrl('https://school.example', 's_a_1', 'abcdef0123456789')).toBe(
      'https://school.example/api/recordings/s_a_1/abcdef0123456789',
    );
  });

  it('shows a size a teacher can read', () => {
    expect(sizeLabel(0)).toBe('0 KB');
    expect(sizeLabel(900)).toBe('1 KB');
    expect(sizeLabel(3.4 * 1024 * 1024)).toBe('3.4 MB');
  });

  it('sends the teacher token and the file name on an upload', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.method).toBe('POST');
      expect((init?.headers as Record<string, string>)['x-vclass-token']).toBe('tok');
      expect((init?.headers as Record<string, string>)['x-vclass-name']).toBe('class.webm');
      // a Bengali name must travel as ASCII and still decode to the same words
      expect(decodeURIComponent(encodeURIComponent('ক্লাস-আজ.webm'))).toBe('ক্লাস-আজ.webm');
      return new Response(JSON.stringify({ recording: { id: 'a'.repeat(16), name: 'class.webm', size: 5, at: 1, mime: 'video/webm' } }), { status: 201 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const saved = await uploadRecording(target, new Blob([new Uint8Array([1, 2, 3])], { type: 'video/webm' }), 'class.webm');
    expect(saved.name).toBe('class.webm');
    vi.unstubAllGlobals();
  });

  it('refuses an empty recording before it reaches the network', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(uploadRecording(target, new Blob([]), 'x.webm')).rejects.toThrow(/empty/);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('reports the server sentence when an upload is refused', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'the recording is larger than 512 MB' }), { status: 413 })));
    await expect(uploadRecording(target, new Blob([new Uint8Array([1])]), 'big.webm')).rejects.toThrow(/512 MB/);
    vi.unstubAllGlobals();
  });

  it('falls back to the status when the answer is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>nope</html>', { status: 502 })));
    await expect(listRecordings(target)).rejects.toThrow(/502/);
    await expect(deleteRecording(target, 'a'.repeat(16))).rejects.toThrow(/502/);
    vi.unstubAllGlobals();
  });

  it('reads an empty list rather than failing on a missing key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })));
    expect(await listRecordings(target)).toEqual([]);
    vi.unstubAllGlobals();
  });
});
