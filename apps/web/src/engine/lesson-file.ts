import type { ClassroomSnapshot } from './types';

/**
 * A lesson as one file the teacher owns. The store API keeps classes on the school server; the copy
 * packed inside the APK has no server at all, so a teacher there needs a way to keep a lesson — this is
 * it: a single JSON file saved to the device and opened later on any machine.
 */
export interface LessonFile {
  format: 'vclass-lesson';
  version: 1;
  savedAt: string;
  title: string;
  snapshot: ClassroomSnapshot;
  tape?: unknown[];
}

export const LESSON_FILE_FORMAT = 'vclass-lesson';

export function toLessonFile(
  snapshot: ClassroomSnapshot,
  title: string,
  tape?: unknown[],
): LessonFile {
  return {
    format: LESSON_FILE_FORMAT,
    version: 1,
    savedAt: new Date().toISOString(),
    title: title.trim() || 'V-Class lesson',
    snapshot,
    tape,
  };
}

/** A readable file name: no path separators, no characters Windows or Android reject. */
export function lessonFileName(title: string): string {
  const safe = title
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return `${safe || 'vclass-lesson'}.vclass.json`;
}

export class LessonFileError extends Error {}

/**
 * Reads a lesson file. Anything that is not a complete, current lesson is refused with a message the
 * teacher can act on; a half-read file must never reach `classroom.load`.
 */
export function parseLessonFile(text: string): LessonFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new LessonFileError('এই ফাইলটি JSON নয় · this file is not JSON');
  }
  if (!raw || typeof raw !== 'object') {
    throw new LessonFileError('ফাইলটি খালি · the file is empty');
  }
  const file = raw as Partial<LessonFile>;
  if (file.format !== LESSON_FILE_FORMAT) {
    throw new LessonFileError('এটি V-Class পাঠ ফাইল নয় · not a V-Class lesson file');
  }
  if (file.version !== 1) {
    throw new LessonFileError('ফাইলের সংস্করণ অজানা · unknown lesson file version');
  }
  const snapshot = file.snapshot;
  if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.objects)) {
    throw new LessonFileError('ফাইলে বোর্ড নেই · the file has no board');
  }
  if (snapshot.schema !== 1) {
    throw new LessonFileError('বোর্ডের সংস্করণ অজানা · unknown board schema');
  }
  return {
    format: LESSON_FILE_FORMAT,
    version: 1,
    savedAt: typeof file.savedAt === 'string' ? file.savedAt : new Date().toISOString(),
    title: typeof file.title === 'string' ? file.title : 'V-Class lesson',
    snapshot,
    tape: Array.isArray(file.tape) ? file.tape : undefined,
  };
}

/** Downloads the lesson as a file. Works with no server: the blob never leaves the device. */
export function downloadLesson(file: LessonFile, document: Document = window.document): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = lessonFileName(file.title);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // revoking at once cancels the download in some browsers
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
