# V-Class — Project Status

Updated: 2026-12-27 (milestone 5)
Repository: https://github.com/shahrukh275/V-class · Branch: `main`

## Current milestone

**Milestone 5 — the maths engine carries the teacher's own variable.**
Milestones 1-4 (classroom, speech control, sharing, spoken mathematics) are merged.
Milestone 6 (a desktop launcher for a classroom with no internet) is next.

## Implemented and tested

Engine (`apps/web/src/engine`, no React, portable to a desktop shell):

- **Writing state machine** — `IDLE → WRITING ⇄ PAUSED → RESUMING → WRITING → COMPLETED`,
  two-phase resume, cursor preserved across pause, every transition (including no-ops)
  recorded in `history` with a timestamp. Full 5×6 transition matrix is tested.
- **Speech classification (spec Part 8)** — every utterance is labelled `action`,
  `dictation` or `explanation` before anything executes. Dictation mode can be switched by
  voice (`শুধু বুঝিয়ে দাও` / `যা বলছি তাই লেখো`) or by the UI switch; explanations are
  acknowledged and pose the avatar as talking to the class instead of writing.
- **Natural first-person control (spec Part 7)** — 41 spec sentences are covered by tests
  (write, pause, resume, finish, erase, correct, move, face board, face students), Bengali,
  English and mixed. Past-tense narration (`থামিয়ে দিয়েছিল`) does not trigger an action.
- **Safe destructive actions (spec 7.5)** — an erase with no identifiable target asks a
  question and waits; `হ্যাঁ` / `yes` executes, `না` / `no` drops it. The board is never cleared.
- **Any single unknown** — "তিন ওয়াই বিয়োগ চার সমান আট" is written, solved and rendered in `y`;
  a second unknown is refused in words the teacher can act on.
- **Deterministic maths** — exact rational parser, linear and quadratic solving with steps
  (Δ, formula, substitution, roots), simplify/expand/factor/evaluate/mean/median/mode.
- **Spoken mathematics** — "তিন এক্স স্কোয়ার যোগ পাঁচ এক্স যোগ ছয় সমান শূন্য" is written as
  `3x^2+5x+6=0`; Bengali number words 0-99, hundreds and thousands, English number words,
  operators, decimal point, powers, brackets. Conversion is guarded by the parser, so prose that
  merely contains a maths word stays prose.
- **Object board** — stable ids, versions, labels, z-order, undo/redo, selective erase,
  sliding surface so a full board scrolls instead of overwriting the first lines.
- **Avatar** — idle/walk/write/erase/point/talk poses, facing board or students, drag + buttons.
- **Student view** — live mirror over `BroadcastChannel`, read-only, no cursor or controls.
- **Persistence** — IndexedDB sessions plus 900 ms autosave and resume after a reload.

Shell: installable PWA, offline app shell, bundled OFL Bengali font.

## Partially implemented

| Area | State | Gap |
|---|---|---|
| Speech input | browser Speech API only | no self-hosted ASR (Whisper/Sherpa), so Bengali accuracy is unmeasured |
| Student sync | `BroadcastChannel`, same machine | no LAN or internet transport |
| Sharing | link + QR + password + expiry, all built locally | the token is unrevocable once copied, and viewing across devices still needs the relay |
| Maths | single unknown of any letter (`x`, `y`, `t`, `n`), linear/quadratic solving, factoring | two unknowns at once; geometry, trigonometry, statistics, calculus |
| Avatar | stylised 2D/SVG figure | no 3D model, no lip-sync, no TTS |
| Accounts / roles | none | teacher-only control is a UI boundary, not a security boundary |

## Known bugs and limits

- No authentication, so "teacher only" is enforced by the interface alone.
- Two teacher windows on the same origin both publish; the last writer wins. The desktop
  single-window shell removes this, a relay-based design would fix it properly.
- The microphone path needs the browser speech service, i.e. network; typing is fully offline.
- A share token is not revocable once it has left the device, and the student page reaches the
  teacher only through same-origin `BroadcastChannel`, so a link works on this machine. Both
  limits are removed by the relay milestone, not by the link format.

## Architecture decisions

1. **One web app, engine separated from views.** `Classroom` is the only writer; views
   subscribe through `useSyncExternalStore`. This keeps a Tauri shell a packaging step.
2. **No server in the core loop.** Board state lives in the client; the student view mirrors
   it. Remote viewing is a separate, later milestone with its own transport.
3. **Deterministic maths.** No LLM performs arithmetic; expressions are parsed and solved
   by our own exact-rational engine.
4. **Speech is classified, not keyword-matched.** Modes and context decide, ambiguity asks.

## Dependencies

React 18, Vite 5, TypeScript 5, KaTeX, Vitest, `@fontsource/noto-sans-bengali`.
No server, no external API, no CDN, no paid service.

## Test and build results (milestone 2)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx vitest run` | **203 passing** in 10 files |
| `npx vite build` | success, 462 kB JS (143 kB gzip) |
| Browser verification | pause keeps the board; an explanation is not written and poses the avatar as talking; a password share link gates the student page, rejects a wrong password, then mirrors live updates; a spoken Bengali quadratic is written as a rendered equation; a spoken equation in *y* is written and solved step by step to `y = 4` |

Evidence: `docs/06-delivery/mvp-verification.md`, `apps/web/README.md`.

## Last verified commit

`02c203f` — milestone 4 merged to `main`.
Milestone 5 is the commit carrying this file; its SHA is recorded in the following status update.

## Next task

Milestone 6 — a desktop launcher: a zero-dependency local server that serves the built classroom
from a folder on 127.0.0.1 and opens it, so a teacher can run the class with no internet and no
CDN. Native shells (Tauri/Electron) are not buildable in this container: no Rust, no GTK/WebKit
development packages and no display, so that route is recorded as blocked rather than claimed.
