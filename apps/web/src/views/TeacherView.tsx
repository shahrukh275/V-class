import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Classroom } from '../engine/classroom';
import { avatar3DFlag, setAvatar3D, subscribeAvatar3D, supportsWebGL2 } from '../avatar3d/flag';
import { applyProfile, fetchSystemReport } from '../system';
import { readPointerHints, touchFirst } from '../engine/device';
import { buildStamp } from '../build-stamp';
import { lockOffline } from '../engine/offline-lock';
import { downloadLesson, LessonFileError, parseLessonFile, toLessonFile } from '../engine/lesson-file';
import { runMath } from '../engine/math';
import { BOARD_HEIGHT, BOARD_WIDTH, type ActionResult } from '../engine/types';
import { PHOTO_PROBLEMS, photoFromFile } from '../engine/avatar-photo';
import { deleteSession, listSessions, loadResume, loadSession, saveResume, saveSession, storeKind, type StoreKind } from '../persist';
import { filingLabel, filterLessons, lessonTitle, whenLabel } from '../lessons';
import { createSyncChannel, type SyncChannel } from '../sync';
import { createPublisher, onRelayConfigChange, onRelayStatus, readRelayConfig, relayStatus, type Publisher } from '../relay';
import { CommandBook } from '../command-store';
import { serverPort, syncBook, type SyncReport } from '../command-sync';
import { CommandsPanel } from '../components/CommandsPanel';
import { useClassroom } from '../useClassroom';
import { Stage } from '../components/Stage';
import { SharePanel } from '../components/SharePanel';
import { AssessmentPanel } from '../components/AssessmentPanel';
import { AttendancePanel } from '../components/AttendancePanel';
import { HomeworkPanel } from '../components/HomeworkPanel';
import { ClassFeed } from '../components/ClassFeed';
import { HandsPanel } from '../components/HandsPanel';
import { RecordingPanel } from '../components/RecordingPanel';
import { ReplayPanel } from '../components/ReplayPanel';
import { SystemCard } from '../components/SystemCard';
import { ModelsCard } from '../components/ModelsCard';
import { VoicePanel } from '../components/VoicePanel';
import { SpeechCard } from '../components/SpeechCard';
import { TeacherCamera } from '../components/TeacherCamera';
import { ObjectTools } from '../components/ObjectTools';
import { BoardToolbar } from '../components/BoardToolbar';
import { createTape } from '../replay';
import { downloadBoardPng, downloadBoardSvg } from '../board-export';
import { pdfPageImages } from '../pdf-import';

const QUICK: { label: string; action: Parameters<Classroom['apply']>[0] }[] = [
  { label: 'শুরু / Start', action: { kind: 'WRITING_START' } },
  { label: 'চালাও / Continue', action: { kind: 'WRITING_CONTINUE' } },
  { label: 'থামি / Pause', action: { kind: 'WRITING_PAUSE' } },
  { label: 'আবার / Resume', action: { kind: 'WRITING_RESUME' } },
  { label: 'শেষ / Finish', action: { kind: 'WRITING_STOP' } },
];

const MOVES: { label: string; dir: 'left' | 'right' | 'up' | 'down' | 'front' | 'back' | 'center' | 'board' | 'students' | 'reset' }[] = [
  { label: '←', dir: 'left' },
  { label: '→', dir: 'right' },
  { label: '↑', dir: 'up' },
  { label: '↓', dir: 'down' },
  { label: 'সামনে', dir: 'front' },
  { label: 'পেছনে', dir: 'back' },
  { label: 'মাঝে', dir: 'center' },
  { label: 'বোর্ড', dir: 'board' },
  { label: 'শিক্ষার্থী', dir: 'students' },
  { label: 'Reset', dir: 'reset' },
];

/** One line the teacher can act on, in the language of the classroom. */
function describeSync(report: SyncReport): string {
  if (!report.ok) {
    return `কম্যান্ড এই ব্রাউজারেই থাকবে (${report.error ?? 'no classroom file'}) · commands stay in this browser`;
  }
  const parts = [`ফাইলে মিলিয়েছি · matched with the classroom file`];
  if (report.pulled.length) parts.push(`${report.pulled.length} টানা হলো / pulled`);
  if (report.pushed.length) parts.push(`${report.pushed.length} পাঠানো হলো / sent`);
  if (report.kept.length) parts.push(`${report.kept.length} মিলে গেছে / in step`);
  if (report.conflicts.length) parts.push(`⚠ ${report.conflicts.length} সংঘাত / conflict: ${report.conflicts[0]}`);
  return parts.join(' · ');
}

