import { useEffect, useRef, useState } from 'react';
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
 * The teacher's camera and the students' cameras/microphones.
 *
 * One WebRTC peer per student: the teacher sends video, receives the student's audio/video, and
 * can mute either track. The teacher's own voice still travels on the PCM relay, so the student
 * hears one copy only. A public gateway adds STUN automatically; a LAN classroom stays host-only.
 */
export function TeacherCamera() {
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [peers, setPeers] = useState(0);
  const [feeds, setFeeds] = useState<StudentFeed[]>([]);
  const [note, setNote] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const linkRef = useRef<CameraLink | null>(null);

  const stop = () => {
    linkRef.current?.stop();
    linkRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setPeers(0);
    setFeeds([]);
    setOn(false);
    setMuted(false);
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
      // a public classroom gets short-lived TURN credentials before any peer is created
      await loadTurnCredentials();
      const relay = readRelayConfig();
      if (relay?.token) {
        const onStudentStream = (peer: string, studentStream: MediaStream) => {
          setFeeds((current) => {
            const existing = current.find((feed) => feed.peer === peer);
            if (existing) return current.map((feed) => (feed.peer === peer ? { ...feed, stream: studentStream } : feed));
            return [...current, { peer, stream: studentStream, audio: true, video: true }];
          });
        };
        const onPeerList = (list: string[]) =>
          setFeeds((current) => current.filter((feed) => list.includes(feed.peer)));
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
          setNote('SFU-তে ক্যামেরা ক্লাসে যাচ্ছে · camera and student media are live through the SFU');
          return;
        }
        const link = new TeacherCameraLink({
          config: relay,
          stream,
          onPeers: setPeers,
          onPeerList,
          onStudentStream,
        });
        linkRef.current = link;
        link.start();
        setNote('ক্যামেরা ক্লাসে যাচ্ছে (mesh); শিক্ষার্থীদের ক্যামেরা ও মাইক এখানে আসছে · camera and student media are live over the mesh');
      } else {
        setNote('শুধু এই ডিভাইসে দেখা যাচ্ছে · local preview only — start the relay to reach students');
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
      <h3>ক্যামেরা ও শ্রেণিকক্ষ · camera & classroom</h3>
      <p>
        <small>
          শিক্ষকের ক্যামেরা যায়, শিক্ষার্থীর ক্যামেরা ও মাইক আসে — WebRTC; ইন্টারনেটে gateway-র সঙ্গে STUN,
          LAN-এ host-only। · Teacher camera goes out; student camera and microphone come back. Internet
          uses STUN with the gateway; LAN stays host-only.
        </small>
      </p>
      <div className="camera-row">
        <button onClick={on ? stop : start}>{on ? 'ক্যামেরা বন্ধ · stop camera' : 'ক্যামেরা চালু · start camera'}</button>
        {on && (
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
      {on && <video ref={videoRef} className="camera-preview" muted playsInline autoPlay aria-label="Teacher camera preview" />}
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
