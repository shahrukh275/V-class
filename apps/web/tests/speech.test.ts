import { describe, expect, it, vi } from 'vitest';
import { createSpeechEngine } from '../src/engine/speech';

describe('free browser speech output', () => {
  it('reports unavailable when the browser has no speech synthesis', () => {
    const engine = createSpeechEngine({});
    expect(engine.available()).toBe(false);
    expect(engine.speak('hello', 'en')).toBe(false);
  });

  it('speaks Bengali with the browser voice and calls the end callback', () => {
    const utterances: Array<{ text: string; lang: string; onend: (() => void) | null }> = [];
    class Utterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      volume = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
        utterances.push(this);
      }
    }
    const cancel = vi.fn();
    const speak = vi.fn();
    const engine = createSpeechEngine({
      SpeechSynthesisUtterance: Utterance as never,
      speechSynthesis: { cancel, speak },
    });
    const ended = vi.fn();

    expect(engine.available()).toBe(true);
    expect(engine.speak('আজকের পাঠ শুরু', 'bn', ended)).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
    expect(speak).toHaveBeenCalledOnce();
    expect(utterances[0].lang).toBe('bn-BD');
    expect(utterances[0].text).toBe('আজকের পাঠ শুরু');
    utterances[0].onend?.();
    expect(ended).toHaveBeenCalledOnce();
  });

  it('cancels a previous voice before starting another', () => {
    class Utterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      volume = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) { this.text = text; }
    }
    const cancel = vi.fn();
    const speak = vi.fn();
    const engine = createSpeechEngine({
      SpeechSynthesisUtterance: Utterance as never,
      speechSynthesis: { cancel, speak },
    });

    engine.speak('first', 'en');
    engine.speak('second', 'en');
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(speak).toHaveBeenCalledTimes(2);
  });
});
