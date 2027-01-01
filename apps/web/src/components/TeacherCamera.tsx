import { useEffect, useRef, useState } from 'react';
import { normalizePoint, strokePath, type InkPoint } from '../engine/annotate';
import type { Classroom } from '../engine/classroom';
import { loadTurnCredentials, newPeerId, TeacherCameraLink } from '../engine/rtc';
import { openSfu, type CameraLink } from '../engine/sfu';
import { readRelayConfig } from '../relay';

interface StudentFeed {
  peer: string;
  stream: MediaStream;
  audio: boolean;
  video: boolean;
}

function StudentTile({
  feed,
  index,
  onAudio,
  onVideo,
}: {
  feed: StudentFeed;
  index: number;
  onAudio: () => void;
  onVideo: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = feed.stream;
      void videoRef.current.play().catch(() => {});
    }
    if (audioRef.current) {
      audioRef.current.srcObject = feed.stream;
      void audioRef.current.play().catch(() => {});
    }
  }, [feed.stream]);
  return (
    <div className="student-tile">
      <video ref={videoRef} playsInline autoPlay muted aria-label={`Student ${feed.peer} camera`} />
      <audio ref={audioRef} autoPlay aria-label={`Student ${feed.peer} microphone`} />
      <div className="student-tile-bar">
        <span className="student-name">শিক্ষার্থী · student {index + 1}</span>
        <button
          type="button"
          className={feed.audio ? 'on' : ''}
          onClick={onAudio}
          aria-pressed={feed.audio}
          title={feed.audio ? 'মাইক বন্ধ করুন · mute this microphone' : 'মাইক চালু করুন · unmute this microphone'}
        >
          {feed.audio ? '🎙 মাইক' : '🔇 মিউট'}
        </button>
        <button
          type="button"
          className={feed.video ? 'on' : ''}
          onClick={onVideo}
          aria-pressed={feed.video}
          title={feed.video ? 'ক্যামেরা বন্ধ করুন · turn this camera off' : 'ক্যামেরা চালু করুন · turn this camera on'}
        >
          {feed.video ? '📷 ক্যামেরা' : '🚫 ক্যামেরা'}
        </button>
      </div>
    </div>
  );
}


/**
 * Ink over the presented screen. The teacher points at their own laptop and the class sees the same mark in
 * the same place: points are stored in the shared 0..1000 square, so the preview here and every student's
 * stage scale them without agreeing on a pixel size.
 */
