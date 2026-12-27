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
  let listening = false;
  let generation = 0;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;

  const clearRestart = () => {
    if (restartTimer !== null) clearTimeout(restartTimer);
    restartTimer = null;
  };

  const startInstance = (lang: 'bn-BD' | 'en-US', session: number) => {
    if (!Ctor || !listening || generation !== session) return;
    const recognition = new Ctor();
    active = recognition;
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      for (const result of readEvents(event)) onResult(result);
    };
    recognition.onend = () => {
      if (active !== recognition || !listening || generation !== session) return;
      active = null;
      restartTimer = setTimeout(() => {
        restartTimer = null;
        startInstance(lang, session);
      }, 250);
    };
    recognition.onerror = (event) => {
      if (active !== recognition || generation !== session) return;
      const code = (event as { error?: string })?.error ?? 'unknown';
      listening = false;
      active = null;
      clearRestart();
      onError({ code });
    };
    recognition.start();
  };

  return {
    available: () => Boolean(Ctor),
    start: (lang) => {
      if (!Ctor) return false;
      const previous = active;
      listening = false;
      generation += 1;
      clearRestart();
      active = null;
      previous?.stop();
      listening = true;
      const session = ++generation;
      startInstance(lang, session);
      return true;
    },
    stop: () => {
      listening = false;
      generation += 1;
      clearRestart();
      const previous = active;
      active = null;
      previous?.stop();
    },
  };
}
