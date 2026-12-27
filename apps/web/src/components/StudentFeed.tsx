import { useEffect, useState } from 'react';
import { gatewayAvailable } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';
import {
  downloadRoomFile,
  fetchRoomFeed,
  fileAllowed,
  postStudentPost,
  uploadRoomFile,
  type RoomPost,
} from '../roomfeed';

const NAME_KEY = 'vclass.student-name';

/** The student's class messages and private exam-paper submission to the teacher. */
export function StudentFeed({ hasRelay }: { hasRelay: boolean }) {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [gateway, setGateway] = useState(false);
  const [posts, setPosts] = useState<RoomPost[]>([]);
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(NAME_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!hasRelay || !online) return;
    let cancelled = false;
    void gatewayAvailable().then((ok) => {
      if (!cancelled) setGateway(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [hasRelay, online]);

  useEffect(() => {
    if (!hasRelay || !online || !gateway) return;
    let cancelled = false;
    const read = () => {
      void fetchRoomFeed().then((next) => {
        if (!cancelled) setPosts(next);
      });
    };
    read();
    const timer = window.setInterval(read, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hasRelay, online, gateway]);

  const requireName = (): string | null => {
    const clean = name.trim();
    if (!clean) {
      setNote('আপনার নাম লিখুন · enter your name');
      return null;
    }
    try {
      localStorage.setItem(NAME_KEY, clean);
    } catch {
      /* private windows can refuse storage; the name still works for this submission */
    }
    return clean;
  };

  const sendMessage = async () => {
    if (!text.trim()) return;
    const clean = requireName();
    if (!clean) return;
    setBusy(true);
    try {
      await postStudentPost({ kind: 'message', name: clean, text: text.trim() });
      setText('');
      setNote('শিক্ষকের কাছে পাঠানো হয়েছে · sent to the teacher');
    } catch (err) {
      setNote(`পাঠানো যায়নি · could not send: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async () => {
    if (!url.trim()) return;
    const clean = requireName();
    if (!clean) return;
    setBusy(true);
    try {
      await postStudentPost({ kind: 'link', name: clean, text: caption.trim(), url: url.trim() });
      setUrl('');
      setCaption('');
      setNote('লিংক শিক্ষকের কাছে পাঠানো হয়েছে · link sent to the teacher');
    } catch (err) {
      setNote(`পাঠানো যায়নি · could not send: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  const sendFile = async () => {
    if (!file) return;
    const clean = requireName();
    if (!clean) return;
    const problem = fileAllowed(file);
    if (problem) {
      setNote(problem);
      return;
    }
    setBusy(true);
    try {
      await uploadRoomFile({ file, caption, name: clean, teacher: false });
      setFile(null);
      setCaption('');
      setNote('খাতা/ছবি শিক্ষকের কাছে জমা হয়েছে · paper sent to the teacher');
    } catch (err) {
      setNote(`জমা হয়নি · could not submit: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!hasRelay || !online || !gateway) return null;

  return (
    <section className="student-feed" aria-label="Class messages and exam submission">
      <header>
        <strong>শ্রেণিকক্ষের বার্তা · class messages</strong>
        <span>শিক্ষকের পাঠানো বার্তা · from the teacher</span>
      </header>
      {posts.length > 0 && (
        <ul className="feed-list">
          {posts.map((post) => (
            <li key={post.id} className={`feed-post ${post.author}`}>
              {post.text && <p>{post.text}</p>}
              {post.kind === 'link' && post.url && (
                <a href={post.url} target="_blank" rel="noreferrer noopener">
                  {post.url}
                </a>
              )}
              {post.kind === 'file' && post.file && (
                <button type="button" className="feed-file" onClick={() => void downloadRoomFile(post, false)}>
                  📄 {post.filename || 'file'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <label className="student-quiz-name">
        <span>আপনার নাম · your name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} />
      </label>
      <label>
        <span>শিক্ষকের কাছে বার্তা · message to the teacher</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} rows={2} />
      </label>
      <button type="button" onClick={() => void sendMessage()} disabled={busy || !text.trim()}>
        পাঠান · send
      </button>
      <label>
        <span>লিংক · link</span>
        <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" />
      </label>
      <label>
        <span>ক্যাপশন · caption</span>
        <input value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={2000} />
      </label>
      <button type="button" onClick={() => void sendLink()} disabled={busy || !url.trim()}>
        লিংক পাঠান · send link
      </button>
      <label>
        <span>পরীক্ষার খাতা/উত্তরপত্রের ছবি · exam paper photo</span>
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </label>
      <button type="button" onClick={() => void sendFile()} disabled={busy || !file}>
        জমা দিন · submit paper
      </button>
      {note && <small>{note}</small>}
    </section>
  );
}
