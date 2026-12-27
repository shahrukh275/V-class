import { useEffect, useMemo, useState } from 'react';
import type { CommandBook } from '../command-store';
import {
  DIRECTIONS,
  MATH_OPS,
  MODES,
  SCOPES,
  SHAPES,
  blankCommand,
  describeAction,
  matchCommands,
  validateCommand,
  type CommandActionSpec,
  type CommandMode,
  type CommandScope,
  type CustomCommand,
  type MathOp,
  type MoveDirection,
} from '../engine/commands';
import type { Lang, ShapeKind } from '../engine/types';

/**
 * Teacher Settings → AI & Voice → Custom Commands.
 *
 * The teacher writes the words they actually say and picks one action from the allow-list. Nothing here
 * can execute code: the form only produces the record `engine/commands.ts` validates, and the classroom
 * runs it through the same path a spoken built-in phrase uses.
 */

interface Props {
  book: CommandBook;
  onChange: (commands: CustomCommand[]) => void;
  /** Ask the classroom file to reconcile now (the launcher answers; a plain browser page does not). */
  onSync?: () => void;
  syncNote?: { ok: boolean; text: string } | null;
  lang: Lang;
}

const ACTION_KINDS: { kind: CommandActionSpec['kind']; bn: string; en: string }[] = [
  { kind: 'WRITING_START', bn: 'লেখা শুরু', en: 'start writing' },
  { kind: 'WRITING_PAUSE', bn: 'লেখা থামাও', en: 'pause writing' },
  { kind: 'WRITING_RESUME', bn: 'আবার শুরু', en: 'resume writing' },
  { kind: 'WRITING_STOP', bn: 'লেখা শেষ', en: 'finish writing' },
  { kind: 'UNDO', bn: 'আনডু', en: 'undo' },
  { kind: 'REDO', bn: 'রিডু', en: 'redo' },
  { kind: 'ERASE_LAST_LINE', bn: 'শেষ লাইন মুছো', en: 'erase last line' },
  { kind: 'ERASE_REFERENCED', bn: 'নাম ধরে মুছো', en: 'erase by name' },
  { kind: 'POINT', bn: 'দেখাও', en: 'point at something' },
  { kind: 'DRAW', bn: 'আঁকো', en: 'draw a figure' },
  { kind: 'PLOT', bn: 'গ্রাফ আঁকো', en: 'plot a graph' },
  { kind: 'MOVE', bn: 'নড়াচড়া', en: 'move the teacher' },
  { kind: 'SET_LANG', bn: 'ভাষা বদলাও', en: 'change writing language' },
  { kind: 'SET_DICTATION', bn: 'ডিকটেশন', en: 'dictation mode' },
  { kind: 'MATH', bn: 'গণিত', en: 'run mathematics' },
  { kind: 'TEACH', bn: 'ক্লাসকে বলা', en: 'tell the class' },
];

function defaultAction(kind: CommandActionSpec['kind']): CommandActionSpec {
  switch (kind) {
    case 'ERASE_REFERENCED':
      return { kind, query: '' };
    case 'POINT':
      return { kind, query: '' };
    case 'DRAW':
      return { kind, shape: 'circle', label: '' };
    case 'PLOT':
      return { kind, input: 'x^2-4' };
    case 'MOVE':
      return { kind, direction: 'left' };
    case 'SET_LANG':
      return { kind, lang: 'bn' };
    case 'SET_DICTATION':
      return { kind, on: true };
    case 'MATH':
      return { kind, op: 'solve', input: null };
    case 'TEACH':
      return { kind, text: '' };
    default:
      return { kind } as CommandActionSpec;
  }
}

const linesToAliases = (value: string): string[] =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const aliasesToLines = (value: string[]): string => value.join('\n');

