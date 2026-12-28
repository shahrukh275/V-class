import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { parseUtterance, type ParseContext } from '../src/engine/intent';
import { lookupDefinition } from '../src/engine/science';

const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  writingState: 'IDLE',
  lang: 'bn',
  hasBoardContent: false,
  lastEquation: null,
  hasSelection: false,
  ...over,
});

const first = (text: string) => parseUtterance(text, ctx()).actions[0];
const inputOf = (text: string) => (first(text) as { input?: string } | undefined)?.input ?? '';

describe('English voice change', () => {
  it('change the voice: He writes a letter.', () => {
    expect(first('change the voice: He writes a letter.')).toMatchObject({ kind: 'SCIENCE', op: 'define' });
    expect(lookupDefinition(inputOf('change the voice: He writes a letter.'))?.en).toContain(
      'A letter is written by him.',
    );
  });

  it('change the voice of Open the door.', () => {
    expect(lookupDefinition(inputOf('change the voice of Open the door.'))?.en).toContain(
      'Let the door be opened.',
    );
  });
});

describe('English narration change', () => {
  it('change the narration: He said, "I am happy."', () => {
    expect(lookupDefinition(inputOf('change the narration: He said, "I am happy."'))?.en).toContain(
      'He said that he was happy.',
    );
  });

  it('a question keeps its question form', () => {
    expect(lookupDefinition(inputOf('change the narration: He said, "Do you like tea?"'))?.en).toContain(
      'He asked if I liked tea.',
    );
  });
});

describe('Bangla বাচ্য and উক্তি', () => {
  it('আমি ভাত খাই। এর বাচ্য পরিবর্তন', () => {
    expect(first('আমি ভাত খাই। এর বাচ্য পরিবর্তন')).toMatchObject({ kind: 'SCIENCE', op: 'define' });
    expect(lookupDefinition(inputOf('আমি ভাত খাই। এর বাচ্য পরিবর্তন'))?.bn).toContain(
      'আমার দ্বারা ভাত খাওয়া হয়।',
    );
  });

  it('সে বলল, "আমি ভালো আছি।" এর উক্তি পরিবর্তন', () => {
    expect(lookupDefinition(inputOf('সে বলল, "আমি ভালো আছি।" এর উক্তি পরিবর্তন'))?.bn).toContain(
      'সে বলল যে সে ভালো আছে।',
    );
  });

  it('mixed: an English sentence with a Bangla narration command', () => {
    expect(lookupDefinition(inputOf('He said, "I am happy." এর narration পরিবর্তন'))?.en).toContain(
      'He said that he was happy.',
    );
  });
});

describe('transformations refuse what the table does not own', () => {
  it('an unseen sentence is not transformed', () => {
    expect(lookupDefinition('voice:The cat sat on the mat.')).toBeNull();
    expect(first('change the voice: The cat sat on the mat.')?.kind).not.toBe('SCIENCE');
  });

  it('a definition of voice is not stolen by the transformer', () => {
    expect(first('voice কী')).toMatchObject({ kind: 'SCIENCE', op: 'define', input: 'voice' });
  });
});

describe('transformations reach the board', () => {
  it('writes the passive sentence', () => {
    const c = new Classroom();
    const { results } = c.say('change the voice: He writes a letter.');
    expect(results[0].ok).toBe(true);
    expect(c.board.live().some((o) => o.text?.includes('A letter is written by him.'))).toBe(true);
  });
});
