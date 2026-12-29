import { describe, expect, it, vi } from 'vitest';
import { createRecognitionController } from '../src/engine/recognition';

describe('free browser recognition controller', () => {
  it('reports unavailable when no browser recogniser exists', () => {
    const controller = createRecognitionController(() => {});
    expect(controller.available()).toBe(false);
    expect(controller.start('bn-BD')).toBe(false);
  });

  it('starts recognition in the selected language and forwards final text', () => {
    class Recognition {
      static last: Recognition | null = null;
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        Recognition.last = this;
      }
    }
    const received = vi.fn();
    const controller = createRecognitionController(received, {
      webkitSpeechRecognition: Recognition as never,
    });

    expect(controller.available()).toBe(true);
    expect(controller.start('bn-BD')).toBe(true);
    expect(Recognition.last).not.toBeNull();
    expect(Recognition.last?.lang).toBe('bn-BD');
    expect(Recognition.last?.continuous).toBe(true);
    expect(Recognition.last?.start).toHaveBeenCalledOnce();

    Recognition.last?.onresult?.({
      results: [
        Object.assign([{ transcript: 'interim' }], { isFinal: false }),
        Object.assign([{ transcript: 'দুই এক্স সমান দশ', confidence: 0.91 }], { isFinal: true }),
      ],
      resultIndex: 0,
    });
    // interim words are forwarded so the panel can show what it hears, then the final one
    expect(received).toHaveBeenNthCalledWith(1, { transcript: 'interim', confidence: 0, isFinal: false });
    expect(received).toHaveBeenNthCalledWith(2, {
      transcript: 'দুই এক্স সমান দশ',
      confidence: 0.91,
      isFinal: true,
    });

    controller.stop();
    expect(Recognition.last?.stop).toHaveBeenCalledOnce();
  });

  it('restarts after the browser ends a continuous recognition session', () => {
    vi.useFakeTimers();
    class Recognition {
      static instances: Recognition[] = [];
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        Recognition.instances.push(this);
      }
    }
    const controller = createRecognitionController(() => {}, {
      SpeechRecognition: Recognition as never,
    });

    controller.start('bn-BD');
    Recognition.instances[0].onend?.();
    vi.advanceTimersByTime(250);

    expect(Recognition.instances).toHaveLength(2);
    expect(Recognition.instances[1].lang).toBe('bn-BD');
    expect(Recognition.instances[1].start).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('does not restart after an explicit stop', () => {
    vi.useFakeTimers();
    class Recognition {
      static instances: Recognition[] = [];
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        Recognition.instances.push(this);
      }
    }
    const controller = createRecognitionController(() => {}, {
      SpeechRecognition: Recognition as never,
    });

    controller.start('en-US');
    const first = Recognition.instances[0];
    controller.stop();
    first.onend?.();
    vi.advanceTimersByTime(250);

    expect(Recognition.instances).toHaveLength(1);
    expect(first.stop).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('walks the language chain when the browser has no service for that locale', () => {
    vi.useFakeTimers();
    class Recognition {
      static instances: Recognition[] = [];
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        Recognition.instances.push(this);
      }
    }
    const failed = vi.fn();
    const langs: string[] = [];
    const controller = createRecognitionController(
      () => {},
      { SpeechRecognition: Recognition as never },
      failed,
      (lang) => langs.push(lang),
    );

    controller.start(['bn-BD', 'bn-IN', 'en-US']);
    expect(Recognition.instances[0].lang).toBe('bn-BD');
    // Chrome rejects bn-BD outright; the controller must move on instead of going silent
    Recognition.instances[0].onerror?.({ error: 'language-not-supported' });
    vi.advanceTimersByTime(150);
    expect(Recognition.instances).toHaveLength(2);
    expect(Recognition.instances[1].lang).toBe('bn-IN');
    expect(controller.activeLanguage()).toBe('bn-IN');
    expect(langs.at(-1)).toBe('bn-IN');
    expect(failed).not.toHaveBeenCalled();

    Recognition.instances[1].onerror?.({ error: 'language-not-supported' });
    vi.advanceTimersByTime(150);
    expect(Recognition.instances[2].lang).toBe('en-US');
    vi.useRealTimers();
  });

  it('keeps listening through silence and reports an exhausted language chain', () => {
    vi.useFakeTimers();
    class Recognition {
      static instances: Recognition[] = [];
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        Recognition.instances.push(this);
      }
    }
    const failed = vi.fn();
    const controller = createRecognitionController(
      () => {},
      { SpeechRecognition: Recognition as never },
      failed,
    );

    controller.start(['bn-IN']);
    Recognition.instances[0].onerror?.({ error: 'no-speech' });
    vi.advanceTimersByTime(250);
    expect(Recognition.instances).toHaveLength(2);
    expect(failed).not.toHaveBeenCalled();

    Recognition.instances[1].onerror?.({ error: 'language-not-supported' });
    expect(failed).toHaveBeenCalledWith({ code: 'language-not-supported' });
    vi.useRealTimers();
  });

  it('surfaces browser recognition errors', () => {
    class Recognition {
      static last: Recognition | null = null;
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        Recognition.last = this;
      }
    }
    const failed = vi.fn();
    const controller = createRecognitionController(() => {}, {
      SpeechRecognition: Recognition as never,
    }, failed);
    controller.start('en-US');
    Recognition.last?.onerror?.({ error: 'network' });
    expect(failed).toHaveBeenCalledWith({ code: 'network' });
  });
});
