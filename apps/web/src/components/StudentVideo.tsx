import { strokePath, type AnnotationStroke } from '../engine/annotate';
import { useEffect, useRef, useState } from 'react';
import { loadTurnCredentials, newPeerId, StudentCameraLink } from '../engine/rtc';
import { openSfu, type CameraLink } from '../engine/sfu';
import { onRelayRtc, readRelayConfig } from '../relay';

/**
 * The student's side of the classroom media.
 *
 * One peer connection carries both directions: the teacher's camera arrives, and the student's
 * microphone/camera go back. The teacher can mute either track; the student can mute themselves.
 * The teacher's voice still uses the PCM relay, so this stream is video-only from the teacher.
 */
export function StudentVideo({
  hasRelay,
  onTeacherStream,
  teacherHidden = false,
  presenting = false,
  annotations = [],
}: {
  hasRelay: boolean;
  /** the teacher's video, so the class can show them standing at the board rather than a tile */
  onTeacherStream?: (stream: MediaStream | null) => void;
  /** a teacher who chose "voice only" shows no picture here either — not even a camera tile */
  teacherHidden?: boolean;
  /** the teacher is showing a screen: that screen is the lesson, so it shows even when the figure is hidden */
  presenting?: boolean;
  /** the teacher's own ink, in the shared 0..1000 square, drawn over the presented screen */
  annotations?: AnnotationStroke[];
}) {
  const [on, setOn] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const screenRef = useRef<MediaStream | null>(null);
  const [camOn, setCamOn] = useState(true);
  const [state, setState] = useState('');
  const [note, setNote] = useState('');
  const localRef = useRef<MediaStream | null>(null);
  const linkRef = useRef<CameraLink | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const onRef = useRef(false);
  const onTeacherStreamRef = useRef(onTeacherStream);
  onTeacherStreamRef.current = onTeacherStream;
  const autoRef = useRef(false);

  const stop = () => {
    unsubRef.current?.();
    unsubRef.current = null;
    linkRef.current?.stop();
    linkRef.current = null;
    localRef.current?.getTracks().forEach((track) => track.stop());
    localRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    remoteStreamRef.current = null;
    onTeacherStreamRef.current?.(null);
    setOn(false);
    setState('');
  };

  useEffect(() => stop, []);

  useEffect(() => {
    onRef.current = on;
  }, [on]);

  useEffect(() => {
    const handler = (event: Event) => {
      const wanted = Boolean((event as CustomEvent<boolean>).detail);
      if (wanted && !onRef.current) {
        autoRef.current = true;
        void start();
      } else if (!wanted && onRef.current && autoRef.current) {
        autoRef.current = false;
        stop();
      }
    };
    window.addEventListener('vclass:exam-camera', handler);
    return () => window.removeEventListener('vclass:exam-camera', handler);
  }, []);

  useEffect(() => {
    if (on && localVideoRef.current && localRef.current) {
      localVideoRef.current.srcObject = localRef.current;
      void localVideoRef.current.play().catch(() => {});
    }
    if (on && remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
      void remoteVideoRef.current.play().catch(() => {});
    }
  }, [on]);

  const applyControl = (control: { audio?: boolean | null; video?: boolean | null }) => {
    if (typeof control.audio === 'boolean') {
      setMicOn(control.audio);
      linkRef.current?.setMuted?.('audio', !control.audio);
    }
    if (typeof control.video === 'boolean') {
      setCamOn(control.video);
      linkRef.current?.setMuted?.('video', !control.video);
    }
    if (typeof control.audio === 'boolean' || typeof control.video === 'boolean') {
      setNote('শিক্ষক আপনার মিডিয়া নিয়ন্ত্রণ করছেন · the teacher is controlling your media');
    }
  };

  const start = async () => {
    const relay = readRelayConfig();
    if (!relay) {
      setNote('relay ছাড়া ক্যামেরা আসে না · the camera needs the classroom relay');
      return;
    }
    setNote('');
    try {
      const local = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: { width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 20 } },
      });
      localRef.current = local;
      setMicOn(true);
      setCamOn(true);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = local;
        void localVideoRef.current.play().catch(() => {});
      }
      const onStream = (stream: MediaStream) => {
        remoteStreamRef.current = stream;
        onTeacherStreamRef.current?.(stream);
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          void remoteVideoRef.current.play().catch(() => {});
        }
      };
      await loadTurnCredentials();
      const sfu = await openSfu(relay, `student-${newPeerId()}`, false, local, {
        onStream: (_peer, stream) => onStream(stream),
        onStreamRemoved: () => {
          remoteStreamRef.current = null;
          onTeacherStreamRef.current?.(null);
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
        },
        onState: setState,
        onControl: applyControl,
      });
      if (sfu) {
        linkRef.current = sfu;
        setOn(true);
        setNote('SFU-তে ক্লাস মিডিয়া সংযুক্ত · classroom media is connected through the SFU');
        return;
      }
      const link = new StudentCameraLink({
        config: relay,
        localStream: local,
        onStream,
        onState: setState,
        onControl: applyControl,
      });
      linkRef.current = link;
      unsubRef.current = onRelayRtc((signal) => void link.handle(signal));
      link.start();
      setOn(true);
    } catch (err) {
      setNote(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'ক্যামেরা/মাইকের অনুমতি দেওয়া হয়নি · camera and microphone permission was refused'
          : `মিডিয়া খোলা যায়নি · the camera could not be opened (${err instanceof Error ? err.message : 'unknown'})`,
      );
      stop();
    }
  };

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    linkRef.current?.setMuted?.('audio', !next);
  };

  /**
   * Cast the student's screen to the teacher. The outgoing picture is swapped in place, so the lesson and
   * the audio keep running; if the transport cannot swap, the camera stays and the student is told why.
   */
  const shareScreen = async () => {
    if (sharing) {
      stopSharing();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setNote('এই ব্রাউজারে স্ক্রিন শেয়ার নেই · this browser cannot share a screen');
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = display.getVideoTracks()[0];
      const swapped = (await linkRef.current?.replaceVideo?.(track)) ?? false;
      if (!swapped || !track) {
        display.getTracks().forEach((item) => item.stop());
        setNote('এই সংযোগে স্ক্রিন যায় না · this link cannot carry a screen');
        return;
      }
      screenRef.current = display;
      setSharing(true);
      setNote('');
      track.onended = () => stopSharing();
    } catch {
      setNote('স্ক্রিন শেয়ার বাতিল · screen share cancelled');
    }
  };

  const stopSharing = () => {
    screenRef.current?.getTracks().forEach((item) => item.stop());
    screenRef.current = null;
    setSharing(false);
    void linkRef.current?.replaceVideo?.(localRef.current?.getVideoTracks()[0] ?? null);
  };

  const toggleCam = () => {
    const next = !camOn;
    setCamOn(next);
    linkRef.current?.setMuted?.('video', !next);
  };

  if (!hasRelay) return null;

  return (
    <div className={`student-video${on ? ' on' : ''}`}>
      {on && (
        <div className={`student-media-grid${presenting ? ' presenting' : ''}`}>
          {(!teacherHidden || presenting) && (
            <div className={`teacher-feed-wrap${presenting ? ' presenting' : ''}`}>
              <video
                ref={remoteVideoRef}
                className="teacher-feed"
                playsInline
                autoPlay
                muted
                aria-label={presenting ? 'Teacher screen' : 'Teacher camera'}
              />
              {presenting && annotations.length > 0 && (
                <svg
                  className="present-ink"
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  aria-label="শিক্ষকের দাগ · the teacher's ink"
                >
                  {annotations.map((stroke) => (
                    <path
                      key={stroke.id}
                      d={strokePath(stroke.points)}
                      stroke={stroke.ink}
                      strokeWidth={stroke.width}
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              )}
            </div>
          )}
          <video ref={localVideoRef} className="self-feed" playsInline autoPlay muted aria-label="Your camera" />
        </div>
      )}
      <div className="student-media-controls">
        {presenting && <span className="presenting-badge">🖥 শিক্ষক স্ক্রিন দেখাচ্ছেন · teacher is presenting</span>}
        <button type="button" onClick={on ? stop : start} aria-pressed={on}>
          {on
            ? `ক্লাস মিডিয়া · ${state || 'connecting'}`
            : teacherHidden
              ? 'ক্লাস মিডিয়া · class media'
              : 'শিক্ষককে সরাসরি দেখুন · see your teacher live'}
        </button>
        {on && (
          <>
            <button type="button" className={micOn ? 'on' : ''} onClick={toggleMic} aria-pressed={micOn}>
              {micOn ? '◉ মাইক চালু · mic on' : '❚❚ মাইক বন্ধ · mic muted'}
            </button>
            <button type="button" className={camOn ? 'on' : ''} onClick={toggleCam} aria-pressed={camOn}>
              {camOn ? '📷 ক্যামেরা চালু · camera on' : '🚫 ক্যামেরা বন্ধ · camera off'}
            </button>
            <button type="button" className={sharing ? 'on' : ''} onClick={shareScreen} aria-pressed={sharing}>
              {sharing ? '🛑 স্ক্রিন শেষ · stop screen' : '🖥 স্ক্রিন দেখান · share my screen'}
            </button>
          </>
        )}
      </div>
      {note && <small>{note}</small>}
    </div>
  );
}
