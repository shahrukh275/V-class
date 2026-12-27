import { useEffect, useRef, useState } from 'react';
import { TeacherCameraLink } from '../engine/rtc';
import { readRelayConfig } from '../relay';

/**
 * The teacher's camera, sent to the class over WebRTC.
 *
 * The microphone stays on its own PCM path (ADR-041); this adds a video track. Peers use host
 * candidates only — the classroom is one network, so there is no STUN/TURN and no paid service.
 * Without a relay the camera is a local preview, and the panel says so instead of pretending.
 */
export function TeacherCamera() {
  const [on, setOn] = useState(false);
  const [peers, setPeers] = useState(0);
  const [note, setNote] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const linkRef = useRef<TeacherCameraLink | null>(null);

  const stop = () => {
    linkRef.current?.stop();
    linkRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setPeers(0);
    setOn(false);
  };

  useEffect(() => stop, []);

  useEffect(() => {
    if (on && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [on]);

  const start = async () => {
    setNote('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 20 } },
        audio: false,
      });
      streamRef.current = stream;
      setOn(true);
      const relay = readRelayConfig();
      if (relay?.token) {
        const link = new TeacherCameraLink({ config: relay, stream, onPeers: setPeers });
        linkRef.current = link;
        link.start();
        setNote('ক্যামেরা ক্লাসে যাচ্ছে · camera is live for students on this network');
      } else {
        setNote('শুধু এই ডিভাইসে দেখা যাচ্ছে · local preview only — start the LAN relay to send it to students');
      }
    } catch (err) {
      setNote(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'ক্যামেরার অনুমতি দেওয়া হয়নি · camera permission was refused'
          : `ক্যামেরা খোলা যায়নি · the camera could not be opened (${err instanceof Error ? err.message : 'unknown'})`,
      );
      stop();
    }
  };

  return (
    <section className="card camera-card">
      <h3>ক্যামেরা · camera</h3>
      <p>
        <small>
          শিক্ষকের ক্যামেরা ছাত্রদের কাছে WebRTC-তে যায় — কোনো paid service, STUN বা TURN নেই; একই নেটওয়ার্কে
          চলে। · The teacher's camera reaches students over WebRTC with no paid service, STUN or TURN; it works
          on the same network.
        </small>
      </p>
      <div className="camera-row">
        <button onClick={on ? stop : start}>{on ? 'ক্যামেরা বন্ধ · stop camera' : 'ক্যামেরা চালু · start camera'}</button>
        {on && <span className="camera-count">{peers} student(s) · {peers === 1 ? 'viewer' : 'viewers'}</span>}
      </div>
      {on && <video ref={videoRef} className="camera-preview" muted playsInline autoPlay aria-label="Teacher camera preview" />}
      {note && <small className="camera-note">{note}</small>}
    </section>
  );
}
