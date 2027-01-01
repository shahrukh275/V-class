import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  announce,
  notificationPermission,
  noticesFor,
  requestNotifications,
  resetNotices,
  showNotice,
  type ClassState,
} from '../src/engine/notify';

class FakeNotification {
  static permission: 'default' | 'granted' | 'denied' = 'granted';
  static instances: { title: string; body?: string; tag?: string }[] = [];
  static requestPermission = vi.fn(async () => FakeNotification.permission);
  constructor(title: string, options?: { body?: string; tag?: string }) {
    FakeNotification.instances.push({ title, ...options });
  }
}

afterEach(() => {
  resetNotices();
  FakeNotification.instances = [];
  FakeNotification.permission = 'granted';
  vi.unstubAllGlobals();
});

function withNotifications(): void {
  vi.stubGlobal('Notification', FakeNotification);
}

describe('what the class announces', () => {
  it('says nothing on the first poll, because everything is new then', () => {
    expect(noticesFor(null, { quizId: 'q1', quizTitle: 'Quiz', quizMode: 'quiz' })).toEqual([]);
  });

  it('announces a quiz that opens while the student is on the board', () => {
    const notices = noticesFor({ quizId: null }, { quizId: 'q1', quizTitle: 'Fractions', quizMode: 'quiz' });
    expect(notices).toHaveLength(1);
    expect(notices[0].kind).toBe('quiz');
    expect(notices[0].title).toContain('কুইজ');
    expect(notices[0].body).toContain('Fractions');
    expect(notices[0].tag).toBe('vclass-quiz-q1');
  });

  it('announces an exam differently and asks for the camera', () => {
    const notices = noticesFor({ quizId: null }, { quizId: 'e1', quizTitle: 'Half yearly', quizMode: 'exam' });
    expect(notices[0].kind).toBe('exam');
    expect(notices[0].title).toContain('পরীক্ষা');
    expect(notices[0].body).toContain('camera');
  });

  it('does not repeat the same quiz on the next poll', () => {
    expect(noticesFor({ quizId: 'q1' }, { quizId: 'q1', quizTitle: 'Fractions', quizMode: 'quiz' })).toEqual([]);
  });

  it('announces the roll opening once', () => {
    expect(noticesFor({ rollOpen: false }, { rollOpen: true })[0].kind).toBe('roll');
    expect(noticesFor({ rollOpen: true }, { rollOpen: true })).toEqual([]);
  });

  it('announces a task set during the lesson, but not the ones already there', () => {
    const first = noticesFor({ homeworkIds: [] }, { homeworkIds: ['a'] });
    expect(first).toEqual([]);
    const second = noticesFor({ homeworkIds: ['a'] }, { homeworkIds: ['a', 'b'] });
    expect(second).toHaveLength(1);
    expect(second[0].kind).toBe('homework');
    expect(second[0].tag).toBe('vclass-homework-b');
  });
});

describe('showing a notice', () => {
  it('does nothing on a device without notifications', async () => {
    expect(notificationPermission()).toBe('unsupported');
    expect(showNotice({ kind: 'quiz', title: 't', body: 'b', tag: 'x' })).toBe(false);
    await expect(requestNotifications()).resolves.toBe('unsupported');
  });

  it('shows a granted notice once and drops the duplicate', () => {
    withNotifications();
    expect(notificationPermission()).toBe('granted');
    const notice = { kind: 'quiz' as const, title: 'নতুন কুইজ', body: 'Fractions', tag: 'vclass-quiz-q1' };
    expect(showNotice(notice)).toBe(true);
    expect(showNotice(notice)).toBe(false);
    expect(FakeNotification.instances).toHaveLength(1);
    expect(FakeNotification.instances[0].body).toBe('Fractions');
  });

  it('never fires when the student said no', () => {
    withNotifications();
    FakeNotification.permission = 'denied';
    expect(showNotice({ kind: 'roll', title: 't', body: 'b', tag: 'y' })).toBe(false);
    expect(FakeNotification.instances).toHaveLength(0);
  });

  it('announces through the same path a component uses', () => {
    withNotifications();
    const previous: ClassState = { quizId: null };
    const notices = announce(previous, { quizId: 'q9', quizTitle: 'Test', quizMode: 'quiz' });
    expect(notices).toHaveLength(1);
    expect(FakeNotification.instances).toHaveLength(1);
  });
});
