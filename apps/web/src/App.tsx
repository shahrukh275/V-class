import { StudentView } from './views/StudentView';
import { TeacherView } from './views/TeacherView';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'student') return <StudentView />;
  return <TeacherView />;
}
