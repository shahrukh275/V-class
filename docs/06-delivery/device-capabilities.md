# What works on which device

The question a school actually asks after installing something: *what will work when I open it?*
This page answers with three columns — **Windows laptop** (the NSIS installer / portable zip /
`target/release/vclass-server --app`), **Android phone** (the APK), and **browser on either** — and one
rule: a row is "yes" only where the code path exists **and** the platform has the API it needs. Rows that
need the school's server say so. Nothing here is a marketing table; the app itself has the same list as a
live probe at **`https://<school>/?view=device`** (`engine/device.ts`, `views/DeviceView.tsx`), and the APK's
first screen opens it.

## The lesson itself

| Feature | Windows laptop | Android phone | Notes |
|---|---|---|---|
| Live board from the teacher (SSE) | yes | yes | needs the school server reachable from the device |
| Spoken maths, science, grammar, transforms | yes | yes | runs in the page; the phone is as capable as the laptop |
| Bengali text, thousands of lines, page fitting (`এক পাতায়`) | yes | yes | four columns at ≥ 18 px (ADR-075) |
| Teacher's chalk / duster / sticky note | yes, **and by finger on a touch screen** | yes, by finger | `touch-action: none` on the board SVG |
| Undo / redo / duster / page scroll / minimap / full screen | yes | yes | the APK is **sticky immersive landscape** (ADR-087); a browser uses the View menu's full screen; the 16:9 board letterboxes when the window is wide |
| Export board PNG/SVG, lesson, CSV, recording | yes (browser download) | yes — `Downloads/V-Class` | the APK has no download shelf, so `VClassHost.saveData` writes the blob (ADR-087); API 24–28 use the app-specific folder |
| Print the board | yes (browser print) | yes (Android `PrintManager`) | not tested on a real printer |
| Open a PDF/DOCX/PPTX on the board | yes | yes (Android document picker) | the picker accepts any file; the page refuses anything that is not PDF/DOCX/PPTX |
| Share link, QR, password, expiry | yes | yes (share sheet when the browser has one) | |
| Lesson replay, autosave, crash recovery | yes | yes | the class file lives on the device's storage |
| Quizzes, roll call, mark sheet, class feed | yes | yes (the phone can answer a quiz) | link-scoped, not proctoring |
| Exam camera gate | yes | yes, after Android camera permission | the APK asks the OS, not only the page |

## Teacher voice, camera and media

| Feature | Windows laptop | Android phone | Notes |
|---|---|---|---|
| Teacher's real voice reaching every student | yes | yes | 16 kHz PCM on the board stream, **needs network + mic permission** |
| Teacher camera → students | yes | yes | WebRTC; a strict NAT needs TURN (see below) |
| Student camera/microphone → teacher | yes | yes | WebRTC |
| Teacher mutes a student; a student mutes themself | yes | yes | the relay refuses a student `control` message; only the teacher may mute |
| **Present a screen (Zoom, Meet, WhatsApp, slides)** | **yes** | **no — present from the laptop** | `getDisplayMedia` does not exist in the Android WebView (ADR-074) |
| Join a presentation (see the teacher's screen) | yes | yes | |
| Record the class (`MediaRecorder`) | yes (WebM download) | depends on the WebView | the probe says whether; a finished recording downloads through the bridge |
| Voice commands | Chrome/Edge with the browser recogniser, or the local ASR service | usually **no** browser recogniser in the WebView → type, or use the local ASR service | keeps the classroom usable on every phone |

## What needs the server, and what does not

- **Needs the school server** (VPS, or a laptop on the same Wi-Fi): the live board, students joining,
  sharing, quizzes, class feed, the voice relay, all cameras.
- **Needs nothing**: opening the app, the device check page, writing on the board alone, the maths and
  language engines, replay of the class saved on that device.

## What a strict NAT still breaks

The free STUN server only discovers addresses. A camera or microphone that must cross a strict NAT or a
mobile carrier network needs **TURN** (coturn on the VPS, `deploy/vps`) or an **SFU** (LiveKit). Both are
in the repository; neither has been measured on a public IP, and no 100-student load test exists. Do not
promise a public-internet camera path until that run is recorded.

## How to check a device in one minute

1. Install the APK (sideload, "unknown sources") or the Windows build.
2. Open the classroom, then **`?view=device`** — on the phone: the third button on the first screen.
3. Every row is a live probe of that device. `✕` rows say what you lose and what to do instead.
4. Press **মাইক পরীক্ষা করুন** once: that is the permission the class needs, asked early.

## The bottom line

- **A laptop teaches.** Everything except the phone-only limitations is there.
- **A phone learns**. It also teaches: the voice, the board, the cameras and the mutes all work; the two
  things it cannot do are **present a screen** and (usually) **browser voice recognition**.
- **Neither is a proctoring system**: names are self-declared and the room link is the only credential.