function PresentInk({ classroom }: { classroom: Classroom }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drawing, setDrawing] = useState<InkPoint[]>([]);
  const here = (event: React.PointerEvent<SVGSVGElement>): InkPoint => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return normalizePoint(event.clientX - box.left, event.clientY - box.top, box);
  };
  const finish = () => {
    if (drawing.length >= 2) classroom.annotate(drawing);
    setDrawing([]);
  };
  return (
    <svg
      ref={svgRef}
      className="present-ink"
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      aria-label="উপস্থাপনার ওপর আঁকা · ink over the presented screen"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDrawing([here(event)]);
      }}
      onPointerMove={(event) => {
        if (drawing.length === 0) return;
        setDrawing((current) => [...current, here(event)]);
      }}
      onPointerUp={finish}
      onPointerLeave={() => drawing.length > 0 && finish()}
    >
      {classroom.annotations.map((stroke) => (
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
      {drawing.length > 1 && (
        <path d={strokePath(drawing)} stroke="#ef4444" strokeWidth={6} fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

/**
 * The teacher's camera and the students' cameras/microphones.
 *
 * One WebRTC peer per student: the teacher sends video, receives the student's audio/video, and
 * can mute either track. The teacher's own voice still travels on the PCM relay, so the student
 * hears one copy only. A public gateway adds STUN automatically; a LAN classroom stays host-only.
 */
export function TeacherCamera({ onPresenting, classroom }: { onPresenting?: (on: boolean) => void; classroom?: Classroom } = {}) {
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [peers, setPeers] = useState(0);
  const [feeds, setFeeds] = useState<StudentFeed[]>([]);
  const [note, setNote] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const linkRef = useRef<CameraLink | null>(null);

  /** Publish one stream (camera or screen) to every student: mesh first, SFU when it answers. */
  const openLink = async (stream: MediaStream) => {
    linkRef.current?.stop();
    linkRef.current = null;
    setPeers(0);
    setFeeds([]);
    await loadTurnCredentials();
    const relay = readRelayConfig();
    if (!relay?.token) {
      setNote('শুধু এই ডিভাইসে দেখা যাচ্ছে · local preview only — start the relay to reach students');
      return;
    }
    const onStudentStream = (peer: string, studentStream: MediaStream) => {
      setFeeds((current) => {
        const existing = current.find((feed) => feed.peer === peer);
        if (existing) return current.map((feed) => (feed.peer === peer ? { ...feed, stream: studentStream } : feed));
        return [...current, { peer, stream: studentStream, audio: true, video: true }];
      });
    };
    const onPeerList = (list: string[]) => setFeeds((current) => current.filter((feed) => list.includes(feed.peer)));
    const sfu = await openSfu(relay, `teacher-${newPeerId()}`, true, stream, {
      onPeers: setPeers,
      onPeerList,
      onStream: onStudentStream,
      onStreamRemoved: (peer) => setFeeds((current) => current.filter((feed) => feed.peer !== peer)),
      onState: (state) => {
        if (state === 'disconnected') setNote('SFU সংযোগ বন্ধ · the SFU connection closed');
      },
    });
    if (sfu) {
      linkRef.current = sfu;
      setNote('SFU-তে ক্লাসে যাচ্ছে · live through the SFU');
      return;
    }
    const link = new TeacherCameraLink({ config: relay, stream, onPeers: setPeers, onPeerList, onStudentStream });
    linkRef.current = link;
    link.start();
    setNote('ক্লাসে যাচ্ছে (mesh); শিক্ষার্থীদের ক্যামেরা ও মাইক এখানে আসছে · live over the mesh');
  };

  const attachPreview = (stream: MediaStream | null) => {
    if (videoRef.current) videoRef.current.srcObject = stream;
    if (stream) void videoRef.current?.play().catch(() => {});
  };

  const stop = () => {
    linkRef.current?.stop();
    linkRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    screenRef.current?.getTracks().forEach((track) => track.stop());
    screenRef.current = null;
    attachPreview(null);
    setPeers(0);
    setFeeds([]);
    setOn(false);
    setMuted(false);
    setPresenting(false);
    onPresenting?.(false);
  };

  useEffect(() => stop, []);

  const start = async () => {
    setNote('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 20 } },
        audio: false,
      });
      streamRef.current = stream;
      setOn(true);
      attachPreview(stream);
      await openLink(stream);
    } catch (err) {
      setNote(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'ক্যামেরার অনুমতি দেওয়া হয়নি · camera permission was refused'
          : `ক্যামেরা খোলা যায়নি · the camera could not be opened (${err instanceof Error ? err.message : 'unknown'})`,
      );
      stop();
    }
  };

  /**
   * Present a screen (Zoom, Google Meet, a WhatsApp call, a slide deck) to the class (ADR-074). The
   * students get the screen itself over the same peer connection the camera used; the teacher's voice
   * still travels as PCM on the board stream, so presenting never interrupts the lesson audio.
   */
  const startPresent = async () => {
    setNote('');
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
      if (screen.getVideoTracks().length === 0) throw new Error('no screen track');
      screenRef.current = screen;
      setOn(true);
      setMuted(false);
      attachPreview(screen);
      await openLink(screen);
      setPresenting(true);
      onPresenting?.(true);
      setNote('আপনার স্ক্রিন ক্লাসে যাচ্ছে · your screen is on every student board');
      screen.getVideoTracks()[0]?.addEventListener('ended', () => stopPresent());
    } catch (err) {
      screenRef.current?.getTracks().forEach((track) => track.stop());
      screenRef.current = null;
      setNote(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'স্ক্রিন দেখানোর অনুমতি দেওয়া হয়নি · screen sharing was refused'
          : `স্ক্রিন খোলা যায়নি · the screen could not be shared (${err instanceof Error ? err.message : 'unknown'})`,
      );
      if (!streamRef.current) stop();
    }
  };

  const stopPresent = () => {
    screenRef.current?.getTracks().forEach((track) => track.stop());
    screenRef.current = null;
    setPresenting(false);
    onPresenting?.(false);
    if (streamRef.current) {
      attachPreview(streamRef.current);
      void openLink(streamRef.current);
      setNote('স্ক্রিন শেষ; আবার ক্যামেরা · screen closed, camera is back');
      return;
    }
    stop();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    for (const track of streamRef.current?.getVideoTracks() ?? []) track.enabled = !next;
  };

  const muteAll = () => {
    for (const feed of feeds) {
      if (feed.audio) linkRef.current?.control?.(feed.peer, { audio: false });
      if (feed.video) linkRef.current?.control?.(feed.peer, { video: false });
    }
    setFeeds((current) => current.map((feed) => ({ ...feed, audio: false, video: false })));
    setNote('সব শিক্ষার্থীর মাইক ও ক্যামেরা বন্ধ · all student microphones and cameras muted');
  };

  const setStudentTrack = (peer: string, kind: 'audio' | 'video') => {
    setFeeds((current) =>
      current.map((feed) => {
        if (feed.peer !== peer) return feed;
        const next = !feed[kind];
        linkRef.current?.control?.(peer, { [kind]: next });
        return { ...feed, [kind]: next };
      }),
    );
  };

  return (
    <section className="card camera-card">
      <h3>ক্যামেরা ও শ্রেণিকক্ষ · camera, screen &amp; classroom</h3>
      <p>
        <small>
          শিক্ষকের ক্যামেরা বা স্ক্রিন যায়, শিক্ষার্থীর ক্যামেরা ও মাইক আসে — WebRTC; ইন্টারনেটে gateway-র
          সঙ্গে STUN, LAN-এ host-only। · The teacher's camera or screen goes out; student camera and
          microphone come back. Internet uses STUN with the gateway; LAN stays host-only.
        </small>
      </p>
      <div className="camera-row">
        <button onClick={on ? stop : start}>{on ? 'ক্যামেরা বন্ধ · stop camera' : 'ক্যামেরা চালু · start camera'}</button>
        <button type="button" className={presenting ? 'on' : ''} onClick={presenting ? stopPresent : startPresent}>
          {presenting ? '🛑 স্ক্রিন শেষ · stop screen' : '🖥 স্ক্রিন দেখান · present screen'}
        </button>
        {on && !presenting && (
          <button type="button" className={muted ? '' : 'on'} onClick={toggleMute} aria-pressed={!muted}>
            {muted ? '🚫 ক্যামেরা মিউট · camera muted' : '📷 ক্যামেরা চালু · camera live'}
          </button>
        )}
        {on && <span className="camera-count">{peers} student(s) · {peers === 1 ? 'viewer' : 'viewers'}</span>}
        {on && feeds.length > 0 && (
          <button type="button" onClick={muteAll}>
            ❚❚ সব মিউট · mute all
          </button>
        )}
      </div>
      {on && (
        <div className="camera-preview-wrap">
          <video
            ref={videoRef}
            className={`camera-preview${presenting ? ' presenting' : ''}`}
            muted
            playsInline
            autoPlay
            aria-label={presenting ? 'Presented screen preview' : 'Teacher camera preview'}
          />
          {presenting && classroom && <PresentInk classroom={classroom} />}
        </div>
      )}
      {presenting && classroom && classroom.annotations.length > 0 && (
        <div className="camera-tools">
          <button type="button" onClick={() => classroom.clearAnnotations()}>
            🧽 দাগ মুছুন · clear ink
          </button>
        </div>
      )}
      {feeds.length > 0 && (
        <div className="student-feeds">
          {feeds.map((feed, index) => (
            <StudentTile
              key={feed.peer}
              feed={feed}
              index={index}
              onAudio={() => setStudentTrack(feed.peer, 'audio')}
              onVideo={() => setStudentTrack(feed.peer, 'video')}
            />
          ))}
        </div>
      )}
      {note && <small className="camera-note">{note}</small>}
    </section>
  );
}