export function CommandsPanel({ book, onChange, onSync, syncNote, lang }: Props) {
  const bn = lang !== 'en';
  const [commands, setCommands] = useState<CustomCommand[]>(() => book.list());
  const [draft, setDraft] = useState<CustomCommand | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [probe, setProbe] = useState('');
  const [pack, setPack] = useState('');

  // A sync can change the book (a newer command from the classroom file), and the list must show it.
  useEffect(() => book.subscribe(() => setCommands(book.list())), [book]);

  const refresh = (next: CustomCommand[]) => {
    setCommands(next);
    onChange(next);
  };

  const validation = useMemo(() => (draft ? validateCommand(draft) : null), [draft]);
  const trial = useMemo(() => (probe.trim() ? matchCommands(probe, commands) : null), [probe, commands]);

  const startNew = () => {
    setDraft(blankCommand('new command', commands));
    setMessage(null);
  };

  const save = () => {
    if (!draft) return;
    const result = book.upsert(draft);
    if (!result.ok) {
      setMessage({ ok: false, text: result.errors.join(' · ') });
      return;
    }
    setMessage({
      ok: true,
      text: bn ? `সংরক্ষণ হয়েছে (সংস্করণ ${result.version})` : `saved (version ${result.version})`,
    });
    if (result.warnings.length > 0) {
      setMessage({ ok: true, text: `${bn ? 'সংরক্ষণ হয়েছে' : 'saved'} · ${result.warnings.join(' · ')}` });
    }
    setDraft(null);
    refresh(book.list());
  };

  const toggle = (id: string) => {
    book.toggle(id);
    refresh(book.list());
  };

  const remove = (id: string) => {
    book.remove(id);
    setMessage({ ok: true, text: bn ? `মুছে ফেলা হয়েছে: ${id}` : `deleted: ${id}` });
    refresh(book.list());
  };

  const duplicate = (id: string) => {
    book.duplicate(id);
    refresh(book.list());
    setMessage({ ok: true, text: bn ? 'কপি তৈরি হয়েছে (বন্ধ অবস্থায়)' : 'copy created (disabled)' });
  };

  const exportPack = () => {
    const content = JSON.stringify(book.exportPack(bn ? 'আমার কমান্ড' : 'my commands'), null, 2);
    try {
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'vclass-commands.json';
      link.click();
      URL.revokeObjectURL(url);
      setMessage({ ok: true, text: bn ? 'প্যাক ডাউনলোড হয়েছে' : 'pack downloaded' });
    } catch {
      setPack(content);
      setMessage({ ok: true, text: bn ? 'ডাউনলোড সম্ভব নয় — নিচে কপি করে রাখুন' : 'download unavailable — copy the text below' });
    }
  };

  const importPack = () => {
    if (!pack.trim()) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(pack);
    } catch {
      setMessage({ ok: false, text: bn ? 'JSON পড়া যাচ্ছে না' : 'that is not valid JSON' });
      return;
    }
    const result = book.importPack(parsed);
    if (!result.ok) {
      setMessage({ ok: false, text: result.errors.join(' · ') });
      return;
    }
    setMessage({
      ok: true,
      text: bn
        ? `যোগ হয়েছে ${result.added.length}, হালনাগাদ ${result.updated.length}, রাখা হয়েছে ${result.skipped.length}`
        : `added ${result.added.length}, updated ${result.updated.length}, kept ${result.skipped.length}`,
    });
    setPack('');
    refresh(book.list());
  };

  const resetDefaults = () => {
    refresh(book.resetDefaults());
    setMessage({ ok: true, text: bn ? 'ডিফল্ট কমান্ড ফিরিয়ে আনা হয়েছে' : 'default commands restored' });
  };

  const patch = (changes: Partial<CustomCommand>) =>
    setDraft((current) => {
      if (!current) return current;
      const next = { ...current, ...changes };
      // a fresh command takes its id from the English name until the teacher edits the id themselves
      const autoId = /^TEACHER\.CUSTOM\.NEW_COMMAND/.test(current.command_id);
      if (autoId && changes.name_en) {
        const stem = changes.name_en.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);
        if (stem) next.command_id = `TEACHER.CUSTOM.${stem.toUpperCase()}`;
      }
      return next;
    });
  const patchAction = (changes: Partial<CommandActionSpec>) =>
    setDraft((current) => (current ? { ...current, action: { ...current.action, ...changes } as CommandActionSpec } : current));

  const action = draft?.action;

  return (
    <div className="panel">
      <h3>Custom commands · নিজের কমান্ড</h3>
      <small>
        {bn
          ? 'যে কথাগুলো আপনি নিজে বলেন, সেগুলোই লিখে একটি কাজ বেছে নিন। এখানে কোনো কোড চলে না — শুধু অনুমোদিত কাজ।'
          : 'Write the words you actually say, then pick one approved action. No code runs here — only actions the classroom already has.'}
      </small>

      <div className="row" style={{ marginTop: 8 }}>
        <button className="primary" onClick={startNew}>{bn ? 'নতুন কমান্ড' : 'New command'}</button>
        <button onClick={exportPack}>{bn ? 'এক্সপোর্ট' : 'Export'}</button>
        <button onClick={resetDefaults}>{bn ? 'ডিফল্ট ফেরাও' : 'Restore defaults'}</button>
        {onSync && <button onClick={onSync}>{bn ? 'ফাইলের সাথে মিলাও' : 'Sync with classroom file'}</button>}
      </div>

      {syncNote && <small className={syncNote.ok ? 'hint ok-line' : 'hint warn-line'}>{syncNote.text}</small>}

      {message && <div className={message.ok ? 'result ok' : 'result bad'}>{message.text}</div>}

      <table className="cmd-table">
        <tbody>
          {commands.map((command) => (
            <tr key={command.command_id} className={command.enabled ? '' : 'off'}>
              <td>
                <input
                  type="checkbox"
                  checked={command.enabled}
                  aria-label={`${command.command_id} enabled`}
                  onChange={() => toggle(command.command_id)}
                />
              </td>
              <td>
                <b>{bn ? command.name_bn || command.name_en : command.name_en || command.name_bn}</b>
                <small> · {command.command_id} · v{command.version}</small>
                <br />
                <small>{describeAction(command.action, lang)}</small>
              </td>
              <td className="cmd-actions">
                <button onClick={() => { setDraft(command); setMessage(null); }}>{bn ? 'সম্পাদনা' : 'Edit'}</button>
                <button onClick={() => duplicate(command.command_id)}>{bn ? 'কপি' : 'Copy'}</button>
                <button onClick={() => remove(command.command_id)}>{bn ? 'মুছো' : 'Delete'}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {draft && (
        <div className="cmd-editor">
          <h4>{draft.command_id}</h4>
          <div className="row">
            <input value={draft.name_bn} onChange={(e) => patch({ name_bn: e.target.value })} placeholder="বাংলা নাম" aria-label="Bengali name" />
            <input value={draft.name_en} onChange={(e) => patch({ name_en: e.target.value })} placeholder="English name" aria-label="English name" />
          </div>
          <div className="row">
            <input
              value={draft.command_id}
              onChange={(e) => patch({ command_id: e.target.value })}
              aria-label="Command id"
              disabled={draft.scope === 'system'}
            />
            <select value={draft.scope} onChange={(e) => patch({ scope: e.target.value as CommandScope })} aria-label="Scope">
              {SCOPES.map((scope) => (
                <option key={scope} value={scope}>{scope}</option>
              ))}
            </select>
          </div>
          <div className="row">
            <label className="alias-box">
              বাংলা
              <textarea value={aliasesToLines(draft.aliases.bn)} onChange={(e) => patch({ aliases: { ...draft.aliases, bn: linesToAliases(e.target.value) } })} rows={3} />
            </label>
            <label className="alias-box">
              English
              <textarea value={aliasesToLines(draft.aliases.en)} onChange={(e) => patch({ aliases: { ...draft.aliases, en: linesToAliases(e.target.value) } })} rows={3} />
            </label>
            <label className="alias-box">
              Mixed
              <textarea value={aliasesToLines(draft.aliases.mixed)} onChange={(e) => patch({ aliases: { ...draft.aliases, mixed: linesToAliases(e.target.value) } })} rows={3} />
            </label>
          </div>

          <div className="row">
            <select
              value={action?.kind}
              aria-label="Action"
              onChange={(e) => setDraft((current) => (current ? { ...current, action: defaultAction(e.target.value as CommandActionSpec['kind']) } : current))}
            >
              {ACTION_KINDS.map((entry) => (
                <option key={entry.kind} value={entry.kind}>{bn ? entry.bn : entry.en}</option>
              ))}
            </select>
            {action?.kind === 'DRAW' && (
              <>
                <select value={action.shape} onChange={(e) => patchAction({ shape: e.target.value as ShapeKind })} aria-label="Shape">
                  {SHAPES.map((shape) => (
                    <option key={shape} value={shape}>{shape}</option>
                  ))}
                </select>
                <input value={action.label} onChange={(e) => patchAction({ label: e.target.value })} placeholder="label (কথায় যে নামে ডাকবেন)" aria-label="Label" />
              </>
            )}
            {(action?.kind === 'ERASE_REFERENCED' || action?.kind === 'POINT') && (
              <input value={action.query} onChange={(e) => patchAction({ query: e.target.value })} placeholder="নাম / name" aria-label="Query" />
            )}
            {action?.kind === 'PLOT' && (
              <input
                value={action.input}
                onChange={(e) => patchAction({ input: e.target.value.trim() })}
                placeholder="x^2 - 4 (যে রাশির গ্রাফ আঁকবেন)"
                aria-label="Graph expression"
              />
            )}
            {action?.kind === 'MOVE' && (
              <select value={action.direction} onChange={(e) => patchAction({ direction: e.target.value as MoveDirection })} aria-label="Direction">
                {DIRECTIONS.map((direction) => (
                  <option key={direction} value={direction}>{direction}</option>
                ))}
              </select>
            )}
            {action?.kind === 'SET_LANG' && (
              <select value={action.lang} onChange={(e) => patchAction({ lang: e.target.value as Lang })} aria-label="Language">
                <option value="bn">bn</option>
                <option value="en">en</option>
                <option value="mixed">mixed</option>
              </select>
            )}
            {action?.kind === 'SET_DICTATION' && (
              <select value={action.on ? 'on' : 'off'} onChange={(e) => patchAction({ on: e.target.value === 'on' })} aria-label="Dictation">
                <option value="on">on</option>
                <option value="off">off</option>
              </select>
            )}
            {action?.kind === 'MATH' && (
              <>
                <select value={action.op} onChange={(e) => patchAction({ op: e.target.value as MathOp })} aria-label="Operation">
                  {MATH_OPS.map((op) => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
                <input
                  value={action.input ?? ''}
                  onChange={(e) => patchAction({ input: e.target.value.trim() || null })}
                  placeholder="x^2 + 5x + 6 = 0 (খালি = বোর্ডের শেষ সমীকরণ)"
                  aria-label="Expression"
                />
              </>
            )}
            {action?.kind === 'TEACH' && (
              <input value={action.text} onChange={(e) => patchAction({ text: e.target.value })} placeholder="ক্লাসকে যা বলবেন" aria-label="Teach text" />
            )}
          </div>

          <div className="row">
            {MODES.map((mode) => (
              <label key={mode} className="mode-box">
                <input
                  type="checkbox"
                  checked={draft.modes.includes(mode)}
                  onChange={() => {
                    const modes = draft.modes.includes(mode)
                      ? draft.modes.filter((entry) => entry !== mode)
                      : [...draft.modes, mode];
                    patch({ modes: modes as CommandMode[] });
                  }}
                />
                {mode}
              </label>
            ))}
            <label className="mode-box">
              <input type="checkbox" checked={draft.destructive} onChange={(e) => patch({ destructive: e.target.checked, needs_confirmation: e.target.checked || draft.needs_confirmation })} />
              destructive
            </label>
            <label className="mode-box">
              <input type="checkbox" checked={draft.needs_confirmation} onChange={(e) => patch({ needs_confirmation: e.target.checked })} />
              {bn ? 'আগে জিজ্ঞেস করবে' : 'ask first'}
            </label>
          </div>

          <small>{bn ? 'দেখাবে: ' : 'preview: '}{action ? describeAction(action, lang) : '—'}</small>
          {validation && validation.errors.length > 0 && <div className="result bad">{validation.errors.join(' · ')}</div>}
          {validation && validation.ok && validation.warnings.length > 0 && <div className="result ok">{validation.warnings.join(' · ')}</div>}

          <div className="row">
            <button className="primary" onClick={save} disabled={!validation?.ok}>{bn ? 'সংরক্ষণ' : 'Save'}</button>
            <button onClick={() => setDraft(null)}>{bn ? 'বাতিল' : 'Cancel'}</button>
          </div>
        </div>
      )}

      <div className="row" style={{ marginTop: 10 }}>
        <input
          value={probe}
          onChange={(e) => setProbe(e.target.value)}
          placeholder={bn ? 'যেমন: সংখ্যারেখা আঁকো' : 'try: draw a number line'}
          aria-label="Command tester"
        />
      </div>
      {trial && (
        <small>
          {trial.kind === 'match' && `${bn ? 'মিলেছে' : 'matched'}: ${trial.command.command_id} (${Math.round(trial.score * 100)}%) · ${describeAction(trial.command.action, lang)}`}
          {trial.kind === 'ambiguous' && `${bn ? 'দ্ব্যর্থক' : 'ambiguous'}: ${trial.candidates.map((c) => c.command_id).join(' / ')}`}
          {trial.kind === 'none' && (bn ? 'কোনো কমান্ড মেলেনি — স্বাভাবিক বাক্য হিসেবে যাবে' : 'no command matched — it goes through as ordinary speech')}
        </small>
      )}

      <div className="row" style={{ marginTop: 10 }}>
        <textarea
          value={pack}
          onChange={(e) => setPack(e.target.value)}
          rows={3}
          placeholder={bn ? 'কমান্ড প্যাক JSON এখানে পেস্ট করুন' : 'paste a command pack JSON here'}
          aria-label="Command pack"
        />
        <button onClick={importPack} disabled={!pack.trim()}>{bn ? 'ইমপোর্ট' : 'Import'}</button>
      </div>
      <small>
        {bn
          ? `পরিবর্তনের ইতিহাস: ${book.history().length} · কমান্ড আপনার ব্রাউজারেই সংরক্ষিত, ইন্টারনেট ছাড়াই কাজ করে।`
          : `change history: ${book.history().length} · commands live in this browser and work with no internet.`}
      </small>
    </div>
  );
}
