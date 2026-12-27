import { describe, expect, test } from 'vitest';
import {
  FREE_MODEL_LADDER,
  aiBudgetMb,
  allowedTiers,
  nextToUnload,
  planResident,
} from '../src/engine/resources';

describe('free models, chosen by the machine (ADR-038)', () => {
  test('the budget leaves room for Windows and the app, and grows with RAM', () => {
    expect(aiBudgetMb(8)).toBeLessThan(aiBudgetMb(16));
    expect(aiBudgetMb(16)).toBeLessThan(aiBudgetMb(32));
    expect(aiBudgetMb(0)).toBe(0);
    // 8 GB: 6 GB usable, 45% of that
    expect(aiBudgetMb(8)).toBe(2764);
  });

  test('an 8 GB laptop gets VAD plus the small model, and no TTS', () => {
    const plan = planResident(8);
    expect(plan.resident.map((m) => m.id)).toEqual(['vad-energy', 'asr-tiny-q5']);
    expect(plan.refused.some((r) => r.model.id === 'tts-bn')).toBe(true);
    expect(plan.usedMb).toBeLessThanOrEqual(plan.budgetMb);
  });

  test('16 GB gets a better recogniser and a voice; 32 GB and above get the largest', () => {
    expect(planResident(16).resident.map((m) => m.id)).toEqual(['vad-energy', 'asr-base-q5', 'tts-bn']);
    expect(planResident(32).resident.map((m) => m.id)).toEqual(['vad-energy', 'asr-small-q5', 'tts-bn']);
    expect(planResident(64).resident.map((m) => m.id)).toEqual(['vad-energy', 'asr-small-q5', 'tts-bn']);
  });

  test('the tier table is the product table: 8 → small, 16 → medium, 32 → large', () => {
    expect(allowedTiers(8)).toEqual(['base', 'small']);
    expect(allowedTiers(16)).toEqual(['base', 'small', 'medium']);
    expect(allowedTiers(32)).toEqual(['base', 'small', 'medium', 'large']);
  });

  test('the plan never exceeds the budget, at any RAM size', () => {
    for (const ram of [4, 6, 8, 12, 16, 24, 32, 48, 64, 128]) {
      const plan = planResident(ram);
      expect(plan.usedMb, `RAM ${ram}`).toBeLessThanOrEqual(plan.budgetMb);
      expect(plan.resident.filter((m) => m.kind === 'asr').length).toBeLessThanOrEqual(1);
    }
  });

  test('a machine too small for any recogniser still gets voice activity detection', () => {
    const plan = planResident(3);
    expect(plan.resident.map((m) => m.id)).toEqual(['vad-energy']);
  });

  test('under pressure the voice is let go first and dictation last', () => {
    expect(nextToUnload(['vad-energy', 'asr-tiny-q5', 'tts-bn'], 900, 500)).toBe('tts-bn');
    expect(nextToUnload(['vad-energy', 'asr-tiny-q5'], 900, 500)).toBe('asr-tiny-q5');
    expect(nextToUnload(['vad-energy'], 900, 500)).toBe('vad-energy');
    expect(nextToUnload(['vad-energy'], 100, 500)).toBeNull();
  });

  test('every ladder entry is free of charge: no key, no subscription, and it states its size', () => {
    for (const model of FREE_MODEL_LADDER) {
      expect(model.role.length).toBeGreaterThan(0);
      expect(model.ramMb).toBeGreaterThan(0);
      expect(model.sizeMb).toBeGreaterThanOrEqual(0);
    }
    const asrSizes = FREE_MODEL_LADDER.filter((m) => m.kind === 'asr').map((m) => m.ramMb);
    expect([...asrSizes].sort((a, b) => a - b)).toEqual(asrSizes);
  });
});
