# Known limitations

Real limits of the code in this repository today, not roadmap wishes.

## The classroom

1. **No self-hosted speech recognition.** The app now connects final transcripts from the browser's
   `SpeechRecognition`/`webkitSpeechRecognition` API to the classroom when available. This may need a
   browser-vendor network service; Bengali accuracy and availability in packaged Electron are unmeasured.
   The installed app's own microphone/VAD meter detects speech but is not an ASR engine. Typing remains
   the reliable offline path.
2. **No bundled offline TTS or measured lip-sync.** Browser speech synthesis is now used when it is available
   (and the avatar mouth animates during the talk pose), but Electron/browser voice packs differ by host and
   no self-hosted Bengali TTS model or audio-envelope lip-sync ships.
3. **The avatar is a stylised 2D SVG figure**, not a 3D model (ADR-026). It now stands as tall as the board
   and is drawn from human proportions (ADR-036), but it is a drawing: no photorealistic likeness, no
   scanned teacher, no moving face beyond the pose animations.
4. **No accounts.** "Teacher only" is enforced by the interface, the loopback rule and the publish token,
   not by a signed-in person. A share link is a capability for a class, not for a named student.
5. **Sharing is board-only, over SSE.** No audio, no video, no WebRTC, no SFU. Share definitions now persist
   beside the classroom database; a restart ends live streams and invalidates tickets, but the teacher can
   reopen an unexpired share from its existing link (password is still required where configured).
6. **Mathematics** covers one unknown, linear/quadratic (cubic through the optional service), factoring,
   statistics and exact polynomial plots. No trigonometry, vectors, matrices, probability, geometric
   construction or numerical methods.
7. **Board editing** covers white/black themes synced to student views, write, erase, label, undo/redo, plot, draw, drag-move, corner-resize, turning
   (±15° / 90°), copy, copy/paste, ink colour, highlight and text size, over one object or a shift-clicked
   selection, one object has a **rotate handle** to drag (ADR-037), and a multi-selection can be **aligned**
   (left / centre / right / top / middle / bottom) or **distributed** with even gaps (ADR-040). What is still
   absent: rotating a multi-selection by handle (buttons only), group/ungroup, tables, matrices, number lines,
   and PDF or image import. Dragging still moves one object at a time and a rubber band cannot add to a
   selection.
8. **Deletions of custom commands do not replicate** between devices (no tombstones).

## Packaging and hardware

9. **The installer is unsigned.** SmartScreen warns; there is no code-signing certificate in the project.
10. **Built only on Windows CI**, never launched on a real Windows machine by this project. Nothing has been
    verified on a Core i3 / 8 GB laptop. Performance numbers in the docs come from a container.
11. **Python is not bundled.** The SymPy sidecar needs a system `python3` with `sympy`; without it the
    offline maths engine still answers, but cubics, calculus and equation pairs do not.
12. **The board budget counts objects, not pixels or cost.** It is a ceiling, not a measurement: on a
    slow machine a heavy board can still feel slow long before the ceiling. The `low` profile also
    removes blur, shadows and long transitions, and off-screen objects are culled; no frame time has
    been measured on real hardware.
13. **The offline speech models are planned, not present.** Browser speech recognition can provide text
   where the host exposes it, but no recogniser or TTS model is bundled, downloadable, or managed by the
   app. `engine/vad.ts` is model-free speech activity detection, not transcription. `ModelsCard` reports
   candidate size/memory/licence estimates only. No automatic updates or crash reporting.
14. **No installer for macOS or Linux.** A `.app` bundle and a `.desktop` entry exist through `install.mjs`,
    but they are launchers, not signed installers.

## Verification gaps

15. Remote classrooms, real LAN latency, load beyond two windows, penetration testing and accessibility
    audits are **not** done. `TESTING.md` lists exactly what is and is not covered.
