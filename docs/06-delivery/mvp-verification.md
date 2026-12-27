# MVP verification log — `apps/web`

What was actually run, on what, and what it showed. Anything not in this file is unverified.
Date: 2026-12-27. Environment: Chromium via the Agent Canvas browser, app served by `vite` on
`localhost:12000` from `/workspace/project/V-class/apps/web`.

## Automated

```
npx tsc --noEmit     # clean
npx vitest run       # 73 passed (5 files)
npx vite build       # 456.73 kB js / 37.20 kB css, built in ~1.2 s
```

Covered: Bengali/English/mixed intent parsing, ambiguity guards, mode separation, equation parsing
with Bengali digits, linear and quadratic solving with signs and fractions, dictation, selective
erase, undo/redo, snapshot save/load, board layout without overlap, "solve it" resolving to the
teacher's own problem, duplicate-solution guard.

## Manual, in a live browser

| # | Step | Result |
|---|---|---|
| 1 | Teacher view loads at `/?flow=N` | Cockpit renders: board, speech box, writing controls, maths, avatar controls, sessions |
| 2 | `প্রথমে সমীকরণটি লিখে নিই।` | Narrated sentence written as text; virtual teacher in the `write` pose |
| 3 | `x^2 + 5x + 6 = 0` | Rendered as KaTeX `x² + 5x + 6 = 0` (both sides kept) |
| 4 | `solve` (button and utterance `এটার সমাধান করো।`) | Board shows `Δ = b² − 4ac = 1`, `x = (−b±√Δ)/2a`, `x = (−5±1)/2`, `x = −2 or x = −3`; message is plain language, not raw LaTeX |
| 5 | `Erase last line` | Only `WB-000005` removed; the other four lines untouched; message names the erased object |
| 6 | `Undo` | Erased line restored |
| 7 | `Save` → full page reload → click the session | Board restored exactly (5 objects), footer confirms `Loaded Class …` |
| 8 | `Open student view` in a second window | Student window shows the same board and the same avatar, badge `AI-generated instructor`, hint `ক্লাস চলছে — Live`; no controls, no cursor |
| 9 | `এবার আমরা এটার সমাধান করি।` on an already-solved board | `the board already shows this solution — nothing rewritten`; nothing duplicated |
| 10 | Service worker (production build, `vite preview`) | `registered scope=…/`, cache `vclass-shell-v1` holds `/`, `index.html`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png` |
| 11 | Crash recovery: dictate `x + 2 = 5`, wait for the 900 ms autosave, reload the page | Board returns with `x + 2 = 5`, footer `1 object`, writing state still `Writing`, avatar still in the `write` pose |
| 12 | Student window that was already open during step 11 (never reloaded) | Picks up the teacher's restored board on its next 2 s sync request: same `x + 2 = 5`, same pose, `ক্লাস চলছে — Live` |
| 13 | Session list after autosave | The internal `__resume` slot is hidden; only explicitly saved classes are listed |

## Defects found by this run, and fixed

1. **Student window rendered nothing.** `Failed to execute 'postMessage' on 'BroadcastChannel':
   Channel is closed` — the sync channel was created in `useRef` and closed by React StrictMode's
   cleanup, then reused. Fixed by creating the channel inside the effect (both views) and guarding
   publishes in `sync.ts`. A student window with no teacher now says
   `শিক্ষকের জন্য অপেক্ষা… / waiting for the teacher` instead of showing a blank page.
2. **Blank windows hid their cause.** Added `ErrorBoundary` so a render failure is readable.
3. **Solving twice wrote a second copy of every line**, and a full board wrote over the top lines.
   Fixed: `Board.reveal` slides the surface instead of wrapping (`nextY` no longer resets to 70), and
   a solution whose answer is already on the board is a no-op.
4. **`এটার সমাধান করো।` failed with "an equation needs exactly one ="** after a solution, because the
   last equation-shaped object was the two-`=` answer line. Fixed by tracking the teacher's own
   problem statement (`Classroom.problem`, persisted in the snapshot) and resolving "it" against it.
5. **Rendered Bengali was tofu** (earlier session): the font stack listed Latin fonts first. Fixed with
   a bundled OFL Noto Sans Bengali `@font-face` scoped by `unicode-range`.

## Not verified — do not assume

- Real microphone input. The `🎙 Mic` path uses the browser Speech API; a typed sentence exercises the
  same pipeline after transcription, but recognition accuracy for Bengali, English, and code-mixed
  speech has **not** been measured.
- Speakers other than the teacher. There is no speaker verification, so "student speech is ignored" is
  not enforced anywhere.
- Offline behaviour in a real offline condition (dev server served the app; the service worker was
  checked in a production preview, and the shell cached, but the machine was never taken offline).
- Two *machines*. The student link is `BroadcastChannel`, which is same-origin, same-browser-profile
  only.
- Load, latency, memory, and long sessions (more than ~15 board lines / one hour of dictation).
- Anything in `docs/` about servers, GPUs, costs, or global deployment: those remain design targets.
