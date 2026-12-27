import { SpeechDetector, type VadVerdict } from './vad';

/**
 * The listening loop, with the microphone replaced by an injected reader.
 *
 * A classroom laptop has one microphone and no model; this class turns frames into the three facts the UI
 * can honestly show — how loud the room is, whether the teacher is speaking, and how many utterances were
 * heard. Transcription is somebody else's job (and has nobody to do it yet), so this file never pretends
 * to know words.
 */

export interface FrameSource {
  /** Reads the next block of samples, or null when the stream has ended. */
  read(): Float32Array | null;
}

export interface ListenState {
  running: boolean;
  level: number;
  speaking: boolean;
  utterances: number;
  lastSpeechMs: number;
}

export const EMPTY_LISTEN: ListenState = {
  running: false,
  level: 0,
  speaking: false,
  utterances: 0,
  lastSpeechMs: 0,
};

export class Listener {
  private state: ListenState = { ...EMPTY_LISTEN };
  private readonly detector: SpeechDetector;

  constructor(
    private readonly source: FrameSource,
    private readonly onChange: (state: ListenState) => void = () => {},
    detector?: SpeechDetector,
  ) {
    this.detector = detector ?? new SpeechDetector();
  }

  get snapshot(): ListenState {
    return this.state;
  }

  start() {
    this.state = { ...this.state, running: true };
    this.onChange(this.state);
  }

  stop() {
    this.state = { ...this.state, running: false, speaking: false, level: 0 };
    this.onChange(this.state);
  }

  /** Pull one frame and update the picture. Returns the detector's verdict for callers that care. */
  tick(): VadVerdict | null {
    if (!this.state.running) return null;
    const frame = this.source.read();
    if (!frame) {
      this.stop();
      return null;
    }
    const verdict = this.detector.push(frame);
    let utterances = this.state.utterances;
    let lastSpeechMs = this.state.lastSpeechMs;
    if (verdict.event === 'end') {
      utterances += 1;
      lastSpeechMs = verdict.speechMs ?? 0;
    }
    this.state = {
      ...this.state,
      level: levelOf(frame),
      speaking: verdict.speaking,
      utterances,
      lastSpeechMs,
    };
    this.onChange(this.state);
    return verdict;
  }

  /** Pull frames until the source ends or `limit` frames have been read. */
  drain(limit = 10_000): ListenState {
    for (let i = 0; i < limit; i += 1) {
      if (this.tick() === null) break;
    }
    return this.state;
  }
}

/** A 0–1 level for a meter, from the same RMS the detector uses: -60 dBFS to 0 dBFS. */
export function levelOf(samples: Float32Array | number[]): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / samples.length);
  if (rms <= 0.001) return 0;
  const db = 20 * Math.log10(rms);
  return Math.max(0, Math.min(1, (db + 60) / 60));
}
