export interface RecognitionResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

export interface RecognitionController {
  available(): boolean;
  /** Start listening in the first language the browser accepts; later ones are fallbacks. */
  start(lang: string | string[]): boolean;
  stop(): void;
  /** The language actually in use (the browser rejects some locales, so this may differ). */
  activeLanguage(): string;
}

export interface RecognitionIssue {
  code: string;
  message?: string;
}

/** Errors that mean "say nothing was heard" or "we stopped on purpose": never worth a red banner. */
const QUIET = new Set(['no-speech', 'aborted']);

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: unknown) => void) | null;
  start(): void;
  stop(): void;
  abort?: () => void;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

interface RecognitionWindow {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function readEvents(event: unknown, finalOnly: boolean): RecognitionResult[] {
  const e = event as {
    resultIndex?: number;
    results?: ArrayLike<ArrayLike<{ transcript?: string; confidence?: number }> & { isFinal?: boolean }>;
  };
  if (!e.results) return [];
  const parsed: RecognitionResult[] = [];
  for (let index = Math.max(0, e.resultIndex ?? 0); index < e.results.length; index += 1) {
    const result = e.results[index];
    const final = result.isFinal !== false;
    if (finalOnly && !final) continue;
    const item = result[0];
    if (!item?.transcript?.trim()) continue;
    parsed.push({ transcript: item.transcript.trim(), confidence: item.confidence ?? 0, isFinal: final });
  }
  return parsed;
}

/**
 * The host browser's speech recogniser, kept alive.
 *
 * Chrome ends a session on its own after a pause and refuses locales it does not ship (it has no
 * `bn-BD` service at all, so a Bengali classroom used to die on the first utterance and never come
 * back). This controller therefore walks a list of languages, moves on when the browser rejects one,
 * restarts after a normal end while the teacher still wants the microphone, and reports the locale it
 * settled on so the panel can say what is really being heard.
 */
export function createRecognitionController(
  onResult: (result: RecognitionResult) => void,
  win: RecognitionWindow =
    typeof window === 'undefined' ? {} : (window as unknown as RecognitionWindow),
  onError: (issue: RecognitionIssue) => void = () => {},
  onLanguage: (lang: string) => void = () => {},
): RecognitionController {
  const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  let active: SpeechRecognitionInstance | null = null;
  let chain: string[] = [];
  let index = 0;
  let listening = false;
  let generation = 0;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let lastErrorAt = 0;

  const clearRestart = () => {
    if (restartTimer !== null) clearTimeout(restartTimer);
    restartTimer = null;
  };

  const settle = (language: string) => {
    // the first language that survives a session is the one this browser can hear
    index = chain.indexOf(language) >= 0 ? chain.indexOf(language) : index;
    onLanguage(language);
  };

  const startInstance = (session: number) => {
    if (!Ctor || !listening || generation !== session) return;
    const language = chain[index] ?? 'en-US';
    const recognition = new Ctor();
    active = recognition;
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.onresult = (event) => {
      settle(language);
      for (const result of readEvents(event, false)) onResult(result);
    };
    recognition.onend = () => {
      if (active !== recognition || !listening || generation !== session) return;
      active = null;
      // Chrome closes the session after a pause; a listening teacher gets a fresh one
      restartTimer = setTimeout(() => {
        restartTimer = null;
        startInstance(session);
      }, 200);
    };
    recognition.onerror = (event) => {
      if (active !== recognition || generation !== session) return;
      const code = (event as { error?: string })?.error ?? 'unknown';
      active = null;
      clearRestart();
      if (QUIET.has(code)) {
        // a silent room is not an error: keep listening
        restartTimer = setTimeout(() => {
          restartTimer = null;
          startInstance(session);
        }, 200);
        return;
      }
      const unsupported = code === 'language-not-supported' || code === 'bad-grammar';
      if (unsupported && index + 1 < chain.length) {
        index += 1;
        onLanguage(chain[index]);
        restartTimer = setTimeout(() => {
          restartTimer = null;
          startInstance(session);
        }, 100);
        return;
      }
      listening = false;
      const now = Date.now();
      // a flapping service must not repaint the panel on every retry
      if (now - lastErrorAt > 1500) {
        lastErrorAt = now;
        onError({ code });
      }
    };
    try {
      recognition.start();
    } catch (err) {
      // start() throws when a previous session is still closing; try once more, then report
      restartTimer = setTimeout(() => {
        restartTimer = null;
        startInstance(session);
      }, 300);
      if (index + 1 < chain.length) index += 1;
      void err;
    }
  };

  return {
    available: () => Boolean(Ctor),
    start: (lang) => {
      if (!Ctor) return false;
      chain = (Array.isArray(lang) ? lang : [lang]).filter(Boolean);
      if (chain.length === 0) chain = ['en-US'];
      index = 0;
      const previous = active;
      listening = false;
      generation += 1;
      clearRestart();
      active = null;
      if (previous?.abort) previous.abort();
      else previous?.stop();
      listening = true;
      const session = ++generation;
      startInstance(session);
      return true;
    },
    stop: () => {
      listening = false;
      generation += 1;
      clearRestart();
      const previous = active;
      active = null;
      if (previous?.abort) previous.abort();
      else previous?.stop();
    },
    activeLanguage: () => chain[index] ?? 'en-US',
  };
}
