import { useEffect, useState } from 'react';
import { readRelayConfig } from '../relay';
import { listRecordings, recordingFileUrl, sizeLabel, type StoredRecording } from '../recordings';
import { hasNativeHost, saveBlob } from '../save-file';

/**
 * Past classes a student can watch again. The list is the classroom's own recording store, so a student
 * who missed the lesson needs nothing but the link they already have; nothing is uploaded anywhere else.
 */
export function StudentRecordings() {
  const [rows, setRows] = useState<StoredRecording[]>([]);
  const [note, setNote] = useState('');

  useEffect(() => {
    const target = readRelayConfig();
    if (!target) return;
    let cancelled = false;
    void listRecordings({ base: target.base, room: target.room, token: target.token })
      .then((list) => {
        if (!cancelled) setRows(list);
      })
      .catch(() => {
        // a classroom without a recording store simply has no past classes to show
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (rows.length === 0) return null;

  const watch = async (item: StoredRecording) => {
    const target = readRelayConfig();
    if (!target) return;
    if (!hasNativeHost()) return; // a browser follows the link and its own download shelf
    setNote('');
    try {
      const response = await fetch(recordingFileUrl(target.base, target.room, item.id));
      if (!response.ok) throw new Error(`the classroom answered ${response.status}`);
      await saveBlob(await response.blob(), item.name);
    } catch (error) {
      setNote(`নামানো যায়নি · could not download it: ${(error as Error).message}`);
    }
  };

  return (
    <details className="student-recordings">
      <summary>
        🎬 আগের ক্লাস · past classes ({rows.length})
      </summary>
      <ul>
        {rows.map((item) => (
          <li key={item.id}>
            <a
              href={recordingFileUrl(readRelayConfig()?.base ?? '', readRelayConfig()?.room ?? '', item.id)}
              download={item.name}
              onClick={(event) => {
                if (!hasNativeHost()) return;
                event.preventDefault();
                void watch(item);
              }}
            >
              {item.name}
            </a>
            <span>{sizeLabel(item.size)}</span>
            <time dateTime={new Date(item.at).toISOString()}>
              {new Date(item.at).toLocaleDateString()}
            </time>
          </li>
        ))}
      </ul>
      {note && <small>{note}</small>}
    </details>
  );
}
