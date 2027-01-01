import { useCallback, useEffect, useRef, useState } from 'react';
import { hasNativeHost, saveBlob } from '../save-file';
import { readRelayConfig } from '../relay';
import { deleteRecording, listRecordings, recordingFileUrl, sizeLabel, uploadRecording, type StoredRecording } from '../recordings';

function pickMime(): string {
  const choices = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  for (const type of choices) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function stamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

/**
 * Local teacher-side recording. It records the teacher's own camera and microphone with the
 * browser MediaRecorder; student cameras are not recorded (there is no SFU/recording tier yet).
 */
export function RecordingPanel() {
  const [recording, setRecording] = useState<'camera' | 'screen' | null>(null);
  const [stored, setStored] = useState<StoredRecording[]>([]);
  const [storeNote, setStoreNote] = useState('');
  const [storeBusy, setStoreBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [download, setDownload] = useState<{ blob: Blob; url: string; name: string; size: number } | null>(null);
  const [note, setNote] = useState('');
  const streamRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const downloadRef = useRef<string | null>(null);

  const clearDownload = () => {
    if (downloadRef.current) URL.revokeObjectURL(downloadRef.current);
    downloadRef.current = null;
    setDownload(null);
  };

  const stop = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    recorderRef.current?.stop();
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    screenRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    screenRef.current = null;
    setRecording(null);
  };

  useEffect(() => {
    return () => {
      stop();
      clearDownload();
    };
  }, []);

  const refreshStored = useCallback(async () => {
    const target = readRelayConfig();
    if (!target) return;
    try {
      setStored(await listRecordings({ base: target.base, room: target.room, token: target.token }));
    } catch {
      // a classroom without the recording route simply shows no list
      setStored([]);
    }
  }, []);

  useEffect(() => {
    void refreshStored();
  }, [refreshStored]);

  const keepInClass = async () => {
    const target = readRelayConfig();
    if (!download) return;
    if (!target) {
      setStoreNote('ক্লাস সার্ভার নেই · no classroom server is configured, so the file stays on this device');
      return;
    }
    setStoreBusy(true);
    setStoreNote('');
    try {
      const saved = await uploadRecording({ base: target.base, room: target.room, token: target.token }, download.blob, download.name);
      setStoreNote(`ক্লাসে রাখা হয়েছে · kept in the class (${sizeLabel(saved.size)})`);
      await refreshStored();
    } catch (error) {
      setStoreNote(`রাখা যায়নি · could not keep it: ${(error as Error).message}`);
    } finally {
      setStoreBusy(false);
    }
  };

  const downloadStored = async (item: StoredRecording) => {
    const target = readRelayConfig();
    if (!target) return;
    setStoreNote('');
    try {
      const response = await fetch(recordingFileUrl(target.base, target.room, item.id));
      if (!response.ok) throw new Error(`the classroom answered ${response.status}`);
      await saveBlob(await response.blob(), item.name);
    } catch (error) {
      setStoreNote(`নামানো যায়নি · could not download it: ${(error as Error).message}`);
    }
  };

  const removeStored = async (id: string) => {
    const target = readRelayConfig();
    if (!target) return;
    setStoreBusy(true);
    try {
      await deleteRecording({ base: target.base, room: target.room, token: target.token }, id);
      await refreshStored();
    } catch (error) {
      setStoreNote(`মোছা যায়নি · could not delete it: ${(error as Error).message}`);
    } finally {
      setStoreBusy(false);
    }
  };

  const start = async (mode: 'camera' | 'screen') => {
    clearDownload();
    setNote('');
    if (typeof MediaRecorder === 'undefined') {
      setNote('এই ব্রাউজারে রেকর্ডিং নেই · this browser has no MediaRecorder');
      return;
    }
    try {
      let stream: MediaStream;
      if (mode === 'screen') {
        if (!navigator.mediaDevices.getDisplayMedia) {
          setNote('এই ব্রাউজারে স্ক্রিন রেকর্ডিং নেই · this browser cannot record the screen');
          return;
        }
        const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        screenRef.current = screen;
        const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        stream = new MediaStream([...screen.getVideoTracks(), ...mic.getAudioTracks()]);
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20, max: 24 } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });
      }
      const mimeType = pickMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        chunksRef.current = [];
        if (blob.size === 0) return;
        const url = URL.createObjectURL(blob);
        downloadRef.current = url;
        setDownload({ blob, url, name: `vclass-recording-${stamp()}.webm`, size: blob.size });
        setNote('রেকর্ডিং তৈরি হয়েছে — ডাউনলোড করুন · recording ready — download it');
      };
      recorder.start(1000);
      setSeconds(0);
      setRecording(mode);
      timerRef.current = window.setInterval(() => setSeconds((n) => n + 1), 1000);
      setNote(
        mode === 'screen'
          ? 'স্ক্রিন/বোর্ড ও মাইক রেকর্ড হচ্ছে · recording the screen/board and microphone'
          : 'রেকর্ডিং চলছে: শিক্ষকের ক্যামেরা ও মাইক · recording the teacher camera and microphone',
      );
    } catch (err) {
      stop();
      setNote(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'ক্যামেরা/মাইক/স্ক্রিনের অনুমতি দিন · allow camera, microphone or screen sharing'
          : `রেকর্ডিং শুরু হয়নি · could not start recording (${err instanceof Error ? err.message : 'unknown'})`,
      );
    }
  };

  return (
    <section className="card recording-card">
      <h3>ক্লাস রেকর্ডিং · class recording</h3>
      <a className="recording-shelf-link" href="?view=recordings">
        📼 রেকর্ডিং পাতা · recording shelf
      </a>
      <small>
        রেকর্ডিং এই ব্রাউজারেই থাকে; ফাইলটি আপনার ডিভাইসে নামে। স্ক্রিন রেকর্ডে যা দেখা যাচ্ছে (বোর্ড/নিজের
        ক্যামেরা) থাকে, কিন্তু শিক্ষার্থীদের ক্যামেরা আলাদা করে রেকর্ড হয় না। · Recording stays in this
        browser and downloads to your device. Screen recording captures what is on screen (board/your
        camera); student cameras are not recorded separately.
      </small>
      <div className="recording-row">
        {recording ? (
          <button type="button" className="rec on" onClick={stop}>
            ■ থামান · stop {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </button>
        ) : (
          <>
            <button type="button" className="rec" onClick={() => void start('camera')}>
              ● ক্যামেরা রেকর্ড · record camera
            </button>
            <button type="button" className="rec" onClick={() => void start('screen')}>
              ● স্ক্রিন/বোর্ড রেকর্ড · record screen
            </button>
          </>
        )}
        {download && (
          <>
            <button type="button" className="ghost" onClick={() => void saveBlob(download.blob, download.name)}>
              ⬇ ডাউনলোড · download ({Math.round(download.size / 1024)} KB)
            </button>
            <button type="button" className="ghost" disabled={storeBusy} onClick={() => void keepInClass()}>
              ☁ ক্লাসে রাখুন · keep in the class
            </button>
          </>
        )}
      </div>
      {note && <small className="recording-note">{note}</small>}
      {storeNote && <small className="recording-note">{storeNote}</small>}
      {stored.length > 0 && (
        <ul className="recording-list">
          {stored.map((item) => (
            <li key={item.id}>
              <a
                href={recordingFileUrl(readRelayConfig()?.base ?? '', readRelayConfig()?.room ?? '', item.id)}
                download={item.name}
                onClick={(event) => {
                  // a WebView has no download shelf: the file has to go through the Android bridge
                  if (!hasNativeHost()) return;
                  event.preventDefault();
                  void downloadStored(item);
                }}
              >
                🎬 {item.name}
              </a>
              <span>{sizeLabel(item.size)}</span>
              <button type="button" className="ghost" disabled={storeBusy} onClick={() => void removeStored(item.id)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
