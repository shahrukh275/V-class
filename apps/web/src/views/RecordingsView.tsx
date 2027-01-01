import { useCallback, useEffect, useState } from 'react';
import { readRelayConfig } from '../relay';
import { deleteRecording, listRecordings, recordedAtLabel, recordingFileUrl, sizeLabel, type StoredRecording } from '../recordings';
import { saveBlob } from '../save-file';

/**
 * The recording shelf: every class recording the room's server still holds, with a player. It is a page of
 * its own because a teacher opens it after the lesson, from a link in the recording panel, and it must work
 * on a phone where the classroom board would not fit.
 */
export function RecordingsView() {
  const relay = readRelayConfig();
  const [items, setItems] = useState<StoredRecording[]>([]);
  const [playing, setPlaying] = useState<StoredRecording | null>(null);
  const [note, setNote] = useState('');

  const target = relay ? { base: relay.base, room: relay.room, token: relay.token } : null;

  const load = useCallback(async () => {
    if (!target) {
      setNote('কোনো ক্লাস সার্ভার সেট করা নেই · no classroom server is configured');
      return;
    }
    try {
      const found = await listRecordings(target);
      setItems(found);
      if (found.length === 0) setNote('এখনো কোনো রেকর্ডিং নেই · there is no recording yet');
      else setNote('');
    } catch {
      setNote('সার্ভার উত্তর দিচ্ছে না · the server did not answer');
    }
  }, [target?.base, target?.room, target?.token]);

  useEffect(() => {
    void load();
  }, [load]);

  const download = async (item: StoredRecording) => {
    if (!target) return;
    try {
      const response = await fetch(recordingFileUrl(target.base, target.room, item.id));
      if (!response.ok) throw new Error('failed');
      await saveBlob(await response.blob(), item.name || `${item.id}.webm`);
    } catch {
      setNote('ফাইলটি নামানো গেল না · the file could not be downloaded');
    }
  };

  const remove = async (item: StoredRecording) => {
    if (!target) return;
    if (!globalThis.confirm?.(`${item.name || item.id} — মুছে ফেলবেন? · delete this recording?`)) return;
    try {
      await deleteRecording(target, item.id);
      if (playing?.id === item.id) setPlaying(null);
      await load();
    } catch {
      setNote('মুছে ফেলা গেল না · the recording could not be deleted');
    }
  };

  return (
    <main className="recordings-page">
      <header className="recordings-head">
        <h1>ক্লাস রেকর্ডিং · class recordings</h1>
        <a href="./">← ক্লাসে ফিরুন · back to the classroom</a>
      </header>
      {target && (
        <p className="recordings-room">
          {target.room} · {items.length} ফাইল · {items.length} file(s)
        </p>
      )}
      {playing && (
        <video
          className="recordings-player"
          key={playing.id}
          controls
          autoPlay
          playsInline
          src={recordingFileUrl(target!.base, target!.room, playing.id)}
        />
      )}
      <ul className="recordings-list">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => setPlaying(item)} aria-pressed={playing?.id === item.id}>
              ▶ {item.name || item.id}
            </button>
            <span>{recordedAtLabel(item.at)}</span>
            <span>{sizeLabel(item.size)}</span>
            <button type="button" onClick={() => void download(item)}>
              ⬇ নামান · download
            </button>
            <button type="button" onClick={() => void remove(item)}>
              🗑 মুছুন · delete
            </button>
          </li>
        ))}
      </ul>
      {note && <small className="recordings-note">{note}</small>}
    </main>
  );
}
