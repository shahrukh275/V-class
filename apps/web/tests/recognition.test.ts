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
      results: [[{ transcript: 'দুই এক্স সমান দশ', confidence: 0.91 }]],
    });
    expect(received).toHaveBeenCalledWith({
      transcript: 'দুই এক্স সমান দশ',
      confidence: 0.91,
      isFinal: true,
    });

    controller.stop();
    expect(Recognition.last?.stop).toHaveBeenCalledOnce();
  });
});
