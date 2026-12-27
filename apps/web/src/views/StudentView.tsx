import { useEffect, useState } from 'react';
import { createSyncChannel } from '../sync';
import { useClassroom } from '../useClassroom';
import { Stage } from '../components/Stage';

/**
 * Student presentation view. No controls, no handles, no cursor — it only renders the classroom
 * state published by the teacher window.
 */
export function StudentView() {
  const classroom = useClassroom();
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    const sync = createSyncChannel('student');
    const off = sync.onSnapshot((snapshot) => {
      classroom.load(snapshot);
      setLinked(true);
    });
    sync.requestSnapshot();
    const retry = window.setInterval(() => {
      sync.requestSnapshot();
    }, 2000);
    return () => {
      off();
      window.clearInterval(retry);
      sync.close();
    };
  }, [classroom]);

  return (
    <div className="student-view">
      <Stage classroom={classroom} interactive={false} />
      <div className="student-badge">
        <span className="dot" /> AI-generated instructor
      </div>
      <div className="student-hint">
        {linked
          ? classroom.writing.state === 'PAUSED'
            ? 'শিক্ষক বিরতিতে — Live'
            : 'ক্লাস চলছে — Live'
          : 'শিক্ষকের জন্য অপেক্ষা… / waiting for the teacher'}
      </div>
    </div>
  );
}
