# The classroom app for Android

One APK, two roles, chosen on the first screen. Both roles open the school's own server in a
`WebView` — the same classroom a browser loads, so a feature added to the board reaches phones without
an app release.

| Role | What it asks for | What it opens |
|---|---|---|
| শিক্ষক · teacher | the school address once, the monthly licence token once | `https://<school>/#token=<token>` |
| শিক্ষার্থী · student | the share link the teacher sent | that link, unchanged |
| যন্ত্র পরীক্ষা · check this device | the school address (once) | `https://<school>/?view=device` — a live probe of this phone |


The token travels in the URL **fragment**, which a browser never sends to a server, so it does not
appear in a proxy log or a `Referer`. `apps/web/tests/teacher-token.test.ts` pins that contract
(fragment first, then query, then the tab's `sessionStorage`).

## Build

The CI job `.github/workflows/android.yml` builds on every change under `apps/android/` and uploads
`vclass-android-apk`.

Locally, with a JDK 17+ and the Android SDK (platform 34, build-tools 34.0.0):

```bash
cd apps/android
echo "sdk.dir=$ANDROID_HOME" > local.properties
gradle assembleDebug           # Gradle 8.7; the wrapper jar is not committed
ls app/build/outputs/apk/debug/app-debug.apk
```

Installing on a phone: copy the APK, allow "install unknown apps" for that file manager, tap it.
`adb install -r app-debug.apk` does the same over USB.

## Trying it on a phone

The teacher form has **সংযোগ পরীক্ষা · test connection**: it asks `https://<school>/api/health` and shows the
server's own answer in green or red before a class is opened, because "wrong address", "server off" and
"network blocked" look identical inside a WebView. The step-by-step checklist a school can follow —
including what each pass looks like — is `docs/06-delivery/android-test-script.md`.

## Which parts of the lesson work on a phone

The short answer, and the reason the third button exists: **a phone learns the whole lesson and can teach
it**, except two things — it cannot *present a screen* (`getDisplayMedia` does not exist in a WebView) and
it usually has no *browser voice recogniser* (type, or use the local ASR service). The full matrix is
`docs/06-delivery/device-capabilities.md`; the app's own probe page is the live version of it.

## The device is the board (ADR-087)

The role chooser is portrait. Opening a class switches to **sticky immersive landscape**: the status and
navigation bars are hidden, the display cutout is used, the screen stays awake, and the mode is re-applied
after focus, rotation and resume. A swipe still reveals the system bars for a moment. The top toolbar
(undo, redo, duster, pen, highlighter, laser and tool menus), the 16:9 board and the Windows 11-style
bottom taskbar fill the screen.

The WebView has no download shelf and no print dialog, so the shell exposes a narrow `VClassHost` bridge:

- `saveData(name, mime, base64)` writes to `Downloads/V-Class` through MediaStore on API 29+, or the
  app-specific external Downloads folder on API 24–28. Board PNG/SVG, lesson JSON, CSVs, class files,
  recordings and command packs all use it through `apps/web/src/save-file.ts`.
- `printPage()` opens Android's `PrintManager` for the board.
- The bridge is origin-checked and external navigation is blocked; only the host the classroom was opened
  on can call it.

## Verified on the virtual device (2026-12-31)

Version 1.8 (versionCode 9, 5.5 MB) was built locally with Gradle 8.7 and installed on an Android 11
(API 30) x86_64 emulator (`emulator-5554`, no KVM, software GPU). The role screen rendered in Bengali and
English, **অফলাইন ক্লাস · Offline class** opened the password gate, and a wrong password showed
**ভুল পাসওয়ার্ড · wrong password** without opening the board. The classroom then filled a 2340×1080
landscape screen with no status or navigation bars; the top toolbar and bottom taskbar were reachable. A
CDP call to `VClassHost.saveData` wrote `hello` to `Downloads/V-Class/bridge-test.txt`, and a second call
wrote `ok` to `final-check.txt`. The gate is a teacher lock, not encryption: the digest ships in the bundle
and anyone who can edit the page can bypass it; there is no server to ask because the copy is local. The
correct-password path is covered by `tests/offline-lock.test.ts` with a disposable passphrase, not by
typing the real one into a log.

Still not verified: a real phone, a pen, TalkBack, a real printer, Android 24–28 shared Downloads (the
fallback is app-specific), and a full lesson on the phone. The APK is debug-signed.

## Signing

`assembleDebug` produces a debug-signed APK — installable by hand, not publishable. A **release** APK is
built with a real key when the repository holds these secrets, and is uploaded as
`vclass-android-apk-release`:

| Secret | Meaning |
|---|---|
| `VCLASS_KEYSTORE_BASE64` | the `.jks` file, base64-encoded |
| `VCLASS_STORE_PASSWORD` | the keystore password |
| `VCLASS_KEY_ALIAS` | the key alias inside it |
| `VCLASS_KEY_PASSWORD` | that key's password |

```bash
keytool -genkeypair -v -keystore school.jks -alias vclass -keyalg RSA -keysize 4096 \
  -validity 10000 -dname "CN=V-Class, O=<school>, C=BD"
base64 -w0 school.jks   # paste into the VCLASS_KEYSTORE_BASE64 secret
```

Keep `school.jks` in two places that are not this repository. Losing it means a new application id or a
Play Store key-reset request. Nothing is uploaded to Play from this repository: a release there is a
manual step with a Play Console account, a store listing, a privacy policy and a data-safety form.

## What the app does and does not contain

- **No AndroidX, no Compose, no Google Play Services, no analytics, no network call of its own.** One
  `Activity` in Java, a `WebView`, and Android runtime permissions for camera and microphone
  (`WebChromeClient.onPermissionRequest` → `requestPermissions`). The debug APK is about 6.3 MB because it
  packs the built web classroom (and its fonts) under `assets/web`.
- The screen stays awake during a class, and audio may start without a tap
  (`setMediaPlaybackRequiresUserGesture(false)`), because a teacher's voice is the lesson.
- The app is **one classroom in two roles**: the offline class is served from the APK's own
  `assets/web` at `https://vclass.local`; the teacher and student roles need a reachable school server.
  The separate desktop/server build (`crates/vclass-server`) is the same web bundle with a Rust store.
- The APK is signed with the **debug** key. That is fine for handing a file to a school, and it cannot
  go on Google Play: that needs an upload keystore (`keytool`, kept out of this repository), a release
  build, and a store listing with a one-off developer account.
- Speech recognition inside the app uses the same path as the browser (bundled Bengali model or the
  browser's speech API, see the root `KNOWN_LIMITATIONS.md`). Camera and microphone need a modern
  WebView (Chrome 100+).
- Verified here: the Gradle build produces `app-debug.apk` (package `dev.vclass.app`, minSdk 24,
  targetSdk 34), the manifest declares internet/camera/microphone, the teacher-token contract is
  covered by a web test, and the APK installs and opens on an Android 11 x86_64 emulator (the role
  screen and the offline password gate render; a wrong password is rejected). **Not verified:** a
  physical phone, echo cancellation on a real device, the camera over a real TURN relay, and the full
  offline class on a real handset.
