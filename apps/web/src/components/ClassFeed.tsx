import { useCallback, useEffect, useState } from 'react';
import { feedAvailable } from '../assessment';
import { onRelayConfigChange, readRelayConfig } from '../relay';
import {
  downloadRoomFile,
  fetchRoomFeed,
  fetchRoomInbox,
  fileAllowed,
  postTeacherPost,
  uploadRoomFile,
  type RoomPost,
} from '../roomfeed';

function timeLabel(at: number): string {
  try {
    return new Date(at).toLocaleTimeString();
  } catch {
    return '';
  }
}

function PostLine({ post, teacher }: { post: RoomPost; teacher: boolean }) {
  return (
    <li className={`feed-post ${post.author}`}>
      <div className="feed-meta">
        <strong>{post.author === 'teacher' ? 'শিক্ষক · teacher' : post.name || 'শিক্ষার্থী · student'}</strong>
        <small>{timeLabel(post.at)}</small>
      </div>
      {post.text && <p>{post.text}</p>}
      {post.kind === 'link' && post.url && (
        <a href={post.url} target="_blank" rel="noreferrer noopener">
          {post.url}
        </a>
      )}
      {post.kind === 'file' && post.file && (
        <button type="button" className="feed-file" onClick={() => void downloadRoomFile(post, teacher)}>
          📄 {post.filename || 'file'} {post.size ? `· ${Math.round(post.size / 1024)} KB` : ''}
        </button>
      )}
    </li>
  );
}

/**
 * Teacher-side class notice board. Teacher messages/links/files are public to the room; student
 * messages and exam-paper photos arrive in the private inbox and need the teacher token to read.
 */
export function ClassFeed() {
  const [online, setOnline] = useState(() => Boolean(readRelayConfig()));
  const [gateway, setGateway] = useState(false);
  const [posts, setPosts] = useState<RoomPost[]>([]);
  const [inbox, setInbox] = useState<RoomPost[]>([]);
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onRelayConfigChange(() => setOnline(Boolean(readRelayConfig()))), []);

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    void feedAvailable().then((ok) => {
      if (!cancelled) setGateway(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [online]);

  const refresh = useCallback(async () => {
    if (!gateway) return;
    const [publicPosts, privatePosts] = await Promise.all([fetchRoomFeed(), fetchRoomInbox()]);
    setPosts(publicPosts);
    setInbox(privatePosts);
  }, [gateway]);

  useEffect(() => {
    if (!gateway) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [gateway, refresh]);

  const sendMessage = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await postTeacherPost({ kind: 'message', text: text.trim() });
      setText('');
      setNote('বার্তা পাঠানো হয়েছে · message sent');
      await refresh();
    } catch (err) {
      setNote(`পাঠানো যায়নি · could not send: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async () => {
    if (!url.trim()) return;
    setBusy(true);
    try {
      await postTeacherPost({ kind: 'link', text: caption.trim(), url: url.trim() });
      setUrl('');
      setCaption('');
      setNote('লিংক পাঠানো হয়েছে · link sent');
      await refresh();
    } catch (err) {
      setNote(`পাঠানো যায়নি · could not send: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  const sendFile = async () => {
    if (!file) return;
    const problem = fileAllowed(file);
    if (problem) {
      setNote(problem);
      return;
    }
    setBusy(true);
    try {
      await uploadRoomFile({ file, caption, teacher: true });
      setFile(null);
      setCaption('');
      setNote('ফাইল পাঠানো হয়েছে · file sent');
      await refresh();
    } catch (err) {
      setNote(`পাঠানো যায়নি · could not send: ${err instanceof Error ? err.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!online) {
    return (
      <section className="card class-feed">
        <h3>শ্রেণিকক্ষের বার্তা · class messages</h3>
        <small>
          ক্লাসরুম সার্ভার চালু করলে শিক্ষার্থীদের সঙ্গে বার্তা, লিংক ও PDF পাঠানো যাবে। · Start the classroom server
          (LAN) or the online gateway to send messages, links and PDFs to students.
        </small>
      </section>
    );
  }

  return (
    <section className="card class-feed">
      <h3>শ্রেণিকক্ষের বার্তা · class messages</h3>
      {!gateway ? (
        <small>সার্ভার উত্তর দিচ্ছে না · the classroom server is not answering.</small>
      ) : (
        <>
          <div className="feed-compose">
            <label>
              <span>বার্তা · message</span>
              <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} rows={2} />
            </label>
            <button type="button" onClick={() => void sendMessage()} disabled={busy || !text.trim()}>
              পাঠান · send
            </button>
          </div>
          <div className="feed-compose">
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
          </div>
          <div className="feed-compose">
            <label>
              <span>PDF/ছবি · PDF or image</span>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <button type="button" onClick={() => void sendFile()} disabled={busy || !file}>
              ফাইল পাঠান · send file
            </button>
          </div>
          {note && <small className="feed-note">{note}</small>}
          <div className="feed-columns">
            <div>
              <h4>ক্লাসে পাঠানো · to the class</h4>
              {posts.length === 0 ? (
                <small>এখনো কিছু নেই · nothing yet</small>
              ) : (
                <ul className="feed-list">
                  {posts.map((post) => (
                    <PostLine key={post.id} post={post} teacher={false} />
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4>শিক্ষার্থীদের কাছ থেকে · student inbox</h4>
              {inbox.length === 0 ? (
                <small>কোনো জমা নেই · no submissions</small>
              ) : (
                <ul className="feed-list">
                  {inbox.map((post) => (
                    <PostLine key={post.id} post={post} teacher />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
