import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, (...args: never[]) => void>();
  const published: { mediaStreamTrack: MediaStreamTrack }[] = [];
  const localPublications = new Map<string, unknown>();
  const room = {
    remoteParticipants: new Map<string, unknown>(),
    on: (event: string, handler: (...args: never[]) => void) => handlers.set(event, handler),
    connect: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
    localParticipant: {
      publishTrack: vi.fn(async (track: { mediaStreamTrack: MediaStreamTrack }) => {
        published.push(track);
      }),
      publishData: vi.fn(async () => {}),
      trackPublications: localPublications,
    },
  };
  return { handlers, published, localPublications, room };
});

vi.mock('livekit-client', () => ({
  Room: class {
    constructor() {
      return mocks.room;
    }
  },
  RoomEvent: {
    TrackSubscribed: 'trackSubscribed',
    TrackUnsubscribed: 'trackUnsubscribed',
    ParticipantDisconnected: 'participantDisconnected',
    DataReceived: 'dataReceived',
    Disconnected: 'disconnected',
  },
  Track: { Source: { Camera: 'camera', Microphone: 'microphone' } },
}));

import { SfuLink } from '../src/engine/sfu';

class FakeMediaStream {
  tracks: { id: string; enabled: boolean }[] = [];
  addTrack(track: { id: string; enabled: boolean }) {
    this.tracks.push(track);
  }
  getTracks() {
    return this.tracks;
  }
  removeTrack(track: { id: string; enabled: boolean }) {
    this.tracks = this.tracks.filter((item) => item !== track);
  }
}

beforeEach(() => {
  mocks.handlers.clear();
  mocks.published.length = 0;
  mocks.localPublications.clear();
  mocks.room.remoteParticipants.clear();
  mocks.room.connect.mockClear();
  mocks.room.disconnect.mockClear();
  mocks.room.localParticipant.publishTrack.mockClear();
  mocks.room.localParticipant.publishData.mockClear();
  vi.stubGlobal('MediaStream', FakeMediaStream);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SfuLink', () => {
  it('joins, publishes local tracks, merges remote tracks and applies a mute packet', async () => {
    const localTrack = { id: 'local-cam', enabled: true, kind: 'video' };
    const localStream = { getTracks: () => [localTrack] };
    const streams: MediaStream[] = [];
    const controls: { audio?: boolean | null; video?: boolean | null }[] = [];
    const link = new SfuLink({
      token: { url: 'wss://lk', token: 'jwt', room: 'class-1', identity: 'teacher-1', canPublish: true },
      localStream: localStream as unknown as MediaStream,
      teacher: true,
      onStream: (_peer, stream) => streams.push(stream),
      onControl: (control) => controls.push(control),
    });

    await expect(link.connect()).resolves.toBe(true);
    expect(mocks.room.connect).toHaveBeenCalledWith('wss://lk', 'jwt');
    expect(mocks.published).toEqual([localTrack]);

    mocks.handlers.get('trackSubscribed')?.(
      { mediaStreamTrack: { id: 'remote-cam', enabled: true } } as never,
      {} as never,
      { identity: 'student-1' } as never,
    );
    expect(streams).toHaveLength(1);
    expect(streams[0].getTracks().map((track) => track.id)).toEqual(['remote-cam']);

    mocks.handlers.get('dataReceived')?.(new TextEncoder().encode('{"type":"mute","audio":false}') as never);
    expect(controls).toEqual([{ audio: false, video: undefined }]);

    link.control('student-1', { audio: false });
    expect(mocks.room.localParticipant.publishData).toHaveBeenCalledWith(
      new TextEncoder().encode('{"type":"mute","audio":false}'),
      { reliable: true, destinationIdentities: ['student-1'] },
    );

    const micTrack = { mediaStreamTrack: { id: 'mic', enabled: true } };
    mocks.localPublications.set('mic', { source: 'microphone', track: micTrack });
    link.setMuted('audio', true);
    expect(micTrack.mediaStreamTrack.enabled).toBe(false);

    link.stop();
    expect(mocks.room.disconnect).toHaveBeenCalled();
  });
});
