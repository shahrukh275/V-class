import { useEffect, useState } from 'react';
import { notificationPermission, requestNotifications, type ClassState } from '../engine/notify';

/**
 * The one control a student needs for class alerts. Browsers only grant notification permission from a
 * tap, so the bell is a real button; a device without the Notification API says so and the class carries
 * on unchanged.
 */
export function NotifyBell() {
  const [permission, setPermission] = useState(() => notificationPermission());

  useEffect(() => {
    const refresh = () => setPermission(notificationPermission());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  if (permission === 'unsupported') return null;

  const label =
    permission === 'granted'
      ? 'ঘণ্টা চালু · class alerts are on'
      : permission === 'denied'
        ? 'ঘণ্টা বন্ধ · class alerts are blocked in this browser'
        : 'ঘণ্টা চালু করুন · turn on class alerts';

  return (
    <button
      type="button"
      className={`student-bell${permission === 'granted' ? ' on' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={permission === 'granted'}
      disabled={permission === 'denied'}
      onClick={() => {
        void requestNotifications().then(setPermission);
      }}
    >
      {permission === 'granted' ? '🔔' : '🔕'}
    </button>
  );
}

export type { ClassState };
