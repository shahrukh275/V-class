/**
 * The check the desktop shell runs before it opens a window.
 *
 * Two questions only, and both are answerable without an internet connection:
 *   1. Can this machine actually store a lesson? (the data folder is writable, and there is room left)
 *   2. Which optional engines are absent, so the teacher is told once rather than discovering it mid-class?
 *
 * The classroom itself is pure JavaScript, so nothing here may block for a missing maths or speech
 * model: those are optional engines, and the app is designed to teach without them.
 */

export const MIN_FREE_GB = 1;

/** Items the teacher sees, in the order they matter. `tone` decides how loudly it is shown. */
export const ITEMS = [
  {
    id: 'data',
    tone: 'blocker',
    bn: 'ক্লাস রাখার ফোল্ডার',
    en: 'lesson folder',
  },
  {
    id: 'disk',
    tone: 'blocker',
    bn: 'খালি জায়গা',
    en: 'free disk space',
  },
  {
    id: 'maths',
    tone: 'optional',
    bn: 'প্রতীকী গণিত (SymPy)',
    en: 'symbolic maths (SymPy)',
  },
  {
    id: 'speech',
    tone: 'optional',
    bn: 'কণ্ঠ মডেল',
    en: 'speech model',
  },
];

/**
 * Pure: turn probe results into a verdict. `null` means "not measured", which is never a blocker —
 * a check that could not run must not stop a teacher from opening the classroom.
 */
export function assessReadiness({ dataWritable = true, freeDiskGB = null, mathsPython = false, speechModel = false } = {}) {
  const items = [];

  items.push({
    id: 'data',
    ok: Boolean(dataWritable),
    detail: dataWritable
      ? 'lessons can be saved'
      : 'the lesson folder could not be written — check permissions or free space',
  });

  const diskOk = freeDiskGB === null || freeDiskGB >= MIN_FREE_GB;
  items.push({
    id: 'disk',
    ok: diskOk,
    detail:
      freeDiskGB === null
        ? 'not measured'
        : diskOk
          ? `${freeDiskGB.toFixed(1)} GB free`
          : `only ${freeDiskGB.toFixed(1)} GB free; V-Class needs about ${MIN_FREE_GB} GB to save lessons`,
  });

  items.push({
    id: 'maths',
    ok: Boolean(mathsPython),
    detail: mathsPython
      ? 'symbolic engine present'
      : 'not installed — the board, arithmetic and graphs still work; factorise/solve steps need the maths add-on',
  });

  items.push({
    id: 'speech',
    ok: Boolean(speechModel),
    detail: speechModel
      ? 'speech model present'
      : 'not installed — typing and the keyboard work; the browser speech engine needs internet',
  });

  const tone = new Map(ITEMS.map((item) => [item.id, item.tone]));
  const blockers = items.filter((item) => !item.ok && tone.get(item.id) === 'blocker');
  const optional = items.filter((item) => !item.ok && tone.get(item.id) === 'optional');
  return { ok: blockers.length === 0, items, blockers, optional };
}

/** The dialog text for a failed check: what is wrong, and what the teacher can do about it. */
export function blockerText(assessment) {
  const lines = [
    'V-Class cannot save your classes on this computer yet.',
    '',
    ...assessment.blockers.map((item) => `· ${item.detail}`),
    '',
    'Free some space or choose a folder you can write to, then open V-Class again.',
    'Nothing has been changed or deleted.',
  ];
  return lines.join('\n');
}

/** Shown once, on the first run, so the teacher knows where their work lives before they need to. */
export function firstRunText(dataDir) {
  return [
    'Your classes and board history are saved in this folder:',
    '',
    dataDir,
    '',
    'Copy that folder to a pen drive to back it up. V-Class never sends it anywhere.',
    '',
    'Optional engines (symbolic maths, offline speech) can be added later; the classroom works without them.',
  ].join('\n');
}
