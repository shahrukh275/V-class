import { useMemo, useSyncExternalStore } from 'react';
import { Classroom } from './engine/classroom';
import type { ClassroomSnapshot } from './engine/types';

/**
 * One Classroom instance per window; React subscribes through useSyncExternalStore using a
 * monotonic revision counter (a timestamp as snapshot identity would loop forever).
 */
export function useClassroom() {
  const classroom = useMemo(() => new Classroom(), []);
  useSyncExternalStore(
    (cb) => classroom.subscribe(cb),
    () => classroom.getRevision(),
    () => 0,
  );
  return classroom;
}

export function applySnapshot(classroom: Classroom, snapshot: ClassroomSnapshot) {
  classroom.load(snapshot);
}
