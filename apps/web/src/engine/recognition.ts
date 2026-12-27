export interface RecognitionResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

export interface RecognitionController {
  available(): boolean;
  start(lang: 'bn-BD' | 'en-US'): boolean;
  stop(): void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

interface RecognitionWindow {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function readEvent(event: unknown): RecognitionResult | null {
  const e = event as {
    results?: ArrayLike<ArrayLike<{ transcript?: string; confidence?: number }>>;
  };
  if (!e.results) return null;
  const lastIndex = e.results.length - 1;
  if (lastIndex < 0) return null;
  const finalResults = e.results[lastIndex];
  const item = finalResults[0];
  if (!item?.transcript?.trim()) return null;
  return {
    transcript: item.transcript.trim(),
    confidence: item.confidence ?? 0,
    isFinal: true,
  };
}

export function createRecognitionController(
  onResult: (result: RecognitionResult) => void,
  win: RecognitionWindow =
    typeof window === 'undefined' ? {} : (window as unknown as RecognitionWindow),
): RecognitionController {
  const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  let active: SpeechRecognitionInstance | null = null;

  return {
    available: () => Boolean(Ctor),
    start: (lang) => {
      if (!Ctor) return false;
      if (active) active.stop();
      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const result = readEvent(event);
        if (result) onResult(result);
      };
      recognition.onend = () => {};
      recognition.onerror = () => {};
      active = recognition;
      recognition.start();
      return true;
    },
    stop: () => {
      active?.stop();
      active = null;
    },
  };
}
