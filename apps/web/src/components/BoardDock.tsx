import { useState, type ReactNode } from 'react';
import type { Classroom } from '../engine/classroom';
import { ObjectTools } from './ObjectTools';

type BoardMode = 'normal' | 'focus' | 'min';

function closeTask(event: { currentTarget: HTMLElement }) {
  event.currentTarget.closest('details')?.removeAttribute('open');
}

function TaskMenu({ icon, label, title, children }: { icon: string; label: string; title: string; children: ReactNode }) {
  return (
    <details className="board-task-menu">
      <summary title={title} aria-label={title}>
        <span className="task-icon" aria-hidden="true">{icon}</span>
        <span className="task-label">{label}</span>
      </summary>
      <div className="board-task-pop">{children}</div>
    </details>
  );
}

function TaskButton({ onClick, disabled, title, children }: { onClick: () => void; disabled?: boolean; title: string; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={(event) => {
        onClick();
        closeTask(event);
      }}
    >
      {children}
    </button>
  );
}

/**
 * The bottom taskbar: a Windows 11-style strip of compact menus, never a scrolling row of controls.
 * Page, zoom, view and the selected block each open above the bar, so the teacher can reach everything
 * with one tap while the class is running.
 */
export function BoardDock({
  classroom,
  mode,
  panelsOpen = false,
  onPanels = () => undefined,
  onFocus,
  onMinimize,
  offline = false,
  onLockOffline,
  onSaveLesson,
  onOpenLesson,
  onExportSvg,
  onExportPng,
  onPrint,
  onImage,
}: {
  classroom: Classroom;
  mode: BoardMode;
  panelsOpen?: boolean;
  onPanels?: () => void;
  onFocus: () => void;
  onMinimize: () => void;
  offline?: boolean;
  onLockOffline?: () => void;
  onSaveLesson?: () => void;
  onOpenLesson?: (file: File) => void;
  onExportSvg?: () => void;
  onExportPng?: () => void;
  onPrint?: () => void;
  onImage?: (file: File) => void;
}) {
  const scroll = classroom.boardScroll;
  const max = Math.max(0, classroom.maxBoardScroll);
  const viewHeight = classroom.boardView.h;
  const page = max + viewHeight;
  const top = Math.round(scroll);
  const bottom = Math.round(Math.min(page, scroll + viewHeight));
  const zoom = classroom.boardZoom;
  const selected = classroom.selected.length;
  const [names, setNames] = useState(() => {
    try {
      return localStorage.getItem('vclass.picker.names') ?? '';
    } catch {
      return '';
    }
  });
  const [picked, setPicked] = useState('');
  const [groupSize, setGroupSize] = useState(3);
  const [groups, setGroups] = useState<string[][]>([]);
  const parseNames = () => names.split(/[\n,]+/).map((name) => name.trim()).filter(Boolean);
  const pickStudent = () => {
    const list = parseNames();
    if (list.length === 0) {
      setPicked('নাম লিখুন · add some names first');
      return;
    }
    setPicked(list[Math.floor(Math.random() * list.length)]);
  };
  const makeGroups = () => {
    const list = parseNames();
    if (list.length === 0) {
      setPicked('নাম লিখুন · add some names first');
      return;
    }
    const shuffled = [...list];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const size = Math.max(2, Math.min(8, Math.round(groupSize) || 2));
    const next: string[][] = [];
    for (let i = 0; i < shuffled.length; i += size) next.push(shuffled.slice(i, i + size));
    setGroups(next);
    setPicked('');
  };
  const saveNames = (value: string) => {
    setNames(value);
    try {
      localStorage.setItem('vclass.picker.names', value);
    } catch {
      /* a private window may refuse storage; the picker still works for this lesson */
    }
  };

  return (
    <div className={`board-dock${mode === 'focus' ? ' board-dock-focus' : ''}`}>
      <div className="board-taskbar" role="toolbar" aria-label="বোর্ড টাস্কবার · board taskbar">
        <button
          type="button"
          className={`board-task-start${panelsOpen ? ' on' : ''}`}
          onClick={onPanels}
          aria-expanded={panelsOpen}
          title="সব টুল ও প্যানেল · all tools and panels"
        >
          <span className="task-icon" aria-hidden="true">⊞</span>
          <span className="task-label">মেনু · Menu</span>
        </button>

        <TaskMenu icon="🏫" label="ক্লাস · Class" title="শ্রেণি, ভাষা, ফাইল ও শিক্ষার্থী · class, language, files and students">
          <div className="board-task-head">
            <strong>শ্রেণি · class</strong>
            <span>{offline ? 'অফলাইন · offline' : 'সার্ভার · server'}</span>
          </div>
          <label className="board-task-field">
            <span>শ্রেণি · class</span>
            <input
              value={classroom.title}
              maxLength={60}
              placeholder="নবম শ্রেণি — বিজ্ঞান · Class 9 Science"
              onChange={(event) => classroom.setTitle(event.target.value)}
            />
          </label>
          <label className="board-task-field">
            <span>বিষয় · subject</span>
            <input
              value={classroom.subject}
              maxLength={40}
              placeholder="বিষয় · subject"
              onChange={(event) => classroom.setSubject(event.target.value)}
            />
          </label>
          <div className="board-task-row">
            {(['bn', 'en', 'mixed'] as const).map((lang) => (
              <TaskButton
                key={lang}
                onClick={() => classroom.apply({ kind: 'SET_LANG', lang })}
                title={lang === 'bn' ? 'বাংলা' : lang === 'en' ? 'English' : 'মিশ্র · mixed'}
              >
                {classroom.lang === lang ? '● ' : ''}{lang === 'bn' ? 'বাংলা' : lang === 'en' ? 'English' : 'Mixed'}
              </TaskButton>
            ))}
          </div>
          <a className="board-task-link" href="?view=student" target="vclass-student" rel="noreferrer">
            শিক্ষার্থী · Student
          </a>
          <div className="board-task-row">
            {onSaveLesson && <TaskButton onClick={onSaveLesson} title="পাঠ ফাইল সেভ করুন · save the lesson file">💾 Lesson file</TaskButton>}
            {onOpenLesson && (
              <label className="board-task-file" title="পাঠ ফাইল খুলুন · open a lesson file">
                📂 Open
                <input
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) onOpenLesson(file);
                    event.currentTarget.closest('details')?.removeAttribute('open');
                  }}
                />
              </label>
            )}
          </div>
          <div className="board-task-row">
            {onExportSvg && <TaskButton onClick={onExportSvg} title="SVG নামান · export SVG">SVG</TaskButton>}
            {onExportPng && <TaskButton onClick={onExportPng} title="PNG নামান · export PNG">PNG</TaskButton>}
            {onPrint && <TaskButton onClick={onPrint} title="প্রিন্ট বা PDF · print or PDF">Print</TaskButton>}
            {onImage && (
              <label className="board-task-file" title="ছবি যোগ করুন · add an image">
                🖼 Image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) onImage(file);
                    event.currentTarget.closest('details')?.removeAttribute('open');
                  }}
                />
              </label>
            )}
          </div>
          {offline && onLockOffline && (
            <TaskButton onClick={onLockOffline} title="এখনই লক করুন · lock offline now">🔒 Lock offline</TaskButton>
          )}
        </TaskMenu>

        <TaskMenu icon="▤" label="পাতা · Page" title="বোর্ডের পাতা · the written page">
          <div className="board-task-head">
            <strong>পাতা · page</strong>
            <span>{top}–{bottom} / {Math.round(page)}</span>
          </div>
          <div className="board-task-row">
            <TaskButton onClick={() => classroom.scrollBoardTo(0)} disabled={scroll <= 0} title="একদম উপরে · top of the written page">⤒</TaskButton>
            <TaskButton onClick={() => classroom.scrollBoardBy(-220)} disabled={scroll <= 0} title="উপরে · see the writing above">↑</TaskButton>
            <TaskButton onClick={() => classroom.scrollBoardBy(220)} disabled={scroll >= max} title="নিচে · see the writing below">↓</TaskButton>
            <TaskButton onClick={() => classroom.scrollBoardTo(max)} disabled={scroll >= max} title="শেষ লেখা · latest writing">⤓</TaskButton>
          </div>
          <label className="board-task-range" title="বোর্ডের কোথায় আছেন · drag through the written page">
            <input
              type="range"
              min={0}
              max={max}
              step={10}
              value={Math.min(scroll, max)}
              onChange={(e) => classroom.scrollBoardTo(Number(e.target.value))}
              aria-label="বোর্ড স্ক্রল · board scroll"
            />
          </label>
        </TaskMenu>

        <TaskMenu icon="⛶" label={`${Math.round(zoom * 100)}%`} title="বড়-ছোট · zoom">
          <div className="board-task-row">
            <TaskButton onClick={() => classroom.zoomBoardAt(1 / 1.2)} title="ছোট · zoom out">−</TaskButton>
            <TaskButton onClick={() => classroom.resetBoardView()} title="১০০% ও শুরুতে · reset to 100%">১০০%</TaskButton>
            <TaskButton onClick={() => classroom.zoomBoardAt(1.2)} title="বড় · zoom in">+</TaskButton>
          </div>
          <TaskButton onClick={() => classroom.apply({ kind: 'FIT_BOARD' })} title="পুরো পাতা এক স্ক্রিনে · fit all writing">এক পাতায় · Fit all</TaskButton>
        </TaskMenu>

        <TaskMenu icon="👥" label="বাছাই · Pick" title="শিক্ষার্থী বাছাই · pick a student at random">
          <div className="board-task-head">
            <strong>কে উত্তর দেবে? · who answers?</strong>
          </div>
          <textarea
            className="board-task-names"
            value={names}
            onChange={(e) => saveNames(e.target.value)}
            placeholder="প্রতি লাইনে একটি নাম · one name per line"
            aria-label="শিক্ষার্থীর নাম · student names"
          />
          <label className="board-task-range" title="একটি দলে কতজন · students per group">
            <span>দলে · per group</span>
            <input
              type="number"
              min={2}
              max={8}
              value={groupSize}
              onChange={(event) => setGroupSize(Number(event.target.value))}
              aria-label="দলের আকার · group size"
            />
          </label>
          <div className="board-task-row">
            <TaskButton onClick={pickStudent} title="এলোমেলোভাবে বাছাই · pick at random">🎲 Pick</TaskButton>
            <TaskButton onClick={makeGroups} title="শিক্ষার্থীদের দলে ভাগ করুন · make random groups">👥 Groups</TaskButton>
            <TaskButton onClick={() => { setPicked(''); setGroups([]); }} title="নাম মুছুন · clear the pick">Clear</TaskButton>
          </div>
          {picked && <div className="board-task-picked" role="status">{picked}</div>}
          {groups.map((group, index) => (
            <div className="board-task-picked" key={`group-${index}`} role="status">
              দল {index + 1} · Group {index + 1}: {group.join(' · ')}
            </div>
          ))}
        </TaskMenu>

        <TaskMenu icon="◉" label="স্পট · Spot" title="স্পটলাইট · light one part of the board">
          <div className="board-task-row">
            <TaskButton onClick={() => classroom.setSpotlight(640, 360, classroom.spotlight?.r ?? 180)} title="স্পটলাইট চালু · turn the spotlight on">On</TaskButton>
            <TaskButton onClick={() => classroom.clearSpotlight()} title="স্পটলাইট বন্ধ · turn it off">Off</TaskButton>
          </div>
          {classroom.spotlight && (
            <>
              <label className="board-task-range" title="ডান-বাম · move the light across">
                <span>X</span>
                <input
                  type="range"
                  min={0}
                  max={1280}
                  step={10}
                  value={classroom.spotlight.x}
                  onChange={(e) => classroom.setSpotlight(Number(e.target.value), classroom.spotlight!.y, classroom.spotlight!.r)}
                  aria-label="স্পটলাইট X · spotlight x"
                />
              </label>
              <label className="board-task-range" title="উপর-নিচ · move the light down">
                <span>Y</span>
                <input
                  type="range"
                  min={0}
                  max={720}
                  step={10}
                  value={classroom.spotlight.y}
                  onChange={(e) => classroom.setSpotlight(classroom.spotlight!.x, Number(e.target.value), classroom.spotlight!.r)}
                  aria-label="স্পটলাইট Y · spotlight y"
                />
              </label>
              <label className="board-task-range" title="আকার · size of the light">
                <span>R</span>
                <input
                  type="range"
                  min={40}
                  max={600}
                  step={10}
                  value={classroom.spotlight.r}
                  onChange={(e) => classroom.setSpotlight(classroom.spotlight!.x, classroom.spotlight!.y, Number(e.target.value))}
                  aria-label="স্পটলাইট আকার · spotlight radius"
                />
              </label>
            </>
          )}
        </TaskMenu>

        <TaskMenu icon="▣" label="ভিউ · View" title="পর্দা · screen and board view">
          <TaskButton onClick={onFocus} title="বোর্ড পুরো পর্দায় · full-screen board">
            {mode === 'focus' ? '↙ Normal board' : '⛶ Full screen'}
          </TaskButton>
          <TaskButton onClick={onMinimize} title="বোর্ড ছোট করুন · minimize the board">
            {mode === 'min' ? '▣ Restore board' : '▁ Minimize'}
          </TaskButton>
          <TaskButton onClick={() => classroom.toggleCurtain()} title="শিক্ষার্থীদের থেকে বোর্ড ঢাকুন · cover the board for students">
            {classroom.curtain ? '🌙 Curtain off' : '🌙 Curtain on'}
          </TaskButton>
          <TaskButton onClick={() => classroom.resetBoardView()} title="জুম ও স্ক্রল শুরুতে · reset zoom and scroll">Reset view</TaskButton>
        </TaskMenu>

        {selected > 0 && (
          <TaskMenu icon="✥" label={`${selected} বাছা · Selected`} title="বাছা অংশ · selected objects">
            <ObjectTools classroom={classroom} />
          </TaskMenu>
        )}

        <span className="board-task-spacer" />
        <span className="board-task-readout" title="পাতার অবস্থান · page position">{top}–{bottom} / {Math.round(page)}</span>
      </div>
    </div>
  );
}
