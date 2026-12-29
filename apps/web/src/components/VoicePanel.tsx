import { useEffect, useRef, useState } from 'react';
import { EMPTY_LISTEN, Listener, type FrameSource, type ListenState } from '../engine/listen';
import { DEFAULT_VAD, SpeechDetector } from '../engine/vad';
import { createRecognitionController } from '../engine/recognition';
import { downsample, encodeFrame, rms } from '../engine/audio';
import { pushMouthLevel, resetMouth, rmsToMouth } from '../engine/lipsync';
import { publishAudio, readRelayConfig } from '../relay';
import { aiBaseFrom } from '../engine/ai-client';
import { transcribeOffline, WavRecorder } from '../engine/offline-asr';

/**
 * The microphone, honestly.
 *
 * Pressing start asks the browser for the microphone, feeds 20 ms blocks to the detector and shows what the
 * detector knows: the room's level, whether the teacher is speaking, and how many utterances were heard.
 * The host browser's speech API may provide transcripts; model-free VAD only reports speech activity.
 */
const LISTEN_KEY = 'vclass.listen';

/** True when this teacher wants the microphone listening as soon as the page allows it. */
function wantedListening(): boolean {
  try {
    return localStorage.getItem(LISTEN_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberListening(on: boolean) {
  try {
    if (on) localStorage.setItem(LISTEN_KEY, '1');
    else localStorage.removeItem(LISTEN_KEY);
  } catch {
    // a browser with storage blocked simply does not remember; the mic button still works
  }
}

export function VoicePanel({
  onUtterance,
  recognitionLang = 'bn-BD',
}: {
  onUtterance?: (text: string) => void;
  recognitionLang?: 'bn-BD' | 'en-US';
} = {}) {
  const [state, setState] = useState<ListenState>(EMPTY_LISTEN);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [asrState, setAsrState] = useState<'idle' | 'recording' | 'sending'>('idle');
  const [asrNote, setAsrNote] = useState<string | null>(null);
  const mutedRef = useRef(false);
  const recorderRef = useRef<WavRecorder | null>(null);
  const asrTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const listenerRef = useRef<Listener | null>(null);
  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;
  const recognitionRef = useRef<ReturnType<typeof createRecognitionController> | null>(null);
  const voiceRef = useRef<{ processor: ScriptProcessorNode; sink: GainNode } | null>(null);
  if (!recognitionRef.current) {
    recognitionRef.current = createRecognitionController(
      (result) => {
        if (result.isFinal) onUtteranceRef.current?.(result.transcript);
      },
      undefined,
      (issue) => {
        setError(
          issue.code === 'not-allowed'
            ? 'মাইকের অনুমতি মেলেনি · browser speech permission was refused. টাইপ করে কমান্ড দিন · type instead.'
            : `কথা চেনা বন্ধ (${issue.code}) · speech recognition stopped. টাইপ করুন বা আবার চেষ্টা করুন · type or retry.`,
        );
      },
    );
  }

  const stop = (forgetPreference = false) => {
    if (forgetPreference) rememberListening(false);
    if (asrTimerRef.current !== null) window.clearTimeout(asrTimerRef.current);
    asrTimerRef.current = null;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) void recorder.stop().catch(() => {});
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (voiceRef.current) {
      voiceRef.current.processor.onaudioprocess = null;
      voiceRef.current.processor.disconnect();
      voiceRef.current.sink.disconnect();
      voiceRef.current = null;
    }
    resetMouth();
    setMuted(false);
    mutedRef.current = false;
    void contextRef.current?.close().catch(() => {});
    contextRef.current = null;
    listenerRef.current?.stop();
    listenerRef.current = null;
    recognitionRef.current?.stop();
    setState(EMPTY_LISTEN);
  };

  useEffect(() => () => stop(), []);

  const start = async () => {
    setError(null);
    rememberListening(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      const source = context.createMediaStreamSource(stream);

      // The real teacher's voice drives this window's avatar mouth, and (when a relay exists) the
      // students' mouths and ears. Nothing is synthesized, so the virtual teacher never speaks.
      const relay = readRelayConfig();
      const processor = context.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        pushMouthLevel(rmsToMouth(rms(input)));
        if (relay?.token && !mutedRef.current) {
          publishAudio(relay, encodeFrame(downsample(input, context.sampleRate)));
        }
      };
      const sink = context.createGain();
      sink.gain.value = 0;
      source.connect(processor);
      processor.connect(sink);
      sink.connect(context.destination);
      voiceRef.current = { processor, sink };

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
      if (!recognitionRef.current?.start(recognitionLang)) {
        setError(
          recognitionLang === 'en-US'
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
      stop(true);
    }
  };

  // Hands-free: a teacher who listened last lesson gets the microphone back on the first click
  // anywhere in the page. Browsers refuse getUserMedia without a gesture, so that one click is the
  // minimum — after it, speaking is the only control the lesson needs.
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    if (!wantedListening()) return;
    let cancelled = false;
    const arm = async () => {
      const granted = await navigator.permissions
        ?.query({ name: 'microphone' as PermissionName })
        .then((status) => status.state === 'granted')
        .catch(() => false);
      if (cancelled || !granted) return;
      const once = () => {
        document.removeEventListener('pointerdown', once);
        if (!cancelled) void startRef.current();
      };
      document.addEventListener('pointerdown', once);
      return once;
    };
    let detach: (() => void) | undefined;
    void arm().then((once) => {
      detach = once;
    });
    return () => {
      cancelled = true;
      if (detach) document.removeEventListener('pointerdown', detach);
    };
  }, []);

  const finishOffline = async (base: string) => {
    if (asrTimerRef.current !== null) window.clearTimeout(asrTimerRef.current);
    asrTimerRef.current = null;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) return;
    setAsrState('sending');
    try {
      const blob = await recorder.stop();
      const result = await transcribeOffline(base, blob, recognitionLang === 'en-US' ? 'en' : 'bn');
      if (result.ok) {
        setAsrNote(`offline ASR: ${result.text} · ${result.latencyMs} ms`);
        onUtteranceRef.current?.(result.text);
      } else {
        setAsrNote(`offline ASR: ${result.error}`);
      }
    } catch (err) {
      setAsrNote(`offline ASR: ${err instanceof Error ? err.message : 'recording failed'}`);
    } finally {
      setAsrState('idle');
    }
  };

  const startOffline = async () => {
    if (asrState !== 'idle') return;
    const base = aiBaseFrom(window.location.search, document);
    if (!base) {
      setAsrNote('offline ASR needs the local AI service (?ai=/api/ai or 127.0.0.1:8790)');
      return;
    }
    const recorder = new WavRecorder();
    recorderRef.current = recorder;
    setAsrNote('recording 8 seconds for offline ASR…');
    setAsrState('recording');
    try {
      await recorder.start();
      asrTimerRef.current = window.setTimeout(() => void finishOffline(base), 8000);
    } catch (err) {
      recorderRef.current = null;
      setAsrState('idle');
      setAsrNote(`offline ASR microphone: ${err instanceof Error ? err.message : 'could not open'}`);
    }
  };

  const relaying = Boolean(readRelayConfig()?.token);

  return (
    <section className="card voice-card">
      <h3>মাইক শোনা · listening</h3>
      <p>
        <small>
          ব্রাউজারের speech recognition থাকলে ব্যবহার হবে; এটি provider-এ audio পাঠাতে পারে। V-Class audio রাখে
          না, offline model নেই। · Browser recognition may send audio to its provider; V-Class does not store it.
          No offline model ships, and the level meter alone never creates a command.
        </small>
      </p>
      {error && <p className="voice-error">{error}</p>}
      <div className="voice-row">
        <button onClick={() => (state.running ? stop(true) : void start())}>
          {state.running ? 'থামাও · stop' : 'মাইক চালু · listen'}
        </button>
        <span className={`voice-dot${state.speaking ? ' on' : ''}`} aria-hidden />
        <span>
          {state.running ? (state.speaking ? 'কথা শোনা যাচ্ছে · speech' : 'নীরব · quiet') : 'বন্ধ · off'}
        </span>
        {state.running && relaying && (
          <button
            type="button"
            className={muted ? '' : 'on'}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              mutedRef.current = next;
            }}
            aria-pressed={!muted}
          >
            {muted ? '❚❚ কণ্ঠ মিউট · voice muted' : '▶ কণ্ঠ ক্লাসে · voice live'}
          </button>
        )}
        <span className="voice-count">
          {state.utterances} utterance(s) · last {state.lastSpeechMs} ms
        </span>
      </div>
      <div className="voice-row">
        <button type="button" disabled={asrState !== 'idle'} onClick={() => void startOffline()}>
          {asrState === 'recording' ? '◉ ৮ সেকেন্ড শুনছি…' : asrState === 'sending' ? 'offline ASR…' : '◉ offline ASR (৮ সেকেন্ড)'}
        </button>
        <small>
          {asrNote ?? 'whisper.cpp model থাকলে local sidecar দিয়ে চলে; model bundled নয় · needs VCLASS_ASR_MODEL, no cloud.'}
        </small>
      </div>
      <div className="voice-meter" role="img" aria-label={`level ${Math.round(state.level * 100)} percent`}>
        <div className="voice-meter-fill" style={{ width: `${Math.round(state.level * 100)}%` }} />
      </div>
    </section>
  );
}
