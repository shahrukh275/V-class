/**
 * Class alerts for the student device: a quiz opened, an exam started, the roll opened, a new assignment.
 * The student view already polls those books every few seconds, so a notice is a comparison between two
 * polls — `noticesFor` is pure and tested; `showNotice` is the only place that touches the Notification API
 * and it never throws, because a device without notifications (or a student who said no) must still get a
 * working class.
 */

export type NoticeKind = 'quiz' | 'exam' | 'roll' | 'homework' | 'message';

export interface Notice {
  kind: NoticeKind;
  title: string;
  body: string;
  /** two notices with one tag replace each other instead of stacking */
  tag: string;
}

/** What one poll saw. `null`/`undefined` means "this book is not open here". */
export interface ClassState {
  quizId?: string | null;
  quizTitle?: string | null;
  quizMode?: string | null;
  rollOpen?: boolean;
  homeworkIds?: string[];
}

export function noticesFor(previous: ClassState | null, next: ClassState): Notice[] {
  if (!previous) return [];
  const out: Notice[] = [];

  const quizChanged = Boolean(next.quizId) && next.quizId !== previous.quizId;
  if (quizChanged) {
    const exam = next.quizMode === 'exam';
    out.push({
      kind: exam ? 'exam' : 'quiz',
      title: exam ? 'পরীক্ষা শুরু · exam started' : 'নতুন কুইজ · a quiz is open',
      body: next.quizTitle
        ? `${next.quizTitle}${exam ? ' — ক্যামেরা চালু রাখুন · keep the camera on' : ''}`
        : exam
          ? 'ক্যামেরা চালু রাখুন · keep the camera on'
          : 'উত্তর দিন · open the quiz to answer',
      tag: `vclass-quiz-${next.quizId}`,
    });
  }

  if (next.rollOpen && !previous.rollOpen) {
    out.push({
      kind: 'roll',
      title: 'হাজিরা খোলা · the roll is open',
      body: 'নাম লিখে উপস্থিতি নিশ্চিত করুন · write your name to check in',
      tag: 'vclass-roll',
    });
  }

  const before = new Set(previous.homeworkIds ?? []);
  const added = (next.homeworkIds ?? []).filter((id) => !before.has(id));
  if (added.length > 0 && (previous.homeworkIds?.length ?? 0) > 0) {
    out.push({
      kind: 'homework',
      title: 'নতুন কাজ · new assignment',
      body: added.length === 1 ? 'একটি নতুন কাজ এসেছে · one new task is waiting' : `${added.length}টি নতুন কাজ · ${added.length} new tasks`,
      tag: `vclass-homework-${added[0]}`,
    });
  }

  return out;
}

type Permission = NotificationPermission | 'unsupported';

export function notificationPermission(): Permission {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotifications(): Promise<Permission> {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

const shown = new Set<string>();

/** Fire one notice. Returns false when the device cannot or will not show it. */
export function showNotice(notice: Notice): boolean {
  if (notificationPermission() !== 'granted') return false;
  const key = `${notice.tag}|${notice.title}`;
  if (shown.has(key)) return false;
  shown.add(key);
  try {
    new Notification(notice.title, { body: notice.body, tag: notice.tag });
    return true;
  } catch {
    return false;
  }
}

/** Announce everything that changed between two polls. */
export function announce(previous: ClassState | null, next: ClassState): Notice[] {
  const notices = noticesFor(previous, next);
  for (const notice of notices) showNotice(notice);
  return notices;
}

/** Only for tests: forget which notices were already shown. */
export function resetNotices(): void {
  shown.clear();
}
