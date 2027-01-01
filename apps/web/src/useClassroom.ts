import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { attachAiService, type AiStatus } from './ai-service';
import { Classroom } from './engine/classroom';
import type { ClassroomSnapshot } from './engine/types';
import { readRelayConfig } from './relay';

/**
 * One Classroom instance per window; React subscribes through useSyncExternalStore using a
 * monotonic revision counter (a timestamp as snapshot identity would loop forever).
 */
export function useClassroom() {
  const classroom = useMemo(() => {
    const instance = new Classroom();
    // the room this tab was opened on; the switcher can move it later without a reload
    instance.room = readRelayConfig()?.room ?? 'classroom';
    return instance;
  }, []);
  const [ai, setAi] = useState<AiStatus>('checking');
  useSyncExternalStore(
    (cb) => classroom.subscribe(cb),
    () => classroom.getRevision(),
    () => 0,
  );
  useEffect(() => {
    let live = true;
    void attachAiService(classroom).then((status) => {
      if (live) setAi(status);
    });
    return () => {
      live = false;
    };
  }, [classroom]);
  return { classroom, ai };
}

export function applySnapshot(classroom: Classroom, snapshot: ClassroomSnapshot) {
  classroom.load(snapshot);
}
