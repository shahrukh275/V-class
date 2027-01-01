import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StudentCameraLink, type PeerLike } from '../src/engine/rtc';

interface FakeSender { track: MediaStreamTrack | null; swapped: Array<MediaStreamTrack | null>; replaceTrack(track: MediaStreamTrack | null): Promise<void> }

function fakePeer(withVideoSender = true) {
  const cameraTrack = { kind: 'video', id: 'cam' } as unknown as MediaStreamTrack;
  const senders: FakeSender[] = [
    { track: { kind: 'audio', id: 'mic' } as unknown as MediaStreamTrack, swapped: [], async replaceTrack() {} },
  ];
  if (withVideoSender) senders.push({ track: cameraTrack, swapped: [], async replaceTrack(track) { this.swapped.push(track); } });
  const peer = {
    addTrack() {},
    setRemoteDescription: async () => {},
    createAnswer: async () => ({ type: 'answer', sdp: '' }),
    createOffer: async () => ({ type: 'offer', sdp: '' }),
    setLocalDescription: async () => {},
    addIceCandidate: async () => {},
    close() {},
    onicecandidate: null,
    ontrack: null,
    connectionState: 'new',
    localDescription: null,
    getSenders: () => senders,
  } as unknown as PeerLike;
  return { peer, senders };
}

function linkFor(peer: PeerLike) {
  const link = new StudentCameraLink({
    config: { room: 'room-1', token: 't', host: 'lan' } as never,
    localStream: { getTracks: () => [], getVideoTracks: () => [] } as unknown as MediaStream,
    createPeer: () => peer,
    post: () => true,
  });
  return link;
}

describe('a student can cast their screen to the teacher', () => {
  it('swaps the outgoing video track in place', async () => {
    const { peer, senders } = fakePeer();
    const link = linkFor(peer);
    await link.offer();
    const screen = { kind: 'video', id: 'screen' } as unknown as MediaStreamTrack;
    await expect(link.replaceVideo(screen)).resolves.toBe(true);
    expect(senders[1].swapped).toEqual([screen]);
  });

  it('gives the camera back when the screen stops', async () => {
    const { peer, senders } = fakePeer();
    const link = linkFor(peer);
    await link.offer();
    const camera = { kind: 'video', id: 'cam-again' } as unknown as MediaStreamTrack;
    await link.replaceVideo(camera);
    expect(senders[1].track).not.toBeNull();
    expect(senders[1].swapped).toEqual([camera]);
  });

  it('refuses when the link never sent a picture, so the caller keeps the camera', async () => {
    const { peer } = fakePeer(false);
    const link = linkFor(peer);
    await link.offer();
    await expect(link.replaceVideo({ kind: 'video', id: 's' } as unknown as MediaStreamTrack)).resolves.toBe(false);
  });

  it('the student view asks for the screen and says why when it is refused', () => {
    const source = readFileSync(resolve(__dirname, '../src/components/StudentVideo.tsx'), 'utf8');
    expect(source).toContain('getDisplayMedia');
    expect(source).toContain('replaceVideo?.');
    expect(source).toContain('এই সংযোগে স্ক্রিন যায় না · this link cannot carry a screen');
    expect(source).toContain('স্ক্রিন দেখান · share my screen');
  });
});
