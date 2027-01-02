import { useEffect, useRef, useState } from 'react';
import { EMPTY_LISTEN, Listener, type FrameSource, type ListenState } from '../engine/listen';
import { DEFAULT_VAD, SpeechDetector } from '../engine/vad';
import { createRecognitionController } from '../engine/recognition';
import { downsample, encodeFrame, nativeRate, rms } from '../engine/audio';
import { pushMouthLevel, resetMouth, rmsToMouth } from '../engine/lipsync';
import { publishAudio, readRelayConfig, supportedAudioRates } from '../relay';
import { aiBaseFrom, probeAiService } from '../engine/ai-client';
import { transcribeOffline, wavFromSamples, WavRecorder } from '../engine/offline-asr';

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

/** The locales to try, best first. Chrome ships no bn-BD service at all and no Bengali at some
 *  versions, so the recogniser walks the list and the panel says which one it settled on. */
const LANG_CHAIN: Record<'bn' | 'en' | 'mixed', string[]> = {
  bn: ['bn-IN', 'bn-BD', 'en-IN'],
  mixed: ['bn-IN', 'bn-BD', 'en-IN', 'en-US'],
  en: ['en-US', 'en-GB', 'en-IN'],
};

export function VoicePanel({
  onUtterance,
  recognitionLang = 'mixed',
}: {
  onUtterance?: (text: string) => void;
  recognitionLang?: 'bn' | 'en' | 'mixed';
} = {}) {
  const [state, setState] = useState<ListenState>(EMPTY_LISTEN);
  const stateRef = useRef<ListenState>(EMPTY_LISTEN);
  const [error, setError] = useState<string | null>(null);
  const [heard, setHeard] = useState('');
  const [activeLang, setActiveLang] = useState('');
  // 'browser' is the host Speech API; 'local' is the bundled whisper.cpp sidecar, used when the
  // browser has no service for the class language or when the teacher chooses it
  const [asrMode, setAsrMode] = useState<'browser' | 'local'>('browser');
  const asrModeRef = useRef<'browser' | 'local'>('browser');
  const pcmRef = useRef<Float32Array[]>([]);
  const pcmRateRef = useRef(48000);
  const lastUtteranceRef = useRef(0);
  const localBusyRef = useRef(false);
  // a reachable local service means the microphone never dies with the browser recogniser
  const [localReady, setLocalReady] = useState(false);
  const localReadyRef = useRef(false);
  localReadyRef.current = localReady;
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
  const heardTimer = useRef<number | null>(null);
  const langRef = useRef(recognitionLang);
  langRef.current = recognitionLang;
  const voiceRef = useRef<{ processor: ScriptProcessorNode; sink: GainNode } | null>(null);
  if (!recognitionRef.current) {
    recognitionRef.current = createRecognitionController(
      (result) => {
        // interim words prove the microphone is being understood before the sentence ends
        setHeard(result.transcript);
        if (heardTimer.current !== null) window.clearTimeout(heardTimer.current);
        heardTimer.current = window.setTimeout(() => setHeard(''), 4000);
        if (result.isFinal) onUtteranceRef.current?.(result.transcript);
      },
      undefined,
      (issue) => {
        const code = issue.code;
        // The host recogniser dies for reasons the teacher cannot fix (no Bengali service, no
        // network, no capture device). When this machine can recognise speech itself, that is the
        // answer — an error message on a microphone that is working is the bug the teacher reports.
        const fatal = code !== 'not-allowed' && code !== 'service-not-allowed';
        if (fatal && localReadyRef.current && asrModeRef.current !== 'local') {
          switchToLocal(
            `ব্রাউজার recogniser বন্ধ (${code}) — এই মেশিনেই শুনছি · browser recogniser stopped; recognising on this machine`,
          );
          return;
        }
        if (code === 'language-not-supported' && langRef.current !== 'en' && recognitionRef.current) {
          // no local model either: say what to do rather than leaving the panel silent
          setAsrNote('ব্রাউজার বাংলা চেনে না — লোকাল মডেল নেই · browser has no Bengali service and no local model is installed');
        }
        setError(
          code === 'not-allowed' || code === 'service-not-allowed'
            ? 'মাইকের অনুমতি মেলেনি বা ব্রাউজার সার্ভিস বন্ধ · microphone permission was refused. টাইপ করে কমান্ড দিন · type the command instead.'
            : code === 'network'
              ? 'ইন্টারনেট ছাড়া ব্রাউজারের recognizer চলে না · the browser recogniser needs the network. অফলাইনে "offline ASR" বা টাইপিং ব্যবহার করুন · use offline ASR or typing here.'
              : code === 'language-not-supported'
                ? `এই ব্রাউজার বাংলা চেনে না · this browser has no service for ${langRef.current === 'en' ? 'this' : 'Bengali'} speech. English মোডে চেষ্টা করুন, "offline ASR" চালান, বা টাইপ করুন · switch the class to English, run offline ASR, or type.`
                : `কথা চেনা বন্ধ (${code}) · speech recognition stopped. আবার "মাইক চালু" চাপুন বা টাইপ করুন · press listen again or type.`,
        );
      },
      (lang) => setActiveLang(lang),
    );
  }

  stateRef.current = state;

  const switchToLocal = (reason: string) => {
    recognitionRef.current?.stop();
    asrModeRef.current = 'local';
    setAsrMode('local');
    setActiveLang('local');
    setError(null);
    setAsrNote(reason);
  };

  useEffect(() => {
    const base = aiBaseFrom(window.location.search, document);
    if (!base) return;
    let cancelled = false;
    void probeAiService(base).then((ok) => {
      if (!cancelled) setLocalReady(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
    pcmRef.current = [];
    lastUtteranceRef.current = 0;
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
      // a server that can decimate 48 kHz itself saves this page a sample loop on every block; one that cannot gets 16 kHz
      const nativeRates = await supportedAudioRates().catch((): number[] => []);
      const sendRate = nativeRate(context.sampleRate);
      const direct = sendRate !== null && nativeRates.includes(sendRate) ? sendRate : null;
      const processor = context.createScriptProcessor(4096, 1, 1);
      pcmRateRef.current = context.sampleRate;
      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        // keep the last 15 s: the detector tells us where the utterance started, so a long sentence
        // is never cut, and a short one never drags the previous sentence along with it
        const ring = pcmRef.current;
        ring.push(new Float32Array(input));
        while (ring.length > Math.ceil((15 * context.sampleRate) / input.length)) ring.shift();
        pushMouthLevel(rmsToMouth(rms(input)));
        if (relay?.token && !mutedRef.current) {
          publishAudio(relay, encodeFrame(direct ? input : downsample(input, context.sampleRate)), direct ?? undefined);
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
      if (asrModeRef.current === 'local') {
        setActiveLang('local');
      } else if (!recognitionRef.current?.start(LANG_CHAIN[recognitionLang])) {
        // no host recogniser at all: the local model takes over instead of leaving the mic dead
        if (localReadyRef.current) switchToLocal('ব্রাউজারে recogniser নেই — লোকাল ASR চলছে · no browser recogniser; recognising locally');
        else setActiveLang('local');
      } else {
        setActiveLang(recognitionRef.current.activeLanguage());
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
      const result = await transcribeOffline(base, blob, recognitionLang === 'en' ? 'en' : 'bn');
      if (result.ok) {
        setAsrNote(
          `offline ASR: ${result.text} · ${result.latencyMs} ms${result.lowConfidence ? ' · low confidence, check the words' : ''}`,
        );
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

  /**
   * One utterance, recognised on this machine.
   *
   * The ring buffer already holds the teacher's voice, so a VAD utterance needs no second
   * microphone and no button: slice, resample, post. One request at a time — a queue would make
   * the board lag behind the voice.
   */
  const sendLocalUtterance = async () => {
    if (localBusyRef.current) return;
    const base = aiBaseFrom(window.location.search, document);
    if (!base) {
      setAsrNote('লোকাল ASR সার্ভার নেই · no local AI service on this page (?ai=… or 127.0.0.1:8790)');
      return;
    }
    const ring = pcmRef.current;
    if (ring.length === 0) return;
    const total = ring.reduce((sum, chunk) => sum + chunk.length, 0);
    const joined = new Float32Array(total);
    let offset = 0;
    for (const chunk of ring) {
      joined.set(chunk, offset);
      offset += chunk.length;
    }
    // the detector already knows how long the finished utterance was: send that, not the whole ring
    // (a ring of continuous speech sends three sentences at once, and no recogniser survives that)
    // 600 ms of pre-roll: the detector needs a few frames of speech before it calls it speech, and
    // the first word of a sentence ("দুই এক্স…") is otherwise clipped off the front
    const speechSamples = Math.round(((stateRef.current.lastSpeechMs + 900) / 1000) * pcmRateRef.current);
    const utterance = joined.subarray(Math.max(0, joined.length - Math.min(speechSamples, joined.length)));
    localBusyRef.current = true;
    setAsrState('sending');
    try {
      const wav = wavFromSamples(downsample(utterance, pcmRateRef.current));
      const blob = new Blob([wav as BlobPart], { type: 'audio/wav' });
      const result = await transcribeOffline(base, blob, recognitionLang === 'en' ? 'en' : 'bn');
      if (result.ok) {
        setAsrNote(
          `লোকাল ASR · ${result.latencyMs} ms · ${result.text}${result.lowConfidence ? ' · দুর্বল আত্মবিশ্বাস, শব্দ যাচাই করুন' : ''}`,
        );
        setHeard(result.text);
        onUtteranceRef.current?.(result.text);
      } else {
        setAsrNote(`লোকাল ASR: ${result.error}`);
      }
    } catch (err) {
      setAsrNote(`লোকাল ASR: ${err instanceof Error ? err.message : 'failed'}`);
    } finally {
      localBusyRef.current = false;
      setAsrState('idle');
    }
  };
  const sendLocalRef = useRef(sendLocalUtterance);
  sendLocalRef.current = sendLocalUtterance;

  // A finished utterance in local mode is a command: recognise it and let the classroom act.
  useEffect(() => {
    if (asrMode !== 'local' || !state.running) return;
    if (state.utterances <= lastUtteranceRef.current) return;
    lastUtteranceRef.current = state.utterances;
    void sendLocalRef.current();
  }, [state.utterances, state.running, asrMode]);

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
          কথা বললেই কমান্ড চলে — কোনো বোতাম নেই। ব্রাউজারের recogniser থাকলে সেটি আগে, না থাকলে এই মেশিনের
          বাংলা মডেল। V-Class audio রাখে না। · Speak and the class acts — no button. The browser recogniser
          goes first; when it has no Bengali service this machine's own model listens. Nothing is stored.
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
          {state.running && activeLang ? ` · ${activeLang}` : ''}
        </span>
      </div>
      <div className="voice-row">
        <button type="button" disabled={asrState !== 'idle'} onClick={() => void startOffline()}>
          {asrState === 'recording' ? '◉ ৮ সেকেন্ড শুনছি…' : asrState === 'sending' ? 'offline ASR…' : '◉ offline ASR (৮ সেকেন্ড)'}
        </button>
        <small>
          {asrNote ??
            (localReady
              ? 'এই মেশিনেই বাংলা ASR তৈরি · local model ready — no cloud'
              : 'লোকাল মডেল নেই · no local model (run scripts/fetch-asr-model.mjs)')}
        </small>
      </div>
      <div className="voice-row">
        <span className={`voice-mode${asrMode === 'local' ? ' local' : ''}`}>
          {asrMode === 'local'
            ? 'লোকাল বাংলা ASR · on this machine'
            : `ব্রাউজার ASR${activeLang ? ` · ${activeLang}` : ''}${localReady ? ' · লোকালও তৈরি' : ''}`}
        </span>
        <button
          type="button"
          onClick={() => {
            const next = asrMode === 'local' ? 'browser' : 'local';
            asrModeRef.current = next;
            setAsrMode(next);
            setAsrNote(next === 'local' ? 'লোকাল ASR · whisper.cpp on this machine' : null);
            if (next === 'local') recognitionRef.current?.stop();
          }}
        >
          {asrMode === 'local' ? 'ব্রাউজার ASR · use browser' : 'লোকাল ASR · use this machine'}
        </button>
      </div>
      {heard && <p className="voice-heard">শুনছি · &ldquo;{heard}&rdquo;</p>}
      <div className="voice-meter" role="img" aria-label={`level ${Math.round(state.level * 100)} percent`}>
        <div className="voice-meter-fill" style={{ width: `${Math.round(state.level * 100)}%` }} />
      </div>
    </section>
  );
}
