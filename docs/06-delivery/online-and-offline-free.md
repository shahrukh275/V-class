# Online and offline, free for every teacher

The owner's requirement: *a teacher anywhere, with no account and no payment, can open V-Class and teach —
with the internet, on a school LAN, or with no network at all.* This note is the checklist of what that
takes, what exists today, and what is still missing. Nothing here is claimed until it is measured; every
row marked **done** has a test or a run behind it.

## 1. What a teacher needs, in order

| # | Need | Today | Free? |
|---|---|---|---|
| 1 | Open the app with no account | done — no accounts exist; the teacher page is the app | yes |
| 2 | Speak, and the board follows | done — browser `SpeechRecognition` → `classroom.sayWithAi`; the mic preference is remembered and restarts on the first click | yes |
| 3 | Speak Bengali | **partial** — needs a recogniser that knows Bengali; browser accuracy is unmeasured | yes, but unmeasured |
| 4 | Teach with no network | done — `vclass-server` serves the built app, the offline maths engine and the store; only the microphone loses its browser transcript | yes |
| 5 | Teach a room on the LAN | done — relay + share link/QR/password | yes |
| 6 | Teach over the internet | done — Go gateway with teacher tokens and shards | yes (a VPS costs money, the software does not) |
| 7 | Student camera/mic over the internet | **partial** — WebRTC mesh + free STUN; strict NAT needs TURN | TURN/coturn is free to self-host |
| 8 | 100+ students at once | **not built** — needs an SFU tier | LiveKit server is Apache-2.0 |
| 9 | Keep the class after a restart | done — SQLite store + resume slot; gateway `--data` snapshot | yes |
| 10 | Show a teacher the students recognise | done — own photograph (silicon portrait) or the illustrated figure, and it can be hidden entirely | yes |
| 11 | Hide the teacher and still teach | done — `teacherHidden` (ADR-066): empty stage, board and voice carry the lesson | yes |

## 2. The offline story, honestly

Offline means *the Rust server on the teacher's own machine is the whole world*:

- the app, fonts (bundled woff2), the board, the maths engine, the science tables, the store and a
  same-browser `BroadcastChannel` all work with the network cable out;
- a LAN room works through the same server; students need only its address;
- the microphone works, the **transcript** does not: `SpeechRecognition` is a browser vendor service.
  Two honest offline paths exist and both need an installed artefact:
  `POST /asr` (whisper.cpp, `VCLASS_ASR_MODEL`) and the optional Python sidecar. Neither ships weights.
- typing always works, and every command a voice can say can be typed.

So "offline teaching" is complete for **writing, solving, drawing, sharing on the LAN**; speech
recognition without the network needs one of those installed binaries, by design (no model is bundled,
because a Bengali model that is not measured would be a false claim).

## 3. What remains for "100/100", and what it costs

1. **A Bengali ASR that is actually measured.** Ship `whisper.cpp` + a Bengali-capable model in the
   Windows build, run `services/ai/vclass_ai/benchmark.py` over Common Voice Bengali (CC0) and publish
   WER. Free software; the work is a benchmark run and an installer size decision.
2. **A TURN server and an SFU tier.** `deploy/media` + LiveKit (Apache-2.0) + coturn; measure one class
   of 30 students and one of 100. Free software; needs a VPS.
3. **Accounts, only where they help.** A teacher token is enough to teach; a name+code is enough for a
   class. Real accounts are needed for a gradebook and a school roll, and they are the one piece that
   costs engineering time, not money.
4. **A shared store for a gateway fleet.** Quiz, feed, register and homework snapshot to one directory
   per gateway; a fleet needs PostgreSQL (free) instead of the file.
5. **The last content gaps.** Trigonometry/vectors/matrices/probability beyond the fixed calculators,
   live PDF viewing, tables in the board, English/Bangla literature (not attempted on purpose).

## 4. Rules that keep it free and safe to give away

- No account, no login wall, no telemetry, no paid API in any shipped path; `scripts/check-free.mjs`
  fails the build if a paid host or credential appears in shipped code.
- No model or font whose licence is not on `docs/01-discovery/licensing-matrix.md`; the banned list
  (Wav2Lip/SadTalker, InsightFace weights, XTTS-v2, `mms-tts-ben`) is checked before any prototype.
- The teacher's own machine holds the class: no upload of board, voice or photo to a service. The
  photograph never leaves the browser except inside the class snapshot the teacher chose to share.
- A student's screen says what it is: an illustrated figure, the teacher's own photo, or "your teacher is
  here by voice" — never a photoreal person the software invented.
