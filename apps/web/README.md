# `apps/web` — the working V-Class classroom

One browser application, two views, no server:

- **Teacher view** (`/`) — speech box, writing controls, board, maths, avatar controls, sessions.
- **Student view** (`/?view=student`) — the same stage, no controls, no cursor, mirrors the teacher live.

Everything runs locally: bundled Bengali font, no CDN, no API key, no network call. A second window
on the same machine receives the board through `BroadcastChannel`; sessions persist to IndexedDB.

```bash
npm install
npm run dev        # http://localhost:12000
npm test           # 73 unit tests (engine, intent, maths, board)
npm run build      # production build + offline shell (service worker)
npm run preview    # serve the build
```

## What is actually implemented

| Capability | State | Where |
|---|---|---|
| Bengali / English / mixed utterance parsing | works, unit-tested | `src/engine/intent.ts` |
| Dictation (write what the teacher says) | works | `Classroom.say` → `dictate()` |
| Dictation of equations, Bengali digits (`x^2 + ৫x + ৬ = 0`) | works | `src/engine/math/parser.ts` |
| Command mode (start / pause / resume / finish, erase line, erase by label, undo / redo, move, language switch) | works | `src/engine/intent.ts` |
| Demonstration mode (solve / simplify / expand / factor / evaluate / mean, step by step) | works for linear + quadratic equations and polynomial expressions | `src/engine/math/solver.ts` |
| Selective erase of one named object | works (`"ABC মুছে দাও"`) | `Board.findByLabel` |
| Undo / redo over object snapshots | works | `src/engine/board.ts` |
| Sliding writing surface (a full board scrolls, never overwrites) | works | `Board.reveal` |
| Object model: id, version, z-order, label, geometry | works | `src/engine/board.ts` |
| Stylised virtual teacher: idle / walk / write / erase / point, facing board or students | works | `src/components/AvatarLayer.tsx` |
| Student window keeps up with the teacher | works, verified in two real windows | `src/sync.ts` |
| Save / restore a class, plus automatic crash recovery after a reload | works (IndexedDB) | `src/persist.ts`, `TeacherView` |
| Offline shell (installable, works with no network after first load) | production build only | `public/sw.js`, `public/manifest.webmanifest` |
| Bengali glyph rendering offline | works | `src/assets/fonts/*.woff2` + `--bn-font` |

## What is deliberately not here yet

Read this before trusting a demo.

1. **No accounts, no authentication, no authorisation.** Teacher-only control is a UI boundary: the
   controls exist only in the teacher window. It is not a security boundary. Server-side sessions,
   teacher identity, and per-classroom permissions are Phase 2 work (`docs/03-architecture/`).
2. **No speaker verification.** The microphone path uses the browser's own speech recognition, so
   "only the teacher can command the class" is not enforced by audio identity.
3. **Speech recognition is not self-hosted.** `🎙 Mic` calls the browser Speech API (Chrome's is
   cloud-backed, so it needs a network). Offline, the teacher types into the same box; the intent and
   board paths are identical. A local Whisper/IndicConformer bridge is the next infrastructure step
   (`docs/03-architecture/ai-pipeline.md`).
4. **The avatar does not speak and does not lip-sync.** There is no TTS: the teacher's own voice is the
   only audio. The figure has no articulating mouth.
5. **No video/audio transport.** Two windows on one machine share state through `BroadcastChannel`.
   A remote student needs the realtime gateway (`services/rt`) and LiveKit — not built.
6. **The maths engine is our own exact-rational implementation, not SymPy.** It is deterministic and
   unit-tested, but it covers polynomials, linear and quadratic equations only. SymPy parity arrives
   with the Python bridge; today's UI says so in the maths panel.
7. **Only the stylised avatar tier (B) exists.** Photo-derived likeness and MetaHuman tiers are
   licensing-gated (`docs/03-architecture/avatar-engine.md`).

## Architecture in one screen

```
TeacherView ──┐                                     ┌── sync.ts  BroadcastChannel 'vclass-classroom'
              ├─► Classroom (src/engine/classroom.ts) ┤
StudentView ──┘        │                              └── persist.ts  IndexedDB 'vclass' / sessions
                       ├─ Board      object model, undo/redo, sliding surface, layout
                       ├─ Writing    cursor + state machine (WRITING / PAUSED / IDLE)
                       ├─ intent     utterance → actions (bn / en / mixed)
                       └─ math       parser → polynomial → solver (steps, KaTeX)
                                    │
                            Stage ──┴─► BoardLayer (KaTeX) + AvatarLayer (SVG poses)
```

`Classroom` is the single source of truth. Views never mutate the board directly; they call methods and
React re-renders through `useSyncExternalStore`. Any change publishes a snapshot: the student window
cannot diverge silently.

## Design rules this code follows

- **The teacher is the writer.** Nothing writes to the board from an utterance that did not come
  through the teacher's own input path.
- **Deterministic maths.** The solver computes; nothing guesses a result.
- **Never overwrite a line.** A full board slides up (`Board.reveal`); the top lines stay reachable.
- **Never rewrite what the board already shows.** Re-solving the same problem is a no-op with a message.
- **No silent failure.** An unexpected render error shows a readable message (`ErrorBoundary`) rather
  than an empty window.

## Tests

```bash
npm test
```

`tests/intent.test.ts` (29) — Bengali/English/mixed utterances, ambiguity guards, mode separation.
`tests/math.test.ts` (15) — parser and solver, including signs, fractions, no duplicated steps.
`tests/classroom.test.ts` (17) — dictation, commands, erase, undo, persistence, sliding board,
"solve it" resolving to the teacher's own problem, duplicate-solution guard.
`tests/board.test.ts` (6) — object model, history, label lookup.
`tests/writing.test.ts` (6) — writing state machine and cursor.

Unit tests do not cover audio, rendering, or the two-window link; those were verified by hand — see
`docs/06-delivery/mvp-verification.md`.
