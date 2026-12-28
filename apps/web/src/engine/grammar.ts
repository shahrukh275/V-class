/**
 * Class 9 English/Bangla grammar lookups, deterministic and offline.
 *
 * Only table-backed answers: a synonym, an antonym, the three degrees of an adjective, a সন্ধি
 * split and a সমাস label. A word outside the table is refused, never generated. Sentence-level
 * transformations (voice, narration, essays) are deliberately not attempted.
 */

export type GrammarKind = 'synonym' | 'antonym' | 'degree' | 'sandhi' | 'samas';

export interface GrammarEntry {
  key: string;
  aliases: string[];
  bn: string;
  en: string;
}

export const SYNONYMS: Record<string, string[]> = {
  happy: ['joyful', 'glad', 'cheerful'],
  sad: ['unhappy', 'sorrowful', 'gloomy'],
  big: ['large', 'huge', 'enormous'],
  small: ['little', 'tiny', 'minor'],
  brave: ['courageous', 'bold', 'fearless'],
  wise: ['intelligent', 'sensible', 'prudent'],
  beautiful: ['lovely', 'pretty', 'attractive'],
  quick: ['fast', 'rapid', 'swift'],
  begin: ['start', 'commence'],
  end: ['finish', 'conclude'],
  rich: ['wealthy', 'affluent'],
  poor: ['needy', 'impoverished'],
  strong: ['powerful', 'sturdy'],
  weak: ['feeble', 'frail'],
  important: ['significant', 'vital'],
  difficult: ['hard', 'tough'],
  easy: ['simple', 'effortless'],
  friend: ['companion', 'ally'],
  enemy: ['foe', 'opponent'],
  house: ['home', 'dwelling'],
  road: ['path', 'street'],
  speak: ['talk', 'utter'],
  buy: ['purchase'],
  help: ['assist', 'aid'],
  show: ['display', 'exhibit'],
  answer: ['reply', 'respond'],
};

export const ANTONYMS: Record<string, string> = {
  happy: 'sad',
  big: 'small',
  brave: 'cowardly',
  wise: 'foolish',
  rich: 'poor',
  strong: 'weak',
  day: 'night',
  hot: 'cold',
  good: 'bad',
  love: 'hate',
  win: 'lose',
  open: 'close',
  begin: 'end',
  fast: 'slow',
  light: 'dark',
  young: 'old',
  full: 'empty',
  clean: 'dirty',
  buy: 'sell',
  give: 'take',
  true: 'false',
  high: 'low',
  long: 'short',
  near: 'far',
};

/** positive -> [comparative, superlative] */
export const DEGREES: Record<string, [string, string]> = {
  good: ['better', 'best'],
  bad: ['worse', 'worst'],
  big: ['bigger', 'biggest'],
  small: ['smaller', 'smallest'],
  happy: ['happier', 'happiest'],
  beautiful: ['more beautiful', 'most beautiful'],
  difficult: ['more difficult', 'most difficult'],
  easy: ['easier', 'easiest'],
  hot: ['hotter', 'hottest'],
  cold: ['colder', 'coldest'],
  fast: ['faster', 'fastest'],
  slow: ['slower', 'slowest'],
  strong: ['stronger', 'strongest'],
  weak: ['weaker', 'weakest'],
  tall: ['taller', 'tallest'],
  short: ['shorter', 'shortest'],
  wise: ['wiser', 'wisest'],
  brave: ['braver', 'bravest'],
  rich: ['richer', 'richest'],
  poor: ['poorer', 'poorest'],
  many: ['more', 'most'],
  little: ['less', 'least'],
};