export function TeacherView({ offline: offlineProp }: { offline?: boolean } = {}) {
  const { classroom, ai } = useClassroom();
  const avatar3d = useSyncExternalStore(subscribeAvatar3D, avatar3DFlag);
  const book = useMemo(() => new CommandBook(), []);
  // The teacher's own commands are matched before the built-in phrases, so they are in place from the
  // first utterance — not after the panel has been opened once.
  useEffect(() => {
    classroom.setCommands(book.list());
  }, [classroom, book]);

  // The classroom file (when the server is running) is the durable copy of the book. A pull can change
  // the book, so the classroom is re-armed after every sync; a push keeps the file current while teaching.
  const port = useMemo(() => serverPort(), []);
  const [syncNote, setSyncNote] = useState<{ ok: boolean; text: string } | null>(null);
  const runSync = useCallback(async (): Promise<SyncReport | null> => {
    const report = await syncBook(book, port);
    classroom.setCommands(book.list());
    setSyncNote({ ok: report.ok && report.conflicts.length === 0, text: describeSync(report) });
    return report;
  }, [book, port, classroom]);

  useEffect(() => {
    void runSync();
  }, [runSync]);

  // A phone or a pen tablet is held to write: the board opens on the chalk, not on the hand tool, whose
  // rubber band reads as "nothing happened" to a teacher touching the board for the first time.
  useEffect(() => {
    if (touchFirst(readPointerHints(window))) classroom.setTool('chalk');
  }, [classroom]);

  // A reload stops the screen capture, so the restored "presenting" flag would be a lie to the class.
  useEffect(() => {
    classroom.setPresenting(false);
  }, [classroom]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = book.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void runSync(), 800);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [book, runSync]);
  const [utterance, setUtterance] = useState('');
  const [lastResult, setLastResult] = useState<{ text: string; ok: boolean; speech?: string } | null>(null);
  const [mathInput, setMathInput] = useState('');
  const [noteDraft, setNoteDraft] = useState<{ x: number; y: number; text: string } | null>(null);
  const [sessions, setSessions] = useState<{
    id: string;
    title: string;
    updatedAt: number;
    subject?: string;
    level?: string;
    chapter?: string;
  }[]>([]);
  const [lessonName, setLessonName] = useState('');
  const [lessonSubject, setLessonSubject] = useState('');
  const [lessonLevel, setLessonLevel] = useState('');
  const [lessonChapter, setLessonChapter] = useState('');
  const [lessonQuery, setLessonQuery] = useState('');
  const [store, setStore] = useState<StoreKind | null>(null);
  const [listening, setListening] = useState(false);
  const [avatarSelected, setAvatarSelected] = useState(false);
  const [savingState, setSavingState] = useState<string>('');
  /** normal, full-screen board, or a slim bar while the teacher uses the panels. */
  const [boardMode, setBoardMode] = useState<'normal' | 'focus' | 'min'>('normal');
  // The board is local; the share link, the saved class and the student relay are not. A teacher who
  // opens the copy packed inside the app deserves to know which half is missing and why.
  const [offline, setOffline] = useState(offlineProp ?? false);
  const sync = useRef<SyncChannel | null>(null);
  const publishTimer = useRef<number | null>(null);
  const relay = useRef<Publisher | null>(null);
  const tape = useRef(createTape(300));
  const recognition = useRef<{ stop: () => void } | null>(null);
  // The virtual teacher's optional voice is browser/OS TTS (SpeechCard); no neural voice model ships.
  // the hardware profile sets the board's budget (ADR-028): fetch it once, and lift the limit when
  // no server answers (a plain browser tab on a strong machine must not be capped by a guess)
  useEffect(() => {
    let alive = true;
    void fetchSystemReport().then((report) => {
      if (!alive) return;
      applyProfile(document.documentElement, report);
      if (report) classroom.setObjectLimit(report.profile.boardObjects);
    });
    return () => {
      alive = false;
    };
  }, [classroom]);

  const [photoNote, setPhotoNote] = useState('');
  const [photoBad, setPhotoBad] = useState(false);

  // the teacher's own photograph: downscaled here, kept on this device, shown to the students as they are
  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    const result = await photoFromFile(file);
    if (!result.ok) {
      setPhotoBad(true);
      setPhotoNote(PHOTO_PROBLEMS[result.reason].bn + ' · ' + PHOTO_PROBLEMS[result.reason].en);
      return;
    }
    classroom.setPhoto(result.dataUrl);
    setPhotoBad(false);
    setPhotoNote('ছবি যোগ হয়েছে · photo added');
  };

  // a drag changes the board without a command, so the view follows the classroom's own revision
  const [revision, setRevision] = useState(() => classroom.getRevision());
  useEffect(() => classroom.subscribe(() => setRevision(classroom.getRevision())), [classroom]);

  // publish the authoritative snapshot to any open student window (debounced)
  useEffect(() => {
    if (publishTimer.current) window.clearTimeout(publishTimer.current);
    publishTimer.current = window.setTimeout(() => {
      const snapshot = classroom.snapshot();
      sync.current?.publish(snapshot);
      relay.current?.send(snapshot);
      tape.current.record(snapshot);
    }, 50);
  }, [revision, classroom]);

  // a relay on the classroom network mirrors the same snapshot to students on their own devices.
  // The share panel can point the classroom at a new room after this window has opened, so the
  // publisher follows the saved settings instead of the ones that existed at load.
  const [relayRevision, setRelayRevision] = useState(0);
  // copy/paste/duplicate and turning, from the keyboard: a teacher's hands stay on the board
  useEffect(() => {
    const clipboard = { id: null as string | null };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const selected = classroom.selected[0];
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'c') {
        clipboard.id = classroom.copySelected();
        if (clipboard.id) event.preventDefault();
        return;
      }
      if (mod && event.key.toLowerCase() === 'v') {
        if (clipboard.id) {
          event.preventDefault();
          classroom.paste(clipboard.id);
        }
        return;
      }
      if (mod && event.key.toLowerCase() === 'd') {
        if (selected) {
          event.preventDefault();
          classroom.duplicateObject(selected);
        }
        return;
      }
      if (event.key === '[' && selected) classroom.rotateObject(selected, -15);
      if (event.key === ']' && selected) classroom.rotateObject(selected, 15);
      // arrows move the whole selection, so a rubber-banded block can be placed without a drag
      const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const;
      const step = nudge[event.key as keyof typeof nudge];
      if (step && classroom.selected.length > 0) {
        event.preventDefault();
        const size = event.shiftKey ? 10 : 40;
        classroom.nudgeSelection(step[0] * size, step[1] * size);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [classroom]);

  useEffect(() => {
    // TeacherEntry already probed the origin and gated the offline copy; a direct render still asks.
    if (offlineProp !== undefined) {
      setOffline(offlineProp);
      return;
    }
    let alive = true;
    fetch('/api/health')
      .then((response) => alive && setOffline(!response.ok))
      .catch(() => alive && setOffline(true));
    return () => {
      alive = false;
    };
  }, [offlineProp]);

  useEffect(() => onRelayConfigChange(() => setRelayRevision((n) => n + 1)), []);

  useEffect(() => {
    const config = readRelayConfig();
    if (!config?.token) return;
    const publisher = createPublisher(config);
    relay.current = publisher;
    publisher.send(classroom.snapshot());
    return () => {
      publisher.stop();
      relay.current = null;
    };
  }, [classroom, relayRevision]);

  // A refused publish must reach the teacher even when the share panel is closed: silently stopping
  // would look like a frozen class.
  useEffect(() => {
    let last = '';
    return onRelayStatus(() => {
      const current = relayStatus();
      if (current.phase !== 'error' || !current.message || current.message === last) return;
      last = current.message;
      classroom.note(current.message, 'error');
    });
  }, [classroom]);

  useEffect(() => {
    const channel = createSyncChannel('teacher');
    sync.current = channel;
    const off = channel.onHello(() => channel.publish(classroom.snapshot()));
    return () => {
      off();
      channel.close();
      sync.current = null;
    };
  }, [classroom]);

  const refreshSessions = useCallback(() => {
    void listSessions().then(setSessions);
    void storeKind().then(setStore);
  }, []);

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  // restore the class that was on the board before this reload
  const restored = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void loadResume()
      .then((snapshot) => {
        if (!snapshot || cancelled) return;
        try {
          classroom.load(snapshot);
          setSavingState((state) => state || 'Previous class restored');
        } catch {
          // an unreadable draft must not block the lesson; start from a clean board
          setSavingState('Saved class could not be restored');
        }
      })
      .catch((e: Error) => {
        if (cancelled) return;
        // the board still works; the teacher just has to know autosave is not on
        setSavingState(`Saved classes unavailable: ${e.message}`);
      })
      .finally(() => {
        if (cancelled) return;
        restored.current = true;
        setSavingState((state) => state || 'Autosave on');
      });
    return () => {
      cancelled = true;
    };
  }, [classroom]);

  // crash recovery: the board is painted by many entry points (speech, maths panel, avatar drag),
  // so flush a dirty flag on a steady timer instead of debouncing individual changes
  const dirty = useRef(false);
  useEffect(() => {
    if (restored.current) dirty.current = true;
  }, [revision]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!restored.current || !dirty.current) return;
      dirty.current = false;
      const snapshot = classroom.snapshot();
      // an empty board is never worth a recovery write, and it must never replace a real class —
      // but a voice-only class has no figure to remember it by, so the hidden flag travels alone (ADR-066)
      if (snapshot.objects.length === 0 && !snapshot.teacherHidden) return;
      void saveResume(snapshot).catch((e: Error) => setSavingState(`Autosave failed: ${e.message}`));
    }, 3000);
    return () => window.clearInterval(timer);
  }, [classroom]);

  const report = (results: ActionResult[], speech?: string) => {
    const r = results[0];
    if (!r) return;
    setLastResult({ text: r.message, ok: r.ok, speech });
  };

  /** Drop the note the composer holds at the spot the teacher clicked, then go back to selecting. */
  const placeNote = () => {
    if (!noteDraft) return;
    const text = noteDraft.text.trim();
    setNoteDraft(null);
    classroom.setTool('select');
    if (!text) return;
    const note = classroom.placeNote(noteDraft.x, noteDraft.y, text);
    report([{ ok: true, action: { kind: 'NOTE', x: noteDraft.x, y: noteDraft.y, text }, message: `note: ${text}`, createdObjectId: note.id }]);
  };

  const send = async () => {
    const text = utterance.trim();
    if (!text) return;
    setUtterance('');
    const { results, parse } = await classroom.sayWithAi(text);
    report(
      results.length ? results : [{ ok: false, action: { kind: 'UNKNOWN', text }, message: parse.reason }],
      parse.speech,
    );
  };

  const toggleMic = () => {
    type SR = new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      onerror: () => void;
      start: () => void;
      stop: () => void;
    };
    const Ctor = (window as unknown as { webkitSpeechRecognition?: SR; SpeechRecognition?: SR }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: SR }).webkitSpeechRecognition;
    if (!Ctor) {
      setSavingState('This browser has no speech API. Type the teacher sentence instead — the intent engine is identical.');
      return;
    }
    if (listening) {
      recognition.current?.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = classroom.lang === 'en' ? 'en-US' : 'bn-BD';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      const text = last[0].transcript;
      setUtterance(text);
      void classroom.sayWithAi(text).then(({ results }) => report(results));
      setUtterance('');
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognition.current = rec;
    rec.start();
    setListening(true);
  };

  const save = async () => {
    const id = `session-${new Date().toISOString().slice(0, 19)}`;
    try {
      await saveSession({
        id,
        title: lessonTitle(lessonName),
        subject: lessonSubject,
        level: lessonLevel,
        chapter: lessonChapter,
        updatedAt: Date.now(),
        snapshot: classroom.snapshot(),
        tape: tape.current.frames(),
      });
      setSavingState(store === 'sqlite' ? 'Saved to this computer' : 'Saved in this browser');
      setLessonName('');
      setSessions(await listSessions());
    } catch (e) {
      setSavingState(`Save failed: ${(e as Error).message}`);
    }
  };

  const load = async (id: string) => {
    const rec = await loadSession(id);
    if (!rec) return;
    classroom.load(rec.snapshot);
    tape.current.reset(rec.tape ?? []);
    setSavingState(`Loaded ${rec.title}`);
  };

  const addPicture = (src: string, alt: string): boolean => {
    const obj = classroom.addImage(src, alt);
    setSavingState(obj ? `ছবি যোগ হয়েছে · picture added (${obj.id})` : 'ছবি যোগ করা যায়নি · picture not added');
    return Boolean(obj);
  };

  // A lesson as a file on the teacher's own device: the copy inside the app has no server to save to,
  // and a teacher who moves between a phone and a laptop needs the class to travel.
  const saveFile = () => {
    downloadLesson(toLessonFile(classroom.snapshot(), lessonName || classroom.title, tape.current.frames()));
    setSavingState('পাঠ ফাইল সেভ হয়েছে · lesson file saved');
  };

  const openFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const lesson = parseLessonFile(await file.text());
      classroom.load(lesson.snapshot);
      tape.current.reset(Array.isArray(lesson.tape) ? (lesson.tape as never[]) : []);
      setSavingState(`খোলা হয়েছে · opened ${lesson.title}`);
    } catch (e) {
      setSavingState(
        e instanceof LessonFileError
          ? `ফাইল খোলা যায়নি · ${e.message}`
          : `ফাইল খোলা যায়নি · ${(e as Error).message}`,
      );
    }
  };

  const importImage = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const alt = file.name.replace(/\.[^.]+$/, '');

    if (file.type === 'application/pdf') {
      if (file.size > 20 * 1024 * 1024) {
        setSavingState('PDF ২০ MB-এর বেশি · PDF is larger than 20 MB');
        return;
      }
      setSavingState('PDF-এর পাতা তৈরি হচ্ছে… · rendering the PDF pages…');
      void pdfPageImages(file)
        .then((pages) => {
          let added = 0;
          pages.forEach((src, index) => {
            const label = pages.length > 1 ? `${alt} — ${index + 1}` : alt;
            if (addPicture(src, label)) added += 1;
          });
          setSavingState(
            added
              ? `${added}টি PDF পাতা যোগ হয়েছে · ${added} PDF page(s) added`
              : 'PDF পাতা যোগ করা যায়নি · no PDF page could be added',
          );
        })
        .catch((e: unknown) => setSavingState(`PDF পড়া যায়নি · could not read the PDF: ${(e as Error).message}`));
      return;
    }

    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setSavingState('PNG, JPEG, WebP বা PDF দিন · use a PNG, JPEG, WebP or PDF');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSavingState('ছবিটি ২ MB-এর বেশি · image is larger than 2 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      addPicture(src, alt);
    };
    reader.onerror = () => setSavingState('ছবি পড়া যায়নি · could not read the image');
    reader.readAsDataURL(file);
  };

  const remove = async (id: string, title: string) => {
    try {
      await deleteSession(id);
      setSessions(await listSessions());
      setSavingState(`Deleted ${title}`);
    } catch (e) {
      setSavingState(`Delete failed: ${(e as Error).message}`);
    }
  };

  const printBoard = () => window.print();

  const exportBoard = async () => {
    const svg = document.querySelector<SVGSVGElement>('.board-svg');
    if (!svg) {
      setSavingState('বোর্ড পাওয়া যায়নি · board not found');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    await downloadBoardSvg(svg, `v-class-board-${stamp}.svg`);
    setSavingState('বোর্ড SVG নামানো হয়েছে · board exported as SVG');
  };

  const exportBoardPng = async () => {
    const svg = document.querySelector<SVGSVGElement>('.board-svg');
    if (!svg) {
      setSavingState('বোর্ড পাওয়া যায়নি · board not found');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    try {
      await downloadBoardPng(svg, `v-class-board-${stamp}.png`);
      setSavingState('বোর্ড PNG নামানো হয়েছে · board exported as PNG');
    } catch (err) {
      setSavingState(`PNG export failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  };

  const writing = classroom.writing.state;
  const live = classroom.board.live();

  return (
    <div className={`app teacher board-mode-${boardMode}`}>
      <header className="topbar">
        <div className="brand">
          <span className="logo">V</span>
          <div>
            <strong>V-Class</strong>
            <span className="sub">Teacher Control View</span>
          </div>
        </div>
        <div className="topbar-right">
          <span className={`chip topbar-state state-${writing.toLowerCase()}`}>{stateLabel(writing)}</span>
          {offline && (
            <button
              type="button"
              className="chip offline topbar-offline"
              onClick={() => {
                lockOffline();
                window.location.reload();
              }}
              title="বোর্ড, অঙ্ক ও আঁকা কাজ করে; শেয়ার ও সেভের জন্য স্কুল সার্ভার লাগে — চাপলে লক হবে · online features need the school server; tap to lock the class again"
            >
              অফলাইন · offline · লক
            </button>
          )}
          <div className="seg">
            {(['bn', 'en', 'mixed'] as const).map((l) => (
              <button key={l} className={classroom.lang === l ? 'on' : ''} onClick={() => classroom.apply({ kind: 'SET_LANG', lang: l })}>
                {l === 'bn' ? 'বাংলা' : l === 'en' ? 'English' : 'Mixed'}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Board tool">
            {(
              [
                ['select', 'হাত · Select'],
                ['duster', 'ডাস্টার · Duster'],
                ['chalk', 'চক · Chalk'],
                ['note', 'নোট · Note'],
              ] as const
            ).map(([tool, text]) => (
              <button key={tool} className={classroom.tool === tool ? 'on' : ''} onClick={() => classroom.setTool(tool)} title={text}>
                {text}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Write or discuss">
            <button
              className={classroom.dictationMode ? 'on' : ''}
              onClick={() => report([classroom.apply({ kind: 'WRITE_MODE' })])}
              title="Voice writing on: what you say is written on the board"
            >
              লেখা · Write
            </button>
            <button
              className={classroom.dictationMode ? '' : 'on'}
              onClick={() => report([classroom.apply({ kind: 'DISCUSSION' })])}
              title="Discussion: writing stops, what you say is not written"
            >
              আলোচনা · Discussion
            </button>
          </div>
          <div className="seg" role="group" aria-label="History">
            <button onClick={() => report([classroom.apply({ kind: 'UNDO' })])} title="Undo the last board change">
              ↶ Undo
            </button>
            <button onClick={() => report([classroom.apply({ kind: 'REDO' })])} title="Redo the last undone change">
              ↷ Redo
            </button>
          </div>
          <button
            className="ghost"
            onClick={() => classroom.cycleBoardTheme()}
            aria-label="Change smartboard theme"
            title="কালো → সাদা → সবুজ → নীল · black → white → green → navy"
          >
            {classroom.boardTheme === 'white'
              ? 'সাদা বোর্ড · Whiteboard'
              : classroom.boardTheme === 'green'
                ? 'সবুজ বোর্ড · Green board'
                : classroom.boardTheme === 'navy'
                  ? 'নীল বোর্ড · Navy board'
                  : 'কালো বোর্ড · Blackboard'}
          </button>
          <button
            className="ghost"
            onClick={() => classroom.cycleWallpaper()}
            title="গ্রিড → রুল টানা → ডট → সাদা · grid → ruled → dots → plain"
          >
            {classroom.wallpaper === 'ruled'
              ? 'রুল টানা · Ruled'
              : classroom.wallpaper === 'dots'
                ? 'ডট · Dots'
                : classroom.wallpaper === 'plain'
                  ? 'সাদা পৃষ্ঠা · Plain'
                  : 'গ্রিড · Grid'}
          </button>
          <button
            className="ghost"
            onClick={() => report([classroom.apply({ kind: 'FIT_BOARD' })])}
            title="৫০–১০০ লাইন এক পাতায় · fit every written line onto one page (or say সব দেখাও / fit the board)"
          >
            {'এক পাতায় · Fit all'}
          </button>
          <button
            className="ghost"
            onClick={() => classroom.cycleLook()}
            title={'শিক্ষকের রূপ বদলাও · change the teacher look (or say শিক্ষকের রূপ বদলাও)'}
          >
            {`শিক্ষকের রূপ · ${classroom.teacherLook().en}`}
          </button>
          <button
            className="ghost"
            onClick={() => setAvatar3D(!avatar3d)}
            aria-pressed={avatar3d}
            title="Procedural 3D avatar (beta, off by default). Free, runs in this browser; the illustrated 2D teacher is used otherwise."
          >
            {avatar3d ? (supportsWebGL2() ? '3D avatar · on' : '3D avatar · no WebGL2') : '3D avatar · off'}
          </button>
          {/* a link, not window.open: when the popup is blocked the teacher's own view must survive */}
          <a className="ghost" href="?view=student" target="vclass-student" rel="noreferrer">
            Open student view
          </a>
          <button className="ghost" onClick={exportBoard} title="Download the visible board as an SVG">
            Export SVG
          </button>
          <button className="ghost" onClick={() => void exportBoardPng()} title="Download the visible board as a PNG">
            Export PNG
          </button>
          <button className="ghost" onClick={printBoard} title="Print the board; choose Save as PDF in the print dialog">
            Print / PDF
          </button>
          <label className="ghost file-button" title="Import a PNG, JPEG, WebP or PDF pages onto the board">
            ছবি · Image
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden onChange={(e) => importImage(e.currentTarget)} />
          </label>
          <button className="ghost" onClick={save}>Save</button>
          <button className="ghost" onClick={saveFile} title="Download this lesson as one file; works with no server">
            ফাইল · File
          </button>
          <label className="ghost file-button" title="Open a lesson file from this device">
            খুলুন · Open
            <input type="file" accept=".json,application/json" hidden onChange={(e) => void openFile(e.currentTarget)} />
          </label>
        </div>
      </header>

      <main className="layout">
        <section className="board-column">
          <BoardToolbar
            classroom={classroom}
            mode={boardMode}
            onFocus={() => setBoardMode((mode) => (mode === 'focus' ? 'normal' : 'focus'))}
            onMinimize={() => setBoardMode((mode) => (mode === 'min' ? 'normal' : 'min'))}
          />
          <Stage
            classroom={classroom}
            interactive
            avatarSelected={avatarSelected}
            onSelectObject={(id, additive) => {
              setAvatarSelected(false);
              if (additive && id) classroom.toggleSelection(id);
              else classroom.select(id ? [id] : []);
            }}
            onSelectRect={(rect) => classroom.selectInRect(rect)}
            onSelectLine={(id, lineIndex) => classroom.selectLine(id, lineIndex)}
            onRotateStart={() => classroom.beginRotate()}
            onRotate={(deg) => classroom.setRotation(deg)}
            onRotateEnd={() => classroom.endRotate()}
            onSelectAvatar={() => setAvatarSelected(true)}
            placing={classroom.placingSelection || classroom.placingWriteAt}
            writeCursor={classroom.writeAt}
            onBoardClick={(point) => {
              if (classroom.placingWriteAt) {
                classroom.placeWriteHere(point.x, point.y);
                return;
              }
              if (classroom.placingSelection) {
                classroom.placeSelectionAt(point.x, point.y);
                return;
              }
              setNoteDraft({ x: point.x, y: point.y, text: '' });
            }}
          >
            {noteDraft && (
              <div
                className="note-composer"
                style={{
                  left: `${(noteDraft.x / BOARD_WIDTH) * 100}%`,
                  top: `${(noteDraft.y / BOARD_HEIGHT) * 100}%`,
                }}
              >
                <input
                  autoFocus
                  value={noteDraft.text}
                  onChange={(e) => setNoteDraft({ ...noteDraft, text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') placeNote();
                    if (e.key === 'Escape') setNoteDraft(null);
                  }}
                  placeholder="সাইড নোট লিখুন…"
                  aria-label="Side note text"
                />
                <button className="primary" onClick={placeNote}>
                  বসাও · Add
                </button>
              </div>
            )}
          </Stage>
            <ObjectTools classroom={classroom} />
          <div className="board-footer">
            <span>
              {live.length} object{live.length === 1 ? '' : 's'} · avatar at ({Math.round(classroom.avatarView().x)},{' '}
              {Math.round(classroom.avatarView().y)}) · {classroom.avatarView().facing}
            </span>
            {savingState && <span className="hint">{savingState}</span>}
            {/* the teacher can read this out when something looks wrong: it names the page the phone loaded */}
            <span className="hint" title="build">{`v${buildStamp()}`}</span>
          </div>
        </section>

        <aside className="sidebar">
          <div className="panel">
            <h3>ক্লাস · class</h3>
            <div className="lesson-name">
              <span>নাম ও বিষয় — শিক্ষার্থীরা দেখবে · name and subject, students see this</span>
              <input
                value={classroom.title}
                maxLength={60}
                placeholder="নবম শ্রেণি — বিজ্ঞান · Class 9 Science"
                aria-label="Class name"
                onChange={(e) => classroom.setTitle(e.target.value)}
              />
              <input
                value={classroom.subject}
                maxLength={40}
                placeholder="বিষয় · subject"
                aria-label="Subject"
                onChange={(e) => classroom.setSubject(e.target.value)}
              />
            </div>
          </div>
          <VoicePanel
            recognitionLang={classroom.lang}
            onUtterance={(text) => {
              void classroom.sayWithAi(text).then(({ results, parse }) => report(results, parse.speech));
            }}
          />

          <div className="panel">
            <h3>শিক্ষকের ছবি · your photo</h3>
            <div className="lesson-name">
              <span>
                নিজের ছবি দিলে শিক্ষার্থীরা আপনাকেই দেখবে · your own photo, kept on this device
              </span>
              <div className="row">
                <label className="photo-pick">
                  {classroom.photo ? 'ছবি বদলান · change' : 'ছবি বাছুন · choose photo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="Teacher photo"
                    onChange={(e) => {
                      void onPhoto(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {classroom.photo && (
                  <button
                    type="button"
                    onClick={() => {
                      classroom.setPhoto('');
                      setPhotoBad(false);
                      setPhotoNote('আবার আঁকা শিক্ষক · back to the drawing');
                    }}
                  >
                    ছবি সরান · remove
                  </button>
                )}
              </div>
              {photoNote && <small className={photoBad ? 'photo-note warn' : 'photo-note'}>{photoNote}</small>}
              <div className="presence-switch" role="group" aria-label="শিক্ষক দেখানো · teacher on the student screen">
                <button
                  type="button"
                  className={!classroom.teacherHidden ? 'on' : ''}
                  aria-pressed={!classroom.teacherHidden}
                  onClick={() => classroom.setTeacherHidden(false)}
                >
                  দেখাও · show
                </button>
                <button
                  type="button"
                  className={classroom.teacherHidden ? 'on' : ''}
                  aria-pressed={classroom.teacherHidden}
                  onClick={() => classroom.setTeacherHidden(true)}
                >
                  লুকাও · hide
                </button>
              </div>
              <small className="presence-note">
                {classroom.teacherHidden
                  ? 'ছাত্ররা শিক্ষক দেখবে না, কিন্তু বোর্ডে লেখা ও আপনার কণ্ঠ শুনবে · students see the board and hear you, no figure'
                  : classroom.photo
                    ? 'ছাত্ররা আপনার ছবিকেই শিক্ষক হিসেবে দেখছে · students see your own photo'
                    : 'ছাত্ররা আঁকা শিক্ষক দেখছে · students see the illustrated teacher'}
              </small>
            </div>
          </div>
          <div className="panel">
            <h3>Teacher speech</h3>
            <div className="row">
              <input
                value={utterance}
                onChange={(e) => setUtterance(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder="প্রথমে সমীকরণটি লিখে নিই…"
                aria-label="Teacher utterance"
              />
              <button className="primary" onClick={send}>Send</button>
            </div>
            <div className="row">
              <button className={listening ? 'rec on' : 'rec'} onClick={toggleMic}>
                {listening ? '● Listening' : '◉ Mic'}
              </button>
              <small>Mic uses the browser speech API (needs network). Offline: type the sentence.</small>
            </div>
            {lastResult && (
              <div className={lastResult.ok ? 'result ok' : 'result bad'}>
                {lastResult.speech && <span className="speech-kind">{lastResult.speech}</span>}
                {lastResult.text}
              </div>
            )}
          </div>

          <SharePanel />
          <AttendancePanel />
          <HomeworkPanel />
          <AssessmentPanel />
          <HandsPanel />
          <ClassFeed />

          <div className="panel">
            <h3>Writing</h3>
            <div className="grid2">
              {QUICK.map((q) => (
                <button key={q.label} onClick={() => report([classroom.apply(q.action)])}>
                  {q.label}
                </button>
              ))}
            </div>
            <div className="row">
              <button onClick={() => report([classroom.apply({ kind: 'ERASE_LAST_LINE' })])}>Erase last line</button>
              <button onClick={() => classroom.clearBoard()}>বোর্ড মুছো · Clear board</button>
            </div>
          </div>

          <div className="panel">
            <h3>Mathematics</h3>
            <div className="row">
              <input value={mathInput} onChange={(e) => setMathInput(e.target.value)} placeholder="x^2 + 5x + 6 = 0" aria-label="Expression" />
            </div>
            <div className="grid3">
              {(['solve', 'simplify', 'expand', 'factor', 'evaluate', 'mean', 'median', 'mode', 'gcd', 'lcm', 'percent'] as const).map((op) => (
                <button
                  key={op}
                  onClick={() => {
                    void classroom.runMathActionWithAi(op, mathInput.trim() || null).then((res) => report([res]));
                  }}
                >
                  {op}
                </button>
              ))}
              {(['differentiate', 'integrate'] as const).map((op) => (
                <button
                  key={op}
                  disabled={ai !== 'ready'}
                  title={ai === 'ready' ? 'SymPy, on this machine' : 'needs the local AI service'}
                  onClick={() => {
                    void classroom.runMathActionWithAi(op, mathInput.trim() || null).then((res) => report([res]));
                  }}
                >
                  {op}
                </button>
              ))}
            </div>
            <small>
              engine check: {mathInput.trim() ? (runMath('simplify', mathInput).ok ? 'parses' : 'cannot parse') : 'idle'} ·{' '}
              {ai === 'ready' ? 'AI service: SymPy on this machine' : ai === 'checking' ? 'AI service: checking…' : 'offline engine only (exact rationals)'}
              {classroom.getMathEngine() === 'sympy' ? ' · last answer: SymPy' : ''}
            </small>
          </div>

          <div className="panel">
            <h3>Avatar</h3>
            <div className="grid5">
              {MOVES.map((m) => (
                <button key={m.dir} onClick={() => classroom.moveAvatar(m.dir)}>{m.label}</button>
              ))}
            </div>
            <div className="row">
              <button onClick={() => report([classroom.apply({ kind: 'ROTATE', direction: 'left' })])}>⟲</button>
              <button onClick={() => report([classroom.apply({ kind: 'ROTATE', direction: 'right' })])}>⟳</button>
              <small>or drag the avatar on the board</small>
            </div>
          </div>

          <CommandsPanel
            book={book}
            onChange={(commands) => classroom.setCommands(commands)}
            onSync={() => void runSync()}
            syncNote={syncNote}
            lang={classroom.lang}
          />

          <ReplayPanel classroom={classroom} tape={tape.current} />

          <SystemCard />
            <ModelsCard />
          <TeacherCamera onPresenting={(on) => classroom.setPresenting(on)} />
          <RecordingPanel />
          <SpeechCard lang={classroom.lang} />
          <div className="panel">
            <h3>Session</h3>
            <small className="store-note">
              {store === 'sqlite'
                ? 'Classes are saved to this computer (SQLite) — they survive clearing the browser.'
                : store === 'browser'
                  ? 'Classes are saved in this browser. Start vclass-server to keep them in SQLite on disk.'
                  : 'Checking where classes are saved…'}
            </small>
            <label className="lesson-name">
              <span>এই ক্লাসের নাম · lesson name</span>
              <input
                value={lessonName}
                onChange={(e) => setLessonName(e.target.value)}
                placeholder="যেমন: ত্রিকোণমিতি — অধ্যায় ৮"
                maxLength={120}
              />
            </label>
            <div className="lesson-filing">
              <label>
                <span>বিষয় · subject</span>
                <input
                  value={lessonSubject}
                  onChange={(e) => setLessonSubject(e.target.value)}
                  placeholder="গণিত"
                  maxLength={80}
                />
              </label>
              <label>
                <span>শ্রেণি · level</span>
                <input
                  value={lessonLevel}
                  onChange={(e) => setLessonLevel(e.target.value)}
                  placeholder="নবম শ্রেণি"
                  maxLength={80}
                />
              </label>
              <label>
                <span>অধ্যায় · chapter</span>
                <input
                  value={lessonChapter}
                  onChange={(e) => setLessonChapter(e.target.value)}
                  placeholder="সমীকরণ"
                  maxLength={80}
                />
              </label>
            </div>
            <div className="lesson-tools">
              <button className="primary" onClick={() => void save()}>
                Save lesson
              </button>
              <input
                className="lesson-search"
                value={lessonQuery}
                onChange={(e) => setLessonQuery(e.target.value)}
                placeholder="খুঁজুন · find a lesson"
                aria-label="find a saved lesson"
              />
            </div>
            <div className="sessions">
              {sessions.length === 0 && <small>No saved lessons yet. Name this class and press Save lesson.</small>}
              {sessions.length > 0 && filterLessons(sessions, lessonQuery).length === 0 && (
                <small>Nothing matches “{lessonQuery}”.</small>
              )}
              {filterLessons(sessions, lessonQuery).map((s) => (
                <div key={s.id} className="session-row">
                  <button className="session" onClick={() => void load(s.id)} title="open this lesson">
                    <strong>{s.title}</strong>
                    <span>
                      {[filingLabel(s), whenLabel(s.updatedAt)].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                  <button
                    className="session-delete"
                    onClick={() => void remove(s.id, s.title)}
                    title="delete this lesson"
                    aria-label={`delete ${s.title}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="panel log">
            <h3>Activity</h3>
            {classroom.log.slice(-7).reverse().map((e, i) => (
              <div key={i} className={`logline ${e.kind}`}>
                <span>{e.message}</span>
                {e.transcript && <em>“{e.transcript}”</em>}
              </div>
            ))}
          </div>
        </aside>
      </main>
      <footer className="disclosure">Instructor is an AI-generated virtual teacher. Controls shown here are teacher-only.</footer>
    </div>
  );
}

function stateLabel(state: string): string {
  switch (state) {
    case 'IDLE':
      return 'Idle';
    case 'WRITING':
      return 'Writing';
    case 'PAUSED':
      return 'Paused';
    case 'RESUMING':
      return 'Resuming';
    case 'COMPLETED':
      return 'Completed';
    default:
      return state;
  }
}
