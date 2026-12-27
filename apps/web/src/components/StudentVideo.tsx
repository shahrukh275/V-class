import { useEffect, useRef, useState } from 'react';
import { StudentCameraLink } from '../engine/rtc';
import { onRelayRtc, readRelayConfig } from '../relay';

/**
 * The teacher's camera for a student. The student taps once (autoplay policy), offers a recvonly
 * video transceiver and re-offers until the teacher answers. The answer and ICE arrive on the same
 * SSE stream as the board; no cloud media service is involved.
 */
export function StudentVideo({ hasRelay }: { hasRelay: boolean }) {
  const [on, setOn] = useState(false);
  const [state, setState] = useState('');
  const [note, setNote] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const linkRef = useRef<StudentCameraLink | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  const stop = () => {
    unsubRef.current?.();
    unsubRef.current = null;
    linkRef.current?.stop();
    linkRef.current = null;
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setOn(false);
    setState('');
  };

  useEffect(() => stop, []);

  useEffect(() => {
    if (on && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [on]);

  const start = () => {
    const relay = readRelayConfig();
    if (!relay) {
      setNote('relay ছাড়া ক্যামেরা আসে না · the camera needs the LAN relay');
      return;
    }
    setNote('');
    const link = new StudentCameraLink({
      config: relay,
      onStream: (stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      },
      onState: (next) => setState(next),
    });
    linkRef.current = link;
    unsubRef.current = onRelayRtc((signal) => void link.handle(signal));
    link.start();
    setOn(true);
  };

  if (!hasRelay) return null;

  return (
    <div className={`student-video${on ? ' on' : ''}`}>
      {on && <video ref={videoRef} playsInline autoPlay muted aria-label="Teacher camera" />}
      <button type="button" onClick={on ? stop : start} aria-pressed={on}>
        {on ? `🎥 শিক্ষকের ক্যামেরা · ${state || 'connecting'}` : '🎥 শিক্ষকের ক্যামেরা দেখুন · teacher camera'}
      </button>
      {note && <small>{note}</small>}
    </div>
  );
}
