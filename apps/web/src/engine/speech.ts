export interface SpeechEngine {
  speak(text: string, lang: 'bn' | 'en', onEnd?: () => void, rate?: number): boolean;
  stop(): void;
  available(): boolean;
}

type SpeechUtterance = {
  lang: string;
  text: string;
  rate: number;
  pitch: number;
  volume: number;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

type SpeechWindow = {
  SpeechSynthesisUtterance?: new (text: string) => SpeechUtterance;
  speechSynthesis?: {
    speak: (utterance: SpeechUtterance) => void;
    cancel: () => void;
  };
};

/**
 * Free, browser-owned speech output. No model download or network API is required by V-Class.
 * Availability depends on the host browser and OS voice packs.
 */
export function createSpeechEngine(win: SpeechWindow = window as unknown as SpeechWindow): SpeechEngine {
  const utteranceCtor = win.SpeechSynthesisUtterance;
  const synthesis = win.speechSynthesis;

  return {
    available: () => Boolean(utteranceCtor && synthesis),
    stop: () => synthesis?.cancel(),
    speak: (text, lang, onEnd, rate = 0.92) => {
      if (!utteranceCtor || !synthesis || !text.trim()) return false;
      synthesis.cancel();
      const utterance = new utteranceCtor(text);
      utterance.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
      utterance.rate = rate;
      utterance.pitch = 1;
      utterance.volume = 1;
      utterance.onend = onEnd ?? null;
      utterance.onerror = onEnd ?? null;
      synthesis.speak(utterance);
      return true;
    },
  };
}
