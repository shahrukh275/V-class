# Accessibility: what a school can rely on today

Written 2027-01-02. This is **not** a WCAG conformance statement and **no formal audit has been run**. It records what
is measured, what exists in the code, and what is still missing, so a procurement questionnaire can be answered
honestly instead of optimistically. Related: `docs/06-delivery/gap-audit.md` (ক৯, গ).

## Measured

- **Every board theme is legible by measurement, not by eye.** `src/engine/contrast.ts` implements the WCAG 2.1 ratio and
  `tests/board-contrast.test.ts` checks every surface/ink pair at **AA (4.5:1) or better**:

  | Theme | Ink on surface | An answer in green on surface | Meets |
  |---|---|---|---|
  | Whiteboard (`#fbfaf6`) | 14.7:1 | 6.3:1 | AAA |
  | Blackboard (`#1e3b32`) | 11.3:1 | 8.8:1 | AAA |
  | Green board (`#20492f`) | 9.5:1 | 7.4:1 | AAA |
  | Navy board (`#16324f`) | 11.9:1 | 9.5:1 | AAA |

  The palette lives in `src/engine/board-palette.ts` (moved out of `BoardLayer` for exactly this reason): a palette edit
  that drops a pair below AA fails the build. The answer green is a **role** (`ANSWER_INK.paper` / `.board`), because a
  green that reads on paper is unreadable on a blackboard.

## Present in the code

- **Named controls.** 109 `aria-label` / `role` attributes across `apps/web/src`, and the icon-only buttons carry a
  `title` (the accessible-name fallback). Every panel is a `<section>` with an `aria-label` in both languages.
- **Keyboard on the board.** A selection moves with the arrow keys (`Classroom.nudge`), undo/redo are Ctrl/Cmd+Z and
  Ctrl/Cmd+Shift+Z, and the page sorter's `↑`/`↓` buttons are real buttons, so they are reachable by Tab.
- **`prefers-reduced-motion`.** The surface wipe, the avatar/energy animation and the board's transition classes switch
  off under the reduced-motion query and under the low-power profile.
- **No text in an image.** The board is SVG text, so the PNG export is the only raster path and the SVG export keeps the
  words selectable.
- **Bengali font travels with the export**, so a Bengali lesson is never a page of tofu.

## Not done

- **No screen-reader run** (NVDA/JAWS/TalkBack/VoiceOver) has ever been made. The board is a large SVG; how a screen
  reader reads a lesson is unknown.
- **No automated audit** (axe-core, Lighthouse, Pa11y) is wired into CI, and no contrast is checked on the *chrome*
  (panels, buttons, menu flyouts) — only the board themes are measured.
- **No formal WCAG 2.2 AA conformance statement** and no VPAT. A school that needs one needs an outside assessor.
- **No keyboard path for drawing itself.** A stroke needs a pointer (touch, pen or mouse). A keyboard-only teacher can
  dictate, use the toolbar figures and the templates, but cannot draw a chalk line.
- **No focus-trap or focus-return discipline in the flyout menus** beyond the browser's default order.
- **No captions or transcripts.** A recorded lesson is a video file; there is no transcript, and the board's text is the
  closest thing to one.

## What closing the rest would take

1. An **axe-core CI job** over the four views (`/`, `?view=student`, `?view=join`, `?view=device`) in jsdom or Playwright,
   failing on new critical findings.
2. A **keyboard-only walkthrough script** (Tab/Enter/Escape through every panel) that a person runs once per release —
   `docs/06-delivery/mvp-verification.md` is where the evidence would live.
3. A **screen-reader pass** on the student view, because that is the view a child uses alone.
4. An **outside audit and a VPAT** if a school's procurement asks for one.
