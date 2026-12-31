import { useEffect, useRef, useState } from 'react';
import { AUDIO_RATE, decodeAdpcmFrame, decodeFrame, rms } from '../engine/audio';
import { pushMouthLevel, resetMouth, rmsToMouth } from '../engine/lipsync';
import { onRelayAudio } from '../relay';

type AudioWindow = { webkitAudioContext?: typeof AudioContext };

/**
 * Hears the real teacher. Browsers refuse to play sound before a gesture, so the student taps once;
 * after that every frame the relay carries is scheduled a short lead ahead of the clock, which
 * smooths LAN jitter without buffering a whole sentence. This is the teacher's own microphone — the
 * virtual teacher on the board never speaks.
 */
export function StudentAudio({ hasRelay }: { hasRelay: boolean }) {
  const [on, setOn] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const nextAtRef = useRef(0);
  const silenceRef = useRef<number | null>(null);
  const onRef = useRef(on);
  onRef.current = on;

  useEffect(() => {
    const stop = onRelayAudio((frame, _seq, codec, level) => {
      const context = contextRef.current;
      if (!onRef.current || !context) return;
      const samples = codec === 'adpcm' ? decodeAdpcmFrame(frame) : decodeFrame(frame);
      if (!samples || samples.length === 0) return;
      // The relay's C++ level scan is the normal path; an older relay without it falls back here.
      pushMouthLevel(rmsToMouth(level ?? rms(samples)));
      if (silenceRef.current !== null) window.clearTimeout(silenceRef.current);
      silenceRef.current = window.setTimeout(() => {
        silenceRef.current = null;
        resetMouth();
      }, 420);
      const buffer = context.createBuffer(1, samples.length, AUDIO_RATE);
      buffer.getChannelData(0).set(samples);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      // a small lead absorbs jitter; a late frame plays immediately instead of piling up silence
      const startAt = Math.max(context.currentTime + 0.12, nextAtRef.current);
      source.start(startAt);
      nextAtRef.current = startAt + buffer.duration;
    });
    return () => {
      stop();
      if (silenceRef.current !== null) window.clearTimeout(silenceRef.current);
      resetMouth();
    };
  }, []);

  const toggle = async () => {
    if (on) {
      setOn(false);
      const context = contextRef.current;
      contextRef.current = null;
      if (silenceRef.current !== null) window.clearTimeout(silenceRef.current);
      resetMouth();
      await context?.close().catch(() => {});
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as AudioWindow).webkitAudioContext;
    if (!Ctor) return;
    const context = new Ctor();
    await context.resume().catch(() => {});
    contextRef.current = context;
    nextAtRef.current = 0;
    setOn(true);
  };

  if (!hasRelay) return null;

  return (
    <button
      type="button"
      className={`student-audio${on ? ' on' : ''}`}
      onClick={() => void toggle()}
      aria-pressed={on}
    >
      {on ? '▶ শিক্ষকের কথা শুনছেন · hearing the teacher' : '▶ শিক্ষকের কথা শুনুন · hear the teacher'}
    </button>
  );
}
