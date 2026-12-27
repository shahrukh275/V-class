# Known limitations

Real limits of the code in this repository today, not roadmap wishes.

## The classroom

1. **No self-hosted speech recognition.** Voice input is the browser's Speech API (needs internet and a
   Chromium browser). Bengali accuracy is unmeasured. The `voice` row of the hardware report says
   "not built yet" and stays that way until a model ships.
   **Inside the installed Electron app there is now a microphone, but still no recogniser.** 0.1.4 asks for
   audio, feeds it to the model-free detector and shows the level, the speech light and an utterance count.
   Words never appear: the browser Speech API still needs the vendor key Electron does not have, and no ASR
   model is bundled. Typing and the keyboard commands remain the working path.
2. **No bundled offline TTS or measured lip-sync.** Browser speech synthesis is now used when it is available
   (and the avatar mouth animates during the talk pose), but Electron/browser voice packs differ by host and
   no self-hosted Bengali TTS model or audio-envelope lip-sync ships.
3. **The avatar is a stylised 2D SVG figure**, not a 3D model (ADR-026). It now stands as tall as the board
   and is drawn from human proportions (ADR-036), but it is a drawing: no photorealistic likeness, no
   scanned teacher, no moving face beyond the pose animations.
4. **No accounts.** "Teacher only" is enforced by the interface, the loopback rule and the publish token,
   not by a signed-in person. A share link is a capability for a class, not for a named student.
5. **Sharing is board-only, over SSE.** No audio, no video, no WebRTC, no SFU. Restarting the launcher ends
   every share session.
6. **Mathematics** covers one unknown, linear/quadratic (cubic through the optional service), factoring,
   statistics and exact polynomial plots. No trigonometry, vectors, matrices, probability, geometric
   construction or numerical methods.
7. **Board editing** covers write, erase, label, undo/redo, plot, draw, drag-move, corner-resize, turning
   (±15° / 90°), copy, copy/paste, ink colour, highlight and text size, over one object or a shift-clicked
   selection, and one object has a **rotate handle** to drag (ADR-037). What is still absent: rotating a
   multi-selection by handle (buttons only), group/ungroup, alignment, tables, matrices, number lines, and
   PDF or image import. Dragging still moves one object at a time and a rubber band cannot add to a
   selection.
8. **Deletions of custom commands do not replicate** between devices (no tombstones).

## Packaging and hardware

9. **The installer is unsigned.** SmartScreen warns; there is no code-signing certificate in the project.
10. **Built only on Windows CI**, never launched on a real Windows machine by this project. Nothing has been
    verified on a Core i3 / 8 GB laptop. Performance numbers in the docs come from a container.
11. **Python is not bundled.** The SymPy sidecar needs a system `python3` with `sympy`; without it the
    offline maths engine still answers, but cubics, calculus and equation pairs do not.
12. **The board budget counts objects, not pixels or cost.** It is a ceiling, not a measurement: on a
    slow machine a heavy board can still feel slow long before the ceiling. The `low` profile now also
    removes blur, shadows and long transitions, but no frame time has been measured on real hardware,
    and the board still renders every object on each paint.
13. **The speech models are planned, not present.** `engine/resources.ts` says which free models a machine
   may hold together and `engine/vad.ts` detects speech without any model, but **no recogniser is bundled
   and no audio ever reaches text**: the app still cannot hear. There is also no way to install one: a table (`ModelsCard`) states each
   candidate's estimated size, memory, Bengali quality and licence, and says plainly that nothing ships in
   this build. No automatic updates, no crash reporting.
14. **No installer for macOS or Linux.** A `.app` bundle and a `.desktop` entry exist through `install.mjs`,
    but they are launchers, not signed installers.

## Verification gaps

15. Remote classrooms, real LAN latency, load beyond two windows, penetration testing and accessibility
    audits are **not** done. `TESTING.md` lists exactly what is and is not covered.
