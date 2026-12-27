# V-Class — Project Status

Updated: 2026-12-27 (milestone 3)
Repository: https://github.com/shahrukh275/V-class · Branch: `main`

## Current milestone

**Milestone 3 — share a lesson: link, QR, password and expiry.**
Milestones 1 (working classroom) and 2 (speech control, classification, safe erases) are merged.
Milestone 4 (Bengali spoken mathematics) is next.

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
- **Deterministic maths** — exact rational parser, linear and quadratic solving with steps
  (Δ, formula, substitution, roots), simplify/expand/factor/evaluate/mean/median/mode.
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
| Maths | polynomials, linear/quadratic | geometry, trigonometry, statistics, calculus |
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
| `npx vitest run` | **179 passing** in 9 files |
| `npx vite build` | success, 462 kB JS (143 kB gzip) |
| Browser verification | pause keeps the board; an explanation is not written and poses the avatar as talking; a password share link gates the student page, rejects a wrong password, and then mirrors live board updates |

Evidence: `docs/06-delivery/mvp-verification.md`, `apps/web/README.md`.

## Last verified commit

`3fca32c` — milestone 2 merged to `main`.
Milestone 3 is the commit carrying this file; its SHA is recorded in the following status update.

## Next task

Milestone 4 — Bengali spoken mathematics: turn "দুই এক্স যোগ পাঁচ সমান সাত" into `2x + 5 = 7`
before it reaches the board, with tests for digits, operators, fractions and mixed speech.
