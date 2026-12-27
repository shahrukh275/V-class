import { useEffect, useRef, useState } from 'react';
import { EMPTY_LISTEN, Listener, type FrameSource, type ListenState } from '../engine/listen';
import { DEFAULT_VAD, SpeechDetector } from '../engine/vad';
import { createRecognitionController } from '../engine/recognition';

/**
 * The microphone, honestly.
 *
 * Pressing start asks the browser for the microphone, feeds 20 ms blocks to the detector and shows what the
 * detector knows: the room's level, whether the teacher is speaking, and how many utterances were heard.
 * It never shows words, because no recogniser is bundled yet — the panel says that in the same breath as
 * it shows the level, so nobody mistakes a working meter for a working transcriber.
 */
export function VoicePanel({ onUtterance }: { onUtterance?: (text: string) => void } = {}) {
  const [state, setState] = useState<ListenState>(EMPTY_LISTEN);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const listenerRef = useRef<Listener | null>(null);
  const recognitionRef = useRef(createRecognitionController((result) => {
    if (result.isFinal) onUtterance?.(result.transcript);
  }));

  const stop = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void contextRef.current?.close().catch(() => {});
    contextRef.current = null;
    listenerRef.current?.stop();
    listenerRef.current = null;
    recognitionRef.current.stop();
    setState(EMPTY_LISTEN);
  };

  useEffect(() => stop, []);

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);

      const frameMs = Math.max(10, Math.round((buffer.length / context.sampleRate) * 1000));
      const reader: FrameSource = {
        read: () => {
          analyser.getFloatTimeDomainData(buffer);
          return buffer.slice();
        },
      };
      const listener = new Listener(reader, setState, new SpeechDetector({ ...DEFAULT_VAD, frameMs }));
      listenerRef.current = listener;
      listener.start();
      timerRef.current = window.setInterval(() => listener.tick(), frameMs);
      if (!recognitionRef.current.start(document.documentElement.lang === 'en' ? 'en-US' : 'bn-BD')) {
        setError(
          document.documentElement.lang === 'en'
            ? 'No browser recogniser is available. The microphone meter and typing controls still work.'
            : 'ব্রাউজারে recognizer নেই। মাইকের meter এবং typing control চালু থাকবে।',
        );
      }
    } catch (err) {
      setError(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'মাইকের অনুমতি দেওয়া হয়নি · microphone permission was refused'
          : `মাইক খোলা যায়নি · the microphone could not be opened (${err instanceof Error ? err.message : 'unknown'})`,
      );
      stop();
    }
  };

  return (
    <section className="card voice-card">
      <h3>মাইক শোনা · listening</h3>
      <p>
        <small>
          এই প্যানেল শুধু শোনে — কথাকে লেখায় বদলাতে এখনো কোনো মডেল ইনস্টল করা নেই, তাই কোনো কমান্ড তৈরি হবে
          না। · This panel only listens. No recogniser is installed, so nothing is written on the board from it.
        </small>
      </p>
      {error && <p className="voice-error">{error}</p>}
      <div className="voice-row">
        <button onClick={state.running ? stop : start}>{state.running ? 'থামাও · stop' : 'মাইক চালু · listen'}</button>
        <span className={`voice-dot${state.speaking ? ' on' : ''}`} aria-hidden />
        <span>
          {state.running ? (state.speaking ? 'কথা শোনা যাচ্ছে · speech' : 'নীরব · quiet') : 'বন্ধ · off'}
        </span>
        <span className="voice-count">
          {state.utterances} utterance(s) · last {state.lastSpeechMs} ms
        </span>
      </div>
      <div className="voice-meter" role="img" aria-label={`level ${Math.round(state.level * 100)} percent`}>
        <div className="voice-meter-fill" style={{ width: `${Math.round(state.level * 100)}%` }} />
      </div>
    </section>
  );
}
