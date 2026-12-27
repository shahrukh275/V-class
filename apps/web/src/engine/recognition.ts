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

export interface RecognitionIssue {
  code: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: unknown) => void) | null;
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

function readEvents(event: unknown): RecognitionResult[] {
  const e = event as {
    resultIndex?: number;
    results?: ArrayLike<
      ArrayLike<{ transcript?: string; confidence?: number }> & { isFinal?: boolean }
    >;
  };
  if (!e.results) return [];
  const parsed: RecognitionResult[] = [];
  for (let index = Math.max(0, e.resultIndex ?? 0); index < e.results.length; index += 1) {
    const result = e.results[index];
    if (result.isFinal === false) continue;
    const item = result[0];
    if (!item?.transcript?.trim()) continue;
    parsed.push({
      transcript: item.transcript.trim(),
      confidence: item.confidence ?? 0,
      isFinal: true,
    });
  }
  return parsed;
}

export function createRecognitionController(
  onResult: (result: RecognitionResult) => void,
  win: RecognitionWindow =
    typeof window === 'undefined' ? {} : (window as unknown as RecognitionWindow),
  onError: (issue: RecognitionIssue) => void = () => {},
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
        for (const result of readEvents(event)) onResult(result);
      };
      recognition.onend = () => {};
      recognition.onerror = (event) => {
        const code = (event as { error?: string })?.error ?? 'unknown';
        onError({ code });
        active = null;
      };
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
