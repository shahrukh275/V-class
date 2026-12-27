import { describe, expect, test } from 'vitest';
import {
  MODEL_CANDIDATES,
  bengaliLabel,
  licenceLabel,
  recommendModels,
} from '../src/models';

describe('what this computer could carry (ADR-032)', () => {
  test('an 8 GB laptop is offered only the smallest models and told why', () => {
    const r = recommendModels(8);
    const ids = r.fits.map((m) => m.id);
    expect(ids).toContain('silero-vad');
    expect(ids).toContain('whisper-tiny');
    expect(ids).not.toContain('whisper-small');
    expect(ids).not.toContain('llm-small');
    expect(r.tooLarge.map((m) => m.id)).toContain('llm-small');
    expect(r.summary).toContain('8 GB');
    expect(r.summary).toContain('None is installed');
  });

  test('16 GB opens the middle of the range, 32 GB the top', () => {
    const mid = recommendModels(16).fits.map((m) => m.id);
    expect(mid).toContain('whisper-small');
    expect(mid).not.toContain('llm-small');

    const big = recommendModels(32).fits.map((m) => m.id);
    expect(big).toContain('whisper-small');
    expect(big).toContain('llm-small');
  });

  test('a model whose licence forbids a paid classroom is never offered, however much memory there is', () => {
    for (const ram of [8, 16, 32, 64]) {
      const r = recommendModels(ram);
      expect(r.fits.map((m) => m.id)).not.toContain('mms-tts-ben');
      const blocked = [...r.blockedByLicence, ...r.tooLarge].map((m) => m.id);
      expect(blocked).toContain('mms-tts-ben');
    }
    expect(recommendModels(64).blockedByLicence.map((m) => m.id)).toContain('mms-tts-ben');
  });

  test('a machine that did not report its memory gets a recommendation of nothing, not a guess', () => {
    const r = recommendModels(0);
    expect(r.fits).toEqual([]);
    expect(r.summary).toMatch(/did not report/);
  });

  test('every candidate is uninstalled and every figure is an estimate, not a measurement', () => {
    expect(MODEL_CANDIDATES.length).toBeGreaterThan(0);
    for (const model of MODEL_CANDIDATES) {
      expect(model.installed, `${model.id} must not claim to be installed`).toBe(false);
      expect(model.ramMb).toBeGreaterThan(0);
      expect(model.sizeMb).toBeGreaterThan(0);
      expect(model.licenceNote.length).toBeGreaterThan(0);
    }
  });

  test('no model is described as good at Bengali, because none was measured here', () => {
    const claims = MODEL_CANDIDATES.map((m) => m.bengali);
    expect(claims).not.toContain('good');
    expect(bengaliLabel('unknown')).toContain('মাপা হয়নি');
    expect(licenceLabel('non-commercial')).toBe('non-commercial');
    expect(licenceLabel('verify')).toBe('verify first');
  });
});
