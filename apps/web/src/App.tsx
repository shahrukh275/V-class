import { DeviceView } from './views/DeviceView';
import { JoinView } from './views/JoinView';
import { RecordingsView } from './views/RecordingsView';
import { StudentView } from './views/StudentView';
import { TeacherEntry } from './views/TeacherEntry';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'student') return <StudentView />;
  if (view === 'device') return <DeviceView />;
  // The phone's own entry: scan the teacher's QR or paste the link, then land on the student page.
  if (view === 'join') return <JoinView />;
  // the recording shelf: opened after the lesson, from the recording panel
  if (view === 'recordings') return <RecordingsView />;
  return <TeacherEntry />;
}
