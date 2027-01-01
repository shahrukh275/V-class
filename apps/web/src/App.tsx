import { DeviceView } from './views/DeviceView';
import { JoinView } from './views/JoinView';
import { StudentView } from './views/StudentView';
import { TeacherEntry } from './views/TeacherEntry';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'student') return <StudentView />;
  if (view === 'device') return <DeviceView />;
  // The phone's own entry: scan the teacher's QR or paste the link, then land on the student page.
  if (view === 'join') return <JoinView />;
  return <TeacherEntry />;
}
