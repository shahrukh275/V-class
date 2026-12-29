/**
 * The virtual teacher's appearance.
 *
 * Every value is a plain colour or a shape name, so the whole look system costs no asset, no download
 * and no licence: the 2D figure and the 3D rig paint themselves from these fields (ADR-061). Nothing
 * here is a likeness of a real person, and no photo or face model is involved.
 */
export type HairStyle = 'short' | 'long' | 'bun';

export interface TeacherLook {
  id: string;
  /** face and hands */
  skin: string;
  /** ears, nose bridge, shadowed skin */
  skinShade: string;
  hair: string;
  hairStyle: HairStyle;
  /** the jacket/kurta the teacher wears */
  coat: string;
  coatShade: string;
  /** collar and shirt front */
  shirt: string;
  tie: string;
  trousers: string;
  shoes: string;
  glasses: boolean;
  bn: string;
  en: string;
}

export const LOOKS: TeacherLook[] = [
  {
    id: 'classic',
    skin: '#e8b48c',
    skinShade: '#dda277',
    hair: '#20262e',
    hairStyle: 'short',
    coat: '#2f6f8f',
    coatShade: '#1f4f66',
    shirt: '#f4f7fa',
    tie: '#1f4f66',
    trousers: '#243b53',
    shoes: '#12212f',
    glasses: false,
    bn: 'ক্লাসিক',
    en: 'Classic',
  },
  {
    id: 'navy',
    skin: '#c98b62',
    skinShade: '#b97a51',
    hair: '#1a1f26',
    hairStyle: 'short',
    coat: '#25355c',
    coatShade: '#1a2544',
    shirt: '#fbfdff',
    tie: '#b23a48',
    trousers: '#1c2740',
    shoes: '#0f1622',
    glasses: true,
    bn: 'নেভি স্যুট',
    en: 'Navy suit',
  },
  {
    id: 'maroon',
    skin: '#e3ab80',
    skinShade: '#d09769',
    hair: '#2a1f1b',
    hairStyle: 'long',
    coat: '#7b2f3b',
    coatShade: '#5c2029',
    shirt: '#f7f1e8',
    tie: '#c9a227',
    trousers: '#3a2530',
    shoes: '#181114',
    glasses: false,
    bn: 'মেরুন',
    en: 'Maroon',
  },
  {
    id: 'teal',
    skin: '#f0c39c',
    skinShade: '#dfae85',
    hair: '#3d2b1f',
    hairStyle: 'bun',
    coat: '#1f6f63',
    coatShade: '#155048',
    shirt: '#eef6f2',
    tie: '#0f3b36',
    trousers: '#233b3a',
    shoes: '#101c1b',
    glasses: true,
    bn: 'টিল',
    en: 'Teal',
  },
  {
    id: 'charcoal',
    skin: '#8d5a3b',
    skinShade: '#7a4a2e',
    hair: '#121417',
    hairStyle: 'short',
    coat: '#3a3f4a',
    coatShade: '#2a2e36',
    shirt: '#f2f4f7',
    tie: '#e0b64a',
    trousers: '#262a31',
    shoes: '#12151a',
    glasses: false,
    bn: 'চারকোল',
    en: 'Charcoal',
  },
];

export function lookById(id: string | undefined | null): TeacherLook {
  return LOOKS.find((l) => l.id === id) ?? LOOKS[0];
}

/** The next look in the book; a look that is not in the book restarts at the first one. */
export function nextLook(id: string | undefined | null): TeacherLook {
  const at = LOOKS.findIndex((l) => l.id === id);
  return LOOKS[(at + 1) % LOOKS.length];
}
