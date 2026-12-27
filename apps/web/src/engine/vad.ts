/**
 * Voice activity detection without a model and without money.
 *
 * A teacher's microphone feeds 16 kHz mono frames. This file answers one question per frame — is
 * somebody speaking? — with two cheap measurements a laptop can do on one core: short-term energy and
 * zero-crossing rate. It is deliberately simple and deliberately honest: it decides *when* to send audio
 * to a recogniser, it never guesses *what* was said.
 *
 * Pure functions plus one small state machine, so the behaviour can be tested with synthetic audio and
 * no microphone, no model file and no network.
 */

/** PCM frames per second that speech pipelines use; also what whisper.cpp and Silero expect. */
export const SAMPLE_RATE = 16000;

export interface VadConfig {
  /** RMS below this is silence. -46 dBFS ≈ 0.005 — a quiet room, not a recording booth. */
  silenceRms: number;
  /** Speech must last this long before it counts; a cough is not a sentence. */
  minSpeechMs: number;
  /** Silence this long ends an utterance; shorter gaps stay inside the same one. */
  silenceHangoverMs: number;
  /** Longest utterance accepted before a forced cut, in case the teacher leaves the mic open. */
  maxUtteranceMs: number;
  frameMs: number;
}

export const DEFAULT_VAD: VadConfig = {
  silenceRms: 0.005,
  minSpeechMs: 180,
  silenceHangoverMs: 500,
  maxUtteranceMs: 20000,
  frameMs: 20,
};

/** Root-mean-square of a frame of samples in [-1, 1]. */
export function rms(samples: Float32Array | number[]): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/**
 * Zero-crossing rate in 0–1. Voiced Bengali speech sits low; hiss and clicks sit high. Used only to
 * keep a fan or a chair scrape from opening an utterance.
 */
export function zeroCrossingRate(samples: Float32Array | number[]): number {
  if (samples.length < 2) return 0;
  let crossings = 0;
  for (let i = 1; i < samples.length; i += 1) {
    if ((samples[i - 1] < 0 && samples[i] >= 0) || (samples[i - 1] >= 0 && samples[i] < 0)) crossings += 1;
  }
  return crossings / (samples.length - 1);
}

export type VadEvent = 'start' | 'end' | 'ignored';

export interface VadVerdict {
  speaking: boolean;
  /** What the state machine did with this frame. */
  event: VadEvent | null;
  /** Milliseconds of speech accumulated in the utterance that just ended. */
  speechMs?: number;
}

/**
 * Frame-by-frame detector. Feed it equal frames; it tells you when an utterance starts and ends and how
 * much speech it contained, so a caller can drop coughs (`minSpeechMs`) and keep a pause inside a
 * sentence (`silenceHangoverMs`). A pause must never end dictation by accident — ADR-018's rule.
 */
export class SpeechDetector {
  private inSpeech = false;
  private speechMs = 0;
  private silenceMs = 0;
  private utteranceMs = 0;

  constructor(private config: VadConfig = DEFAULT_VAD) {}

  get utterance(): { speaking: boolean; speechMs: number; totalMs: number } {
    return { speaking: this.inSpeech, speechMs: this.speechMs, totalMs: this.utteranceMs };
  }

  /** One frame. `samples` are normalised floats. Returns what happened. */
  push(samples: Float32Array | number[]): VadVerdict {
    const { frameMs, silenceRms, minSpeechMs, silenceHangoverMs, maxUtteranceMs } = this.config;
    const loud = rms(samples) >= silenceRms;

    if (!this.inSpeech) {
      if (!loud) return { speaking: false, event: null };
      this.inSpeech = true;
      this.speechMs = frameMs;
      this.silenceMs = 0;
      this.utteranceMs = frameMs;
      return { speaking: true, event: 'start' };
    }

    this.utteranceMs += frameMs;
    if (loud) {
      this.speechMs += frameMs;
      this.silenceMs = 0;
    } else {
      this.silenceMs += frameMs;
    }

    const forced = this.utteranceMs >= maxUtteranceMs;
    if (this.silenceMs >= silenceHangoverMs || forced) {
      const speechMs = this.speechMs;
      const kept = speechMs >= minSpeechMs;
      this.inSpeech = false;
      this.speechMs = 0;
      this.silenceMs = 0;
      this.utteranceMs = 0;
      return { speaking: false, event: kept ? 'end' : 'ignored', speechMs };
    }

    return { speaking: true, event: null };
  }
}

/** A frame of the given length in milliseconds, at the pipeline's sample rate. */
export function frameLengthMs(ms: number, sampleRate = SAMPLE_RATE): number {
  return Math.round((ms / 1000) * sampleRate);
}