export const SANDHI: Record<string, { parts: string[]; rule: string }> = {
  বিদ্যালয়: { parts: ['বিদ্যা', 'আলয়'], rule: 'আ + আ = আ' },
  সূর্যোদয়: { parts: ['সূর্য', 'উদয়'], rule: 'অ + উ = ও' },
  নরোত্তম: { parts: ['নর', 'উত্তম'], rule: 'অ + উ = ও' },
  মহোৎসব: { parts: ['মহা', 'উৎসব'], rule: 'আ + উ = ও' },
  দেবালয়: { parts: ['দেব', 'আলয়'], rule: 'অ + আ = আ' },
  হিমালয়: { parts: ['হিম', 'আলয়'], rule: 'অ + আ = আ' },
  পরীক্ষা: { parts: ['পরি', 'ইক্ষা'], rule: 'ই + ই = ঈ' },
  নিরাশা: { parts: ['নিঃ', 'আশা'], rule: 'বিসর্গ + আ = আ' },
};

export const SAMAS: Record<string, { expansion: string; type: string }> = {
  রাজপুত্র: { expansion: 'রাজার পুত্র', type: 'তৎপুরুষ (ষষ্ঠী)' },
  মহারাজ: { expansion: 'মহান রাজা', type: 'কর্মধারয়' },
  নীলপদ্ম: { expansion: 'নীল যে পদ্ম', type: 'কর্মধারয়' },
  চৌরাস্তা: { expansion: 'চার রাস্তার সমাহার', type: 'দ্বিগু' },
  দশানন: { expansion: 'দশ আনন যার', type: 'বহুব্রীহি' },
  চন্দ্রমুখী: { expansion: 'চন্দ্রের ন্যায় মুখ যার', type: 'বহুব্রীহি' },
  'মা-বাবা': { expansion: 'মা ও বাবা', type: 'দ্বন্দ্ব' },
  'ভাই-বোন': { expansion: 'ভাই ও বোন', type: 'দ্বন্দ্ব' },
  প্রতিদিন: { expansion: 'প্রতি দিন', type: 'অব্যয়ীভাব' },
  সিংহাসন: { expansion: 'সিংহের আসন', type: 'তৎপুরুষ (ষষ্ঠী)' },
};

const KINDS = new Set<GrammarKind>(['synonym', 'antonym', 'degree', 'sandhi', 'samas']);

function body(kind: GrammarKind, word: string): string | null {
  switch (kind) {
    case 'synonym': {
      const list = SYNONYMS[word.toLowerCase()];
      return list ? list.join(', ') : null;
    }
    case 'antonym':
      return ANTONYMS[word.toLowerCase()] ?? null;
    case 'degree': {
      const forms = DEGREES[word.toLowerCase()];
      if (!forms) return null;
      return `positive ${word.toLowerCase()}, comparative ${forms[0]}, superlative ${forms[1]}`;
    }
    case 'sandhi': {
      const split = SANDHI[word];
      return split ? `${split.parts.join(' + ')} (${split.rule})` : null;
    }
    case 'samas': {
      const compound = SAMAS[word];
      return compound ? `${compound.expansion} — ${compound.type}` : null;
    }
    default:
      return null;
  }
}

const KEYS: Record<GrammarKind, (word: string) => string> = {
  synonym: (w) => `synonym of ${w}`,
  antonym: (w) => `antonym of ${w}`,
  degree: (w) => `degree of ${w}`,
  sandhi: (w) => `সন্ধি: ${w}`,
  samas: (w) => `সমাস: ${w}`,
};

/** `synonym:happy`, `degree:good`, `sandhi:বিদ্যালয়`, `samas:রাজপুত্র` -> a board-ready note. */
export function grammarLookup(term: string): GrammarEntry | null {
  const match = /^([a-z]+):(.+)$/.exec(term.trim());
  if (!match) return null;
  const kind = match[1] as GrammarKind;
  if (!KINDS.has(kind)) return null;
  const word = match[2].trim();
  if (!word) return null;
  const text = body(kind, word);
  if (!text) return null;
  return { key: KEYS[kind](word), aliases: [], bn: `${text}।`, en: `${text}.` };
}
