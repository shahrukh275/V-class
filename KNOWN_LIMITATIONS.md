# Known limitations

Real limits of the code in this repository today, not roadmap wishes.

## The classroom

1. **No self-hosted speech recognition.** The app now connects final transcripts from the browser's
   `SpeechRecognition`/`webkitSpeechRecognition` API to the classroom when available. This may need a
   browser-vendor network service; Bengali accuracy and availability in the packaged browser window are unmeasured.
   The installed app's own microphone/VAD meter detects speech but is not an ASR engine. Typing remains
   the reliable offline path.
2. **The virtual teacher does not speak, and no TTS ships.** The automatic browser speech synthesis was
   removed from the teacher view (ADR-041): the class hears the **real** teacher's microphone, relayed over
   the LAN (see item 5). No self-hosted or bundled Bengali TTS model ships. The avatar's mouth does follow
   the relayed voice by an energy envelope (ADR-042: 16 kHz RMS → smoothed openness), but there are no
   phoneme visemes and no measured audio-envelope accuracy on real devices.
3. **The avatar is a stylised human**, not a photorealistic model (ADR-026). The default is a 2D SVG figure
   with human proportions and a face (ADR-036); a low-poly 3D figure (ADR-043, Three.js, lazy chunk) replaces
   it by default where WebGL2 exists, and is not photoreal either. Neither is a scanned teacher or a likeness.
   The 3D figure has been watched in Chromium here, not on Windows/macOS or student devices. The arm now aims
   at the last written line or the pointed object (planar two-bone, near-side arm, ADR-044); it aims rather
   than reaches, and there is no wrist or full-body IK.
4. **No accounts.** "Teacher only" is enforced by the interface, the loopback rule and the publish token,
   not by a signed-in person. A share link is a capability for a class, not for a named student.
5. **Sharing is the LAN relay: board + real-teacher audio + teacher camera.** The relay carries base64 PCM16
   frames of the teacher's microphone (`event: audio`, ADR-041) and one-way WebRTC video from the teacher's
   camera (ADR-046); nothing is stored. Peers use host candidates only, so this is same-network, not
   internet, and there is no STUN/TURN/SFU, no student→teacher audio/video, no recording. The camera also
   needs a secure context (localhost or HTTPS); plain HTTP on a LAN may block `getUserMedia`. Share definitions now persist
   beside the classroom database; a restart ends live streams and invalidates tickets, but the teacher can
   reopen an unexpired share from its existing link (password is still required where configured).
6. **Mathematics** covers one unknown, linear/quadratic (cubic through the optional service), factoring,
   statistics and exact polynomial plots. No trigonometry, vectors, matrices, probability, geometric
   construction or numerical methods.
7. **Board editing** covers white/black themes synced to student views, write, erase, label, undo/redo, plot, draw, drag-move, corner-resize, turning
   (±15° / 90°), copy, copy/paste, ink colour, highlight and text size, over one object or a shift-clicked
   selection, one object has a **rotate handle** to drag (ADR-037), and a multi-selection can be **aligned**
   (left / centre / right / top / middle / bottom) or **distributed** with even gaps (ADR-040). What is still
   absent: rotating a multi-selection by handle (buttons only), tables, matrices, and PDF or image import.
   Grouping/ungrouping, locking and front/back are in (ADR-045); a real number line (`shape: numberline`,
   ticks -5..5) is drawn by the default command. Groups do not nest, and a group with a locked member refuses
   to move as a whole. Dragging still moves one object at a time and a rubber band cannot add to a
   selection.
8. **Deletions of custom commands do not replicate** between devices (no tombstones).

## Packaging and hardware

9. **The Windows build is unsigned.** SmartScreen warns; there is no code-signing certificate in the project.
10. **The Windows build is a portable zip**, not an NSIS/Tauri installer, and it is built only on Windows CI,
    never launched on a real Windows machine by this project. Nothing has been verified on a Core i3 / 8 GB
    laptop. Performance numbers in the docs come from a container.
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
14. **No installer for macOS or Linux.** Build the web app and run `vclass-server` from source; there is no
    `.app`, `.deb`, `.AppImage` or signed installer.

## Verification gaps

15. Remote classrooms, real LAN latency, load beyond two windows, penetration testing and accessibility
    audits are **not** done. `TESTING.md` lists exactly what is and is not covered.
