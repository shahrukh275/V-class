# The classroom app for Android

One APK, two roles, chosen on the first screen. Both roles open the school's own server in a
`WebView` — the same classroom a browser loads, so a feature added to the board reaches phones without
an app release.

| Role | What it asks for | What it opens |
|---|---|---|
| শিক্ষক · teacher | the school address once, the monthly licence token once | `https://<school>/#token=<token>` |
| শিক্ষার্থী · student | the share link the teacher sent | that link, unchanged |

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

## What the app does and does not contain

- **No AndroidX, no Compose, no Google Play Services, no analytics, no network call of its own.** One
  `Activity` in Java, a `WebView`, and Android runtime permissions for camera and microphone
  (`WebChromeClient.onPermissionRequest` → `requestPermissions`). The APK is about 17 KB.
- The screen stays awake during a class, and audio may start without a tap
  (`setMediaPlaybackRequiresUserGesture(false)`), because a teacher's voice is the lesson.
- The app **needs a reachable server**: it is a shell, not an offline copy of the classroom. The
  offline classroom is the desktop/server build (`crates/vclass-server`).
- The APK is signed with the **debug** key. That is fine for handing a file to a school, and it cannot
  go on Google Play: that needs an upload keystore (`keytool`, kept out of this repository), a release
  build, and a store listing with a one-off developer account.
- Speech recognition inside the app uses the same path as the browser (bundled Bengali model or the
  browser's speech API, see the root `KNOWN_LIMITATIONS.md`). Camera and microphone need a modern
  WebView (Chrome 100+).
- Verified here: the Gradle build produces `app-debug.apk` (package `dev.vclass.app`, minSdk 24,
  targetSdk 34), the manifest declares internet/camera/microphone, and the teacher-token contract is
  covered by a web test. **Not verified:** a run on a physical phone or an emulator, echo cancellation
  on a real device, and the camera path over a real TURN relay.
