import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyProfile, fetchSystemReport } from '../system';
import { readPointerHints, touchFirst } from '../engine/device';
import { buildStamp } from '../build-stamp';
import { downloadLesson, LessonFileError, parseLessonFile, toLessonFile } from '../engine/lesson-file';
import { runMath } from '../engine/math';
import { BOARD_HEIGHT, BOARD_WIDTH, type ActionResult } from '../engine/types';
import { forgetClassBook, loadClassBook, saveClassBook } from '../cloud-store';
import { BACKUP_MAX_BYTES, deleteSession, exportSessions, importSessions, listSessions, loadResume, loadSession, saveResume, saveSession, storeKind, type StoreKind } from '../persist';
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
import { MarkSheetPanel } from '../components/MarkSheetPanel';
import { RecordingPanel } from '../components/RecordingPanel';
import { QuestionBankPanel } from '../components/QuestionBankPanel';
import { PageSorterPanel } from '../components/PageSorterPanel';
import { ManipulativesPanel } from '../components/ManipulativesPanel';
import { RosterPanel } from '../components/RosterPanel';
import { GradebookPanel } from '../components/GradebookPanel';
import { RoomSwitcher } from '../components/RoomSwitcher';
import { ReplayPanel } from '../components/ReplayPanel';
import { SystemCard } from '../components/SystemCard';
import { ModelsCard } from '../components/ModelsCard';
import { VoicePanel } from '../components/VoicePanel';
import { SpeechCard } from '../components/SpeechCard';
import { TeacherCamera } from '../components/TeacherCamera';
import { BoardToolbar } from '../components/BoardToolbar';
import { ClassTimer } from '../components/ClassTimer';
import { lockOffline } from '../engine/offline-lock';
import { printPageNative, saveText } from '../save-file';
import { BoardDock } from '../components/BoardDock';
import { BoardNavigator } from '../components/BoardNavigator';
import { createTape } from '../replay';
import { downloadBoardPng, downloadBoardSvg } from '../board-export';
import { pdfPageImages, type PageBoxes } from '../pdf-import';
import { saveBookText } from '../engine/book-text';
import { pptxPageImages } from '../pptx-import';
import { docxPageImages } from '../docx-import';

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
  // the room this teacher is publishing to, so the roll and the student card agree on the key
  const roomName = useMemo(
    () => readRelayConfig()?.room ?? new URLSearchParams(window.location.search).get('room') ?? 'classroom',
    [],
  );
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
  const [savingState, setSavingState] = useState<string>('');
  const [bookBusy, setBookBusy] = useState('');
  /** normal, full-screen board, or a slim bar while the teacher uses the panels. */
  const [boardMode, setBoardMode] = useState<'normal' | 'focus' | 'min'>('focus');
  const [panelOpen, setPanelOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);

  // One menu at a time, the way a desktop menu bar behaves: a press anywhere else closes the flyout.
  useEffect(() => {
    const closeMenus = (event: PointerEvent) => {
      document.querySelectorAll<HTMLDetailsElement>('details.board-menu[open], details.board-task-menu[open]').forEach((details) => {
        if (!details.contains(event.target as Node)) details.removeAttribute('open');
      });
    };
    document.addEventListener('pointerdown', closeMenus, true);
    return () => document.removeEventListener('pointerdown', closeMenus, true);
  }, []);
  const toggleFocus = useCallback(async () => {
    if (boardMode === 'focus') {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setBoardMode('normal');
      return;
    }
    setBoardMode('focus');
    // CSS fills the viewport even where the Fullscreen API is absent (Android WebView).
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen().catch(() => undefined);
    }
  }, [boardMode]);
  const toggleMinimize = useCallback(async () => {
    if (boardMode === 'min') {
      setBoardMode('normal');
      return;
    }
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    setBoardMode('min');
  }, [boardMode]);
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setBoardMode((mode) => (mode === 'focus' ? 'normal' : mode));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);
  // The board is local; the share link, the saved class and the student relay are not. A teacher who
  // opens the copy packed inside the app deserves to know which half is missing and why.
  const [offline, setOffline] = useState(offlineProp ?? false);
  const sync = useRef<SyncChannel | null>(null);
  const publishTimer = useRef<number | null>(null);
  const relay = useRef<Publisher | null>(null);
  const tape = useRef(createTape(300));
  const recognition = useRef<{ stop: () => void } | null>(null);
  const backupInput = useRef<HTMLInputElement | null>(null);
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

  // a drag changes the board without a command, so the view follows the classroom's own revision
  const [revision, setRevision] = useState(() => classroom.getRevision());
  useEffect(() => classroom.subscribe(() => setRevision(classroom.getRevision())), [classroom]);


  // an auto book turns its own pages; the snapshot carries the page to every student
  useEffect(() => {
    if (!classroom.book?.auto) return;
    const timer = window.setInterval(() => classroom.bookNext(), 5000);
    return () => window.clearInterval(timer);
  }, [classroom, classroom.book?.auto, classroom.book?.pages.length]);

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

  const backupAll = async () => {
    try {
      const backup = await exportSessions();
      if (backup.sessions.length === 0) {
        setSavingState('ব্যাকআপ করার মতো সেভ করা ক্লাস নেই · no saved lessons to back up');
        return;
      }
      await saveText(
        JSON.stringify(backup),
        `v-class-backup-${new Date().toISOString().slice(0, 10)}.json`,
      );
      setSavingState(`ব্যাকআপ সেভ হয়েছে · ${backup.sessions.length} lesson(s) backed up`);
    } catch (e) {
      setSavingState(`ব্যাকআপ ব্যর্থ · backup failed: ${(e as Error).message}`);
    }
  };

  const restoreAll = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > BACKUP_MAX_BYTES) {
      setSavingState('ব্যাকআপ ফাইল বড় · that backup file is too large');
      return;
    }
    try {
      const result = await importSessions(JSON.parse(await file.text()));
      setSessions(await listSessions());
      setSavingState(
        `পুনরুদ্ধার হয়েছে · ${result.imported} lesson(s) restored${result.skipped ? `, ${result.skipped} skipped` : ''}`,
      );
    } catch (e) {
      setSavingState(`পুনরুদ্ধার ব্যর্থ · restore failed: ${(e as Error).message}`);
    }
  };

  const saveToServer = async () => {
    try {
      const backup = await exportSessions();
      if (backup.sessions.length === 0) {
        setSavingState('সার্ভারে রাখার মতো সেভ করা ক্লাস নেই · no saved lessons to put on the server');
        return;
      }
      const saved = await saveClassBook(backup);
      setSavingState(
        saved
          ? `সার্ভারে রাখা হয়েছে · ${saved.sessions} lesson(s) on the class server`
          : 'এই ক্লাসের সার্ভারে রাখার জায়গা নেই · this class has no server store',
      );
    } catch (e) {
      setSavingState(`সার্ভারে রাখা যায়নি · save to server failed: ${(e as Error).message}`);
    }
  };

  const takeFromServer = async () => {
    try {
      const raw = await loadClassBook();
      if (!raw) {
        setSavingState('সার্ভারে কোনো ক্লাস ফাইল নেই · the server has no class book for this class');
        return;
      }
      const result = await importSessions(raw);
      setSessions(await listSessions());
      setSavingState(
        `সার্ভার থেকে নেওয়া হয়েছে · ${result.imported} lesson(s) taken from the server${result.skipped ? `, ${result.skipped} skipped` : ''}`,
      );
    } catch (e) {
      setSavingState(`সার্ভার থেকে আনা যায়নি · take from server failed: ${(e as Error).message}`);
    }
  };

  const clearOnServer = async () => {
    if (!globalThis.confirm?.('সার্ভারের ক্লাস ফাইলটি মুছে ফেলবেন? · delete this class\'s copy from the server?')) return;
    try {
      const done = await forgetClassBook();
      setSavingState(
        done ? 'সার্ভারের কপি মুছে গেল · the server copy is gone' : 'সার্ভারে কোনো কপি ছিল না · there was no server copy',
      );
    } catch (e) {
      setSavingState(`সার্ভারের কপি মোছা যায়নি · clearing the server copy failed: ${(e as Error).message}`);
    }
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

  const openLessonFile = async (file: File) => {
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

  const openFile = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (file) void openLessonFile(file);
  };

  const importImageFile = (file: File) => {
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

  const importImage = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (file) importImageFile(file);
  };

  const importBook = async (file: File) => {
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const pptx = /\.pptx$/i.test(file.name) || /presentationml\.presentation/i.test(file.type);
    const docx = /\.docx$/i.test(file.name) || /wordprocessingml\.document/i.test(file.type);
    if (!pdf && !pptx && !docx) {
      setSavingState('PDF, DOCX বা PPTX দিন · choose a PDF, DOCX or PPTX file');
      return;
    }
    const limit = pdf ? 20 : 40;
    if (file.size > limit * 1024 * 1024) {
      setSavingState(`${pdf ? 'PDF' : docx ? 'DOCX' : 'PPTX'} ${limit} MB-এর বেশি · file is larger than ${limit} MB`);
      return;
    }
    setBookBusy(pdf ? 'PDF খুলছি…' : docx ? 'DOCX খুলছি…' : 'PPTX খুলছি…');
    setSavingState('');
    try {
      const texts: string[] = [];
      const boxes: (PageBoxes | null)[] = [];
      const pages = pdf
        ? await pdfPageImages(file, undefined, texts, undefined, boxes)
        : docx
          ? await docxPageImages(file, undefined, texts)
          : await pptxPageImages(file, undefined, texts);
      const title = file.name.replace(/\.(pdf|pptx|docx)$/i, '');
      const result = classroom.addBook(pdf ? 'pdf' : docx ? 'docx' : 'pptx', title, pages, 'center');
      if (result instanceof Error) setSavingState(`বই খোলা যায়নি · could not open the book: ${result.message}`);
      else {
        // the search index is a teacher aid on this device; a book without a text layer simply has none
        const indexed = saveBookText(result.id, texts, pdf ? boxes : undefined);
        setSavingState(
          `${pages.length}টি পাতা বই হিসেবে যোগ হয়েছে · ${pages.length} page(s) opened as a book${indexed ? ' · বইয়ে খোঁজা যাবে · searchable' : ''}`,
        );
      }
    } catch (e) {
      setSavingState(`বই পড়া যায়নি · could not read the book: ${(e as Error).message}`);
    } finally {
      setBookBusy('');
    }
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

  const printBoard = () => {
    if (!printPageNative()) window.print();
  };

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
      <header className="topbar teacher-topbar">
        <div className="brand">
          <span className="logo">V</span>
          <div>
            <strong>V-Class</strong>
            <span className="sub">Teacher Control View</span>
          </div>
        </div>
        <div className="teacher-class">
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
        <div className="topbar-right">
          <span className={`chip topbar-state state-${writing.toLowerCase()}`}>{stateLabel(writing)}</span>
          {offline && (
            <span
              className="chip offline topbar-offline"
              title="৩০ দিনের জন্য খোলা; আনইনস্টল করলে আবার পাসওয়ার্ড লাগবে · open for 30 days; uninstalling asks again"
            >
              অফলাইন · offline · সংরক্ষিত
            </span>
          )}
          <div className="seg" role="group" aria-label="Language">
            {(['bn', 'en', 'mixed'] as const).map((l) => (
              <button key={l} className={classroom.lang === l ? 'on' : ''} onClick={() => classroom.apply({ kind: 'SET_LANG', lang: l })}>
                {l === 'bn' ? 'বাংলা' : l === 'en' ? 'English' : 'Mixed'}
              </button>
            ))}
          </div>
          <details className="header-menu">
            <summary>লেসন · Lesson</summary>
            <div className="header-menu-pop">
              <div className="header-class-fields">
                <input
                  value={classroom.title}
                  maxLength={60}
                  placeholder="নবম শ্রেণি — বিজ্ঞান · Class 9 Science"
                  aria-label="Class name (menu)"
                  onChange={(e) => classroom.setTitle(e.target.value)}
                />
                <input
                  value={classroom.subject}
                  maxLength={40}
                  placeholder="বিষয় · subject"
                  aria-label="Subject (menu)"
                  onChange={(e) => classroom.setSubject(e.target.value)}
                />
              </div>
              <button type="button" onClick={saveFile} title="Download this lesson as one file; works with no server">ফাইল · Lesson file</button>
              <label className="file-button" title="Open a lesson file from this device">
                খুলুন · Open
                <input type="file" accept=".json,application/json" hidden onChange={(e) => void openFile(e.currentTarget)} />
              </label>
              {offline && (
                <button
                  type="button"
                  title="এখনই লক করুন; আবার পাসওয়ার্ড লাগবে · lock now; the password is asked again"
                  onClick={() => {
                    lockOffline();
                    window.location.reload();
                  }}
                >
                  🔒 লক করুন · Lock offline
                </button>
              )}
              <span className="header-menu-sep" />
              <button type="button" onClick={exportBoard} title="Download the visible board as an SVG">Export SVG</button>
              <button type="button" onClick={() => void exportBoardPng()} title="Download the visible board as a PNG">Export PNG</button>
              <button type="button" onClick={printBoard} title="Print the board; choose Save as PDF">Print / PDF</button>
              <label className="file-button" title="Import a PNG, JPEG or WebP onto the board">
                ছবি · Image
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => importImage(e.currentTarget)} />
              </label>
            </div>
          </details>
          <a className="ghost teacher-student-link" href="?view=student" target="vclass-student" rel="noreferrer">
            শিক্ষার্থী · Student
          </a>
          <a className="ghost teacher-panel-link" href="#teacher-panels">
            প্যানেল · Panels
          </a>
        </div>
      </header>

      <main className="layout">
        <section className="board-column">
          <BoardToolbar
            classroom={classroom}
            onBookFile={(file) => void importBook(file)}
            bookBusy={bookBusy}
            onTimer={() => setTimerOpen((open) => !open)}
          />
          <div className="board-stage-wrap">
          <Stage
            classroom={classroom}
            interactive
            onSelectObject={(id, additive) => {
              if (additive && id) classroom.toggleSelection(id);
              else classroom.select(id ? [id] : []);
            }}
            onSelectRect={(rect, additive) => classroom.selectInRect(rect, additive)}
            onSelectLine={(id, lineIndex) => classroom.selectLine(id, lineIndex)}
            onRotateStart={() => classroom.beginRotate()}
            onRotate={(deg) => classroom.setRotation(deg)}
            onRotateBy={(deg) => classroom.rotateSelectionBy(deg)}
            onRotateEnd={() => classroom.endRotate()}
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
            <BoardNavigator classroom={classroom} />
            {timerOpen && <ClassTimer onClose={() => setTimerOpen(false)} />}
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
          </div>
          <BoardDock
            classroom={classroom}
            mode={boardMode}
            panelsOpen={panelOpen}
            onPanels={() => setPanelOpen((open) => !open)}
            onFocus={() => void toggleFocus()}
            onMinimize={() => void toggleMinimize()}
            offline={offline}
            onLockOffline={() => {
              lockOffline();
              window.location.reload();
            }}
            onSaveLesson={saveFile}
            onOpenLesson={(file) => void openLessonFile(file)}
            onExportSvg={() => void exportBoard()}
            onExportPng={() => void exportBoardPng()}
            onPrint={printBoard}
            onImage={(file) => importImageFile(file)}
          />
          <div className="board-footer">
            <span>
              {live.length} object{live.length === 1 ? '' : 's'} · {Math.round(classroom.boardScroll)} px scroll
            </span>
            {savingState && <span className="hint">{savingState}</span>}
            <span className="hint" title="build">{`v${buildStamp()}`}</span>
          </div>
        </section>

        <aside className={`sidebar${panelOpen ? ' panel-drawer-open' : ''}`} id="teacher-panels" aria-hidden={!panelOpen && boardMode === 'focus'}>
          <div className="panel-drawer-head">
            <strong>টুল ও প্যানেল · Tools &amp; panels</strong>
            <button type="button" className="panel-drawer-close" onClick={() => setPanelOpen(false)} aria-label="প্যানেল বন্ধ · close panels">
              ×
            </button>
          </div>
          <VoicePanel
            recognitionLang={classroom.lang}
            onUtterance={(text) => {
              void classroom.sayWithAi(text).then(({ results, parse }) => report(results, parse.speech));
            }}
          />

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

          <RoomSwitcher classroom={classroom} />
          <SharePanel />
          <AttendancePanel />
          <MarkSheetPanel />
          <HomeworkPanel />
          <AssessmentPanel />
          <HandsPanel />
          <ClassFeed />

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
              {(['differentiate', 'integrate', 'det', 'inverse', 'rank', 'dot', 'cross', 'magnitude', 'unit', 'angle', 'limit', 'series', 'trig'] as const).map((op) => (
                <button
                  key={op}
                  disabled={ai !== 'ready' && ['differentiate', 'integrate', 'limit', 'series', 'trig'].includes(op)}
                  title={['differentiate', 'integrate', 'limit', 'series', 'trig'].includes(op) ? (ai === 'ready' ? 'SymPy, on this machine' : 'needs the local AI service') : 'offline engine'}
                  onClick={() => {
                    void classroom.runMathActionWithAi(op, mathInput.trim() || null).then((res) => report([res]));
                  }}
                >
                  {op}
                </button>
              ))}
            </div>
            <small>
              det / inverse: <code>1,2;3,4</code> · dot / cross: <code>1,2,3;4,5,6</code> · limit:{' '}
              <code>sin(x)/x; x=0</code> · series: <code>sin(x); x=0; 6</code>
              <br />
            </small>
            <small>
              engine check: {mathInput.trim() ? (runMath('simplify', mathInput).ok ? 'parses' : 'cannot parse') : 'idle'} ·{' '}
              {ai === 'ready' ? 'AI service: SymPy on this machine' : ai === 'checking' ? 'AI service: checking…' : 'offline engine only (exact rationals)'}
              {classroom.getMathEngine() === 'sympy' ? ' · last answer: SymPy' : ''}
            </small>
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
          <TeacherCamera onPresenting={(on) => classroom.setPresenting(on)} classroom={classroom} />
          <RecordingPanel />
          <PageSorterPanel classroom={classroom} />
          <ManipulativesPanel classroom={classroom} />
          <RosterPanel classroom={classroom} room={roomName} />
          <GradebookPanel room={roomName} />
          <QuestionBankPanel classroom={classroom} />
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
              <button onClick={() => void backupAll()} title="download every saved lesson as one JSON file">
                ব্যাকআপ · Backup all
              </button>
              <button onClick={() => backupInput.current?.click()} title="restore lessons from a V-Class backup file">
                পুনরুদ্ধার · Restore
              </button>
              <button onClick={() => void saveToServer()} title="put every saved lesson on this class's own server">
                ☁ সার্ভারে রাখুন · Save to server
              </button>
              <button onClick={() => void takeFromServer()} title="take the lessons this class saved on its server">
                ☁ সার্ভার থেকে নিন · From server
              </button>
              <button onClick={() => void clearOnServer()} title="delete this class's copy from its server">
                ☁ মুছুন · Clear server
              </button>
              <input
                ref={backupInput}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => void restoreAll(e.currentTarget)}
              />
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
      <footer className="disclosure">The teacher's own voice and writing are the lesson. Controls shown here are teacher-only.</footer>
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
