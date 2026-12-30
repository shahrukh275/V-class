import { useEffect, useState } from 'react';
import { detectOfflineMode, offlineUnlocked } from '../engine/offline-lock';
import { OfflineLock } from '../components/OfflineLock';
import { TeacherView } from './TeacherView';

/**
 * The teacher view, behind the offline password gate.
 *
 * Online (a classroom server answers) the page opens straight into the class. Offline — the copy
 * packed inside the app, an exported static build, `?offline=1` — the class stays closed until the
 * teacher enters the offline password once for this session.
 */
export function TeacherEntry() {
  const [offline, setOffline] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState(() => offlineUnlocked());

  useEffect(() => {
    let alive = true;
    void detectOfflineMode().then((value) => {
      if (alive) setOffline(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (offline === null) {
    return (
      <main className="offline-splash" role="status" aria-live="polite">
        <span className="logo">V</span>
        <p>ক্লাস প্রস্তুত হচ্ছে… · preparing the class…</p>
      </main>
    );
  }

  if (offline && !unlocked) return <OfflineLock onUnlock={() => setUnlocked(true)} />;

  return <TeacherView offline={offline} />;
}
