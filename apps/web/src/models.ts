/**
 * What speech and AI models could run on a teacher's computer — and what would stop them.
 *
 * Nothing here is downloaded, and nothing is installed: this build ships no model packs. The table
 * exists so a teacher (and this project) can see the truth before promising anything: how much memory a
 * model needs, whether its licence allows a commercial classroom, and whether it is any good at Bengali.
 *
 * Sizes and memory figures are estimates from published model cards, marked as such. Licences are
 * recorded only where they were read; `verify` means exactly that.
 */

export type ModelKind = 'vad' | 'asr' | 'tts' | 'llm';
export type BengaliQuality = 'none' | 'weak' | 'moderate' | 'good' | 'unknown';
export type LicenceStatus = 'permissive' | 'non-commercial' | 'verify';

export interface ModelCandidate {
  id: string;
  name: string;
  kind: ModelKind;
  /** Rough download size in MB, from the publisher's own numbers. */
  sizeMb: number;
  /** Rough memory needed to run it, not to download it. Estimate, not a measurement. */
  ramMb: number;
  bengali: BengaliQuality;
  licence: LicenceStatus;
  licenceNote: string;
  /** What it would be used for, in the teacher's terms. */
  purpose: string;
  /** False for everything in this build: no pack is bundled and no download is offered. */
  installed: boolean;
}

/**
 * The candidates worth evaluating. A model appears here only if it exists and its licence was looked
 * at; `licence: 'verify'` means the licence text still has to be read before any redistribution.
 */
export const MODEL_CANDIDATES: ModelCandidate[] = [
  {
    id: 'silero-vad',
    name: 'Silero VAD',
    kind: 'vad',
    sizeMb: 2,
    ramMb: 64,
    bengali: 'none',
    licence: 'permissive',
    licenceNote: 'MIT',
    purpose: 'Stops the microphone feeding silence and noise into recognition.',
    installed: false,
  },
  {
    id: 'whisper-tiny',
    name: 'Whisper tiny (multilingual)',
    kind: 'asr',
    sizeMb: 75,
    ramMb: 600,
    bengali: 'weak',
    licence: 'permissive',
    licenceNote: 'MIT (whisper.cpp)',
    purpose: 'Cheapest speech recognition; usable English, weak Bengali.',
    installed: false,
  },
  {
    id: 'whisper-small',
    name: 'Whisper small (multilingual)',
    kind: 'asr',
    sizeMb: 500,
    ramMb: 1600,
    bengali: 'moderate',
    licence: 'permissive',
    licenceNote: 'MIT (whisper.cpp)',
    purpose: 'Better Bengali than tiny, still slow on a 2-core laptop.',
    installed: false,
  },
  {
    id: 'sherpa-bn',
    name: 'Sherpa-ONNX Bengali transducer',
    kind: 'asr',
    sizeMb: 300,
    ramMb: 1200,
    bengali: 'unknown',
    licence: 'verify',
    licenceNote: 'Apache-2.0 for the runtime; each model card must be read',
    purpose: 'Candidates built for Indic speech; Bengali accuracy unmeasured here.',
    installed: false,
  },
  {
    id: 'mms-tts-ben',
    name: 'MMS TTS (Bengali)',
    kind: 'tts',
    sizeMb: 150,
    ramMb: 800,
    bengali: 'moderate',
    licence: 'non-commercial',
    licenceNote: 'CC-BY-NC 4.0 — cannot be shipped for paid classrooms',
    purpose: 'Gives the virtual teacher a voice; the licence blocks commercial use.',
    installed: false,
  },
  {
    id: 'llm-small',
    name: 'Small local LLM (4-bit, ~1–3B)',
    kind: 'llm',
    sizeMb: 1500,
    ramMb: 3500,
    bengali: 'unknown',
    licence: 'verify',
    licenceNote: 'depends on the weights chosen',
    purpose: 'Drafts explanations and questions; never trusted for arithmetic or for actions.',
    installed: false,
  },
];

export interface Recommendation {
  /** Models that fit the machine and may be offered. */
  fits: ModelCandidate[];
  /** Models that fit the memory but whose licence forbids this use. */
  blockedByLicence: ModelCandidate[];
  /** Models that would not fit and would slow the classroom down. */
  tooLarge: ModelCandidate[];
  /** One sentence a teacher can read: what this machine can carry. */
  summary: string;
}

/**
 * A model must leave room for the classroom itself: the board, the window and the database are the
 * job, and a model that eats the machine makes the class worse, not better. So Windows and the
 * classroom keep 3 GB, and a model may use at most a quarter of what is left. On 8 GB that is 1.25 GB:
 * enough for the cheap recognisers, not for Whisper small, which a 2-core laptop cannot keep up with
 * anyway. The rule is arithmetic, not a measurement.
 */
export function recommendModels(ramGB: number, candidates: ModelCandidate[] = MODEL_CANDIDATES): Recommendation {
  const budgetMb = Math.max(0, ramGB * 1024 - 3072) / 4;
  const fits: ModelCandidate[] = [];
  const blockedByLicence: ModelCandidate[] = [];
  const tooLarge: ModelCandidate[] = [];

  for (const model of candidates) {
    if (model.ramMb > budgetMb) {
      tooLarge.push(model);
    } else if (model.licence === 'non-commercial') {
      blockedByLicence.push(model);
    } else {
      fits.push(model);
    }
  }

  const summary = !ramGB
    ? 'This computer did not report its memory, so nothing is recommended.'
    : fits.length === 0
      ? `${ramGB} GB is not enough for any model here; the classroom itself still runs.`
      : `${ramGB} GB fits ${fits.length} of ${candidates.length} candidate models. None is installed yet.`;

  return { fits, blockedByLicence, tooLarge, summary };
}

/** How a teacher should read the Bengali column: honest, and never "excellent". */
export function bengaliLabel(quality: BengaliQuality): string {
  switch (quality) {
    case 'good':
      return 'ভালো / good';
    case 'moderate':
      return 'মাঝারি / moderate';
    case 'weak':
      return 'দুর্বল / weak';
    case 'none':
      return 'প্রযোজ্য নয় / not speech';
    default:
      return 'মাপা হয়নি / unmeasured';
  }
}

export function licenceLabel(licence: LicenceStatus): string {
  switch (licence) {
    case 'permissive':
      return 'permissive';
    case 'non-commercial':
      return 'non-commercial';
    default:
      return 'verify first';
  }
}

/** The sentence under the table: this build ships no packs, so nothing can be installed yet. */
export const NO_PACKS_YET =
  'কোনো মডেল এই বিল্ডে দেওয়া নেই · no model pack ships in this build, and nothing is downloaded automatically';
