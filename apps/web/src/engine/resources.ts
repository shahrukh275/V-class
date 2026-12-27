/**
 * Which free models may be resident at once on this computer.
 *
 * Every entry here is free of charge — no API key, no subscription, no paid service — and is listed with
 * the memory it needs, because the machine, not the wish, decides what runs. The plan is deliberately
 * conservative: Windows and Chromium are already on the machine, so the AI budget is a fraction of RAM,
 * and a model that does not fit is not offered.
 *
 * Pure arithmetic plus one ordered policy, so the behaviour is testable without a model file or a
 * microphone.
 */

export interface FreeModel {
  id: string;
  kind: 'vad' | 'asr' | 'tts';
  /** Which hardware tier a model is meant for, following the product's own 8/16/32 GB table. */
  tier: 'base' | 'small' | 'medium' | 'large';
  /** Memory the runtime needs while loaded, in MB. Estimate from published numbers. */
  ramMb: number;
  /** Download size in MB. */
  sizeMb: number;
  /** What a teacher loses if this one is not loaded. */
  role: string;
}

/** The ladder, smallest first. Adding a bigger entry must never remove a smaller one. */
export const FREE_MODEL_LADDER: FreeModel[] = [
  { id: 'vad-energy', kind: 'vad', tier: 'base', ramMb: 8, sizeMb: 0, role: 'মাইকে কথা শোনা · detects speech frames' },
  { id: 'asr-tiny-q5', kind: 'asr', tier: 'small', ramMb: 260, sizeMb: 75, role: 'বাংলা+ইংরেজি ছোট মডেল · small bilingual ASR' },
  { id: 'asr-base-q5', kind: 'asr', tier: 'medium', ramMb: 480, sizeMb: 145, role: 'ভালো বাংলা · better Bengali ASR' },
  { id: 'asr-small-q5', kind: 'asr', tier: 'large', ramMb: 900, sizeMb: 470, role: 'সেরা বাংলা · best bundled accuracy' },
  { id: 'tts-bn', kind: 'tts', tier: 'medium', ramMb: 380, sizeMb: 65, role: 'শিক্ষকের কণ্ঠ · speaks Bengali and English' },
];

/** Windows and the app need their own room; the AI budget is what is left, shared. */
export const SYSTEM_RESERVE_GB = 2;
export const AI_SHARE = 0.45;

export interface ResidentPlan {
  /** What may be loaded together, smallest first. */
  resident: FreeModel[];
  /** What was refused, with the reason in the teacher's terms. */
  refused: { model: FreeModel; reason: string }[];
  budgetMb: number;
  usedMb: number;
}

export function aiBudgetMb(ramGB: number): number {
  const usable = Math.max(0, ramGB - SYSTEM_RESERVE_GB) * 1024;
  return Math.floor(usable * AI_SHARE);
}

/**
 * The tiers a machine may use, from the product's own table: 8 GB runs the small model, 16 GB a medium
 * one, 32 GB and above the large one. Below 6 GB nothing but voice detection is promised — a promise a
 * small laptop could not keep is worse than a smaller promise kept.
 */
export function allowedTiers(ramGB: number): FreeModel['tier'][] {
  if (ramGB < 6) return ['base'];
  if (ramGB < 12) return ['base', 'small'];
  if (ramGB < 24) return ['base', 'small', 'medium'];
  return ['base', 'small', 'medium', 'large'];
}

/**
 * Pick the best free combination that fits, inside both the tier table and the memory budget. Rules, in order: VAD always; the largest ASR that fits; TTS
 * only if there is still room for it *and* for the ASR to run at the same time, because a teacher who
 * cannot be heard is worse off than a teacher who cannot speak.
 */
export function planResident(ramGB: number): ResidentPlan {
  const budgetMb = aiBudgetMb(ramGB);
  const resident: FreeModel[] = [];
  const refused: ResidentPlan['refused'] = [];
  let used = 0;

  const vad = FREE_MODEL_LADDER.find((m) => m.kind === 'vad')!;
  resident.push(vad);
  used += vad.ramMb;

  const tiers = allowedTiers(ramGB);
  const asrs = FREE_MODEL_LADDER.filter((m) => m.kind === 'asr');
  const fittingAsr = asrs.filter((m) => tiers.includes(m.tier) && used + m.ramMb <= budgetMb);
  const chosenAsr = fittingAsr[fittingAsr.length - 1];
  if (chosenAsr) {
    resident.push(chosenAsr);
    used += chosenAsr.ramMb;
  }
  for (const asr of asrs) {
    if (asr !== chosenAsr) {
      refused.push({
        model: asr,
        reason: tiers.includes(asr.tier)
          ? `needs ${asr.ramMb} MB, this computer allows ${budgetMb} MB for models`
          : `needs ${asr.tier} tier, this computer runs up to ${tiers[tiers.length - 1]}`,
      });
    }
  }

  const tts = FREE_MODEL_LADDER.find((m) => m.kind === 'tts')!;
  if (tiers.includes(tts.tier) && used + tts.ramMb <= budgetMb) {
    resident.push(tts);
    used += tts.ramMb;
  } else {
    refused.push({
      model: tts,
      reason: `needs ${tts.ramMb} MB on top of ${used} MB already planned`,
    });
  }

  return { resident, refused, budgetMb, usedMb: used };
}

/**
 * Under memory pressure the order to let go of models. Speech in is kept longest: losing the board's
 * colour costs a click, losing dictation costs the lesson.
 */
export const UNLOAD_ORDER = ['tts-bn', 'asr-small-q5', 'asr-base-q5', 'asr-tiny-q5', 'vad-energy'];

/** The next model to unload when the AI side is over budget, or null when it is not. */
export function nextToUnload(residentIds: string[], usedMb: number, budgetMb: number): string | null {
  if (usedMb <= budgetMb) return null;
  const byOrder = UNLOAD_ORDER.find((id) => residentIds.includes(id));
  if (byOrder) return byOrder;
  return residentIds[0] ?? null;
}
