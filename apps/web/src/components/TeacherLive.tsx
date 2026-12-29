import { useEffect, useRef } from 'react';
import { BOARD_HEIGHT, BOARD_WIDTH, type AvatarState } from '../engine/types';

/**
 * The teacher's own camera, standing where the figure stands.
 *
 * A teacher who wants an exact likeness does not need a synthetic face: their own camera is the
 * likeness. The stream is muted here because the voice already arrives as PCM on the board relay;
 * showing the video twice with sound would double the audio.
 *
 * The tile is cropped to a head-and-shoulders oval so a landscape webcam reads as a person at the
 * board rather than a picture-in-picture window (ADR-069).
 */
export function TeacherLive({ avatar, stream }: { avatar: AvatarState; stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    // jsdom (and a browser without a decoder) has no play(); the element still carries the stream
    const started = video.play() as Promise<void> | undefined;
    started?.catch(() => {});
  }, [stream]);
  return (
    <video
      ref={ref}
      className="teacher-live"
      style={{
        left: `${(avatar.x / BOARD_WIDTH) * 100}%`,
        top: `${(avatar.y / BOARD_HEIGHT) * 100}%`,
        height: `${BOARD_HEIGHT * 0.62}px`,
      }}
      playsInline
      autoPlay
      muted
      aria-label="Teacher"
    />
  );
}
