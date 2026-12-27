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
4. **No accounts.** "Teacher only" is enforced by a publish token, the loopback rule and the Go gateway's
   teacher-token mapping, not by a signed-in person. A share link is a capability for a class, not for a
   named student. Quiz answers are link-scoped and names are self-declared.
5. **Sharing is relay + WebRTC, with an optional internet gateway.** The relay carries base64 PCM16 frames
   of the teacher's microphone (`event: audio`, ADR-041). WebRTC carries the teacher's camera to each student
   and the student's camera/microphone back to the teacher; the teacher can mute either student track and can
   mute their own camera/voice (ADR-050). Nothing is recorded. LAN peers use host candidates; a non-private
   gateway adds a free STUN server, but there is **no TURN/SFU**, so a strict NAT can still fail. Camera and
   microphone capture need a secure context (localhost or HTTPS). Share definitions persist beside the
   classroom database; a restart ends live streams and invalidates tickets, but the teacher can reopen an
   unexpired share from its existing link (password is still required where configured). The Go gateway
   routes rooms across Rust shards, but each shard is one process (default caps 4096 rooms and 1000 viewers);
   the 100,000-teacher/1,000,000-student target is a fleet, not one binary. Quiz/exam papers live in gateway
   memory and are cleared on restart.
6. **Quizzes/exams are classroom tools, not proctoring.** The online gateway keeps one active MCQ paper per
   room, hides answers from the student read, and reports named answers to the teacher. It has no identity
   verification, lockdown, timer, gradebook persistence or audit trail. Local-only classes have no quiz card.
7. **Mathematics** covers one unknown, linear/quadratic (cubic through the optional service), factoring,
   statistics and exact polynomial plots. No trigonometry, vectors, matrices, probability, geometric
   construction or numerical methods.
8. **Board editing** covers white/black themes synced to student views, write, erase, label, undo/redo, plot, draw, drag-move, corner-resize, turning
   (±15° / 90°), copy, copy/paste, ink colour, highlight and text size, over one object or a shift-clicked
   selection, one object has a **rotate handle** to drag (ADR-037), and a multi-selection can be **aligned**
   (left / centre / right / top / middle / bottom) or **distributed** with even gaps (ADR-040). What is still
   absent: rotating a multi-selection by handle (buttons only), tables, matrices, and PDF or image import.
   Grouping/ungrouping, locking and front/back are in (ADR-045); a real number line (`shape: numberline`,
   ticks -5..5) is drawn by the default command. Groups do not nest, and a group with a locked member refuses
   to move as a whole. Dragging still moves one object at a time and a rubber band cannot add to a
   selection.
9. **Deletions of custom commands do not replicate** between devices (no tombstones).

## Packaging and hardware

10. **The Windows build is unsigned.** SmartScreen warns; there is no code-signing certificate in the project.
11. **The Windows build is a portable zip**, not an NSIS/Tauri installer, and it is built only on Windows CI,
    never launched on a real Windows machine by this project. Nothing has been verified on a Core i3 / 8 GB
    laptop. Performance numbers in the docs come from a container.
12. **Python is not bundled.** The SymPy sidecar needs a system `python3` with `sympy`; without it the
    offline maths engine still answers, but cubics, calculus and equation pairs do not.
13. **The board budget counts objects, not pixels or cost.** It is a ceiling, not a measurement: on a
    slow machine a heavy board can still feel slow long before the ceiling. The `low` profile also
    removes blur, shadows and long transitions, and off-screen objects are culled; no frame time has
    been measured on real hardware.
14. **The offline speech models are planned, not present.** Browser speech recognition can provide text
   where the host exposes it, but no recogniser or TTS model is bundled, downloadable, or managed by the
   app. `engine/vad.ts` is model-free speech activity detection, not transcription. `ModelsCard` reports
   candidate size/memory/licence estimates only. No automatic updates or crash reporting.
15. **No installer for macOS or Linux.** Build the web app and run `vclass-server` from source; there is no
    `.app`, `.deb`, `.AppImage` or signed installer.

## Verification gaps

16. Remote classrooms, public-internet NAT/TURN, real LAN latency, multi-shard load beyond unit tests,
    penetration testing and accessibility audits are **not** done. `TESTING.md` lists exactly what is and is not covered.
