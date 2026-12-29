/**
 * What this device can actually do, in one list.
 *
 * A school installs one APK and one Windows build and asks a fair question: which parts of the lesson
 * work here? The answer is a probe, not a marketing page — every row is a real feature test run in the
 * page's own JavaScript engine, and a row that fails says what to do instead of pretending.
 */

export type DeviceCapability =
  | 'webrtc'
  | 'camera'
  | 'microphone'
  | 'screenShare'
  | 'speechRecognition'
  | 'audioContext'
  | 'mediaRecorder'
  | 'storage'
  | 'network'
  | 'webgl2'
  | 'serviceWorker'
  | 'share'
  | 'clipboard'
  | 'wakeLock';

/** Everything a probe can see, read from `window`/`navigator` in one place so the rules are pure. */
export interface DeviceSurface {
  rtcPeerConnection: boolean;
  legacyRtcPeerConnection: boolean;
  mediaDevices: boolean;
  getUserMedia: boolean;
  getDisplayMedia: boolean;
  speechRecognition: boolean;
  audioContext: boolean;
  mediaRecorder: boolean;
  localStorage: boolean;
  indexedDb: boolean;
  fetch: boolean;
  eventSource: boolean;
  webgl2: boolean;
  serviceWorker: boolean;
  share: boolean;
  clipboard: boolean;
  wakeLock: boolean;
  /** True when the page is inside an Android WebView (`wv` in the user agent). */
  androidWebView: boolean;
}

/** What the pointer input says about the device, read from `matchMedia`/`navigator` in one place. */
export interface PointerHints {
  coarse: boolean;
  fine: boolean;
  maxTouchPoints: number;
  androidWebView: boolean;
}

export function readPointerHints(win: Window & typeof globalThis): PointerHints {
  const query = (q: string) => {
    try {
      return win.matchMedia(q).matches;
    } catch {
      return false;
    }
  };
  const nav = win.navigator as Navigator & { maxTouchPoints?: number };
  return {
    coarse: query('(pointer: coarse)'),
    fine: query('(pointer: fine)'),
    maxTouchPoints: Number(nav?.maxTouchPoints ?? 0),
    androidWebView: /\bwv\b/.test(nav?.userAgent ?? ''),
  };
}

/**
 * True on a device whose board is used with a finger or a pen: a phone, a tablet, an Android WebView.
 * The classroom starts on the chalk there, because a teacher who touches the board means to write,
 * and the hand tool's rubber band looks like "nothing happened".
 */
export function touchFirst(hints: PointerHints): boolean {
  if (hints.androidWebView) return true;
  if (hints.coarse) return true;
  return hints.maxTouchPoints > 0 && !hints.fine;
}

export interface DeviceRow {
  id: DeviceCapability;
  label: { bn: string; en: string };
  /** What the classroom loses when the row fails, in plain words. */
  need: { bn: string; en: string };
  ok: boolean;
}

/** Read the surface from a window-like object; `undefined` fields mean "this browser has no such API". */
export function readSurface(win: Window & typeof globalThis): DeviceSurface {
  const nav = win.navigator as Navigator & { wakeLock?: unknown; share?: unknown; clipboard?: unknown };
  let storage = false;
  try {
    win.localStorage.setItem('vclass.probe', '1');
    win.localStorage.removeItem('vclass.probe');
    storage = true;
  } catch {
    storage = false;
  }
  return {
    rtcPeerConnection: typeof win.RTCPeerConnection === 'function',
    legacyRtcPeerConnection: typeof (win as { webkitRTCPeerConnection?: unknown }).webkitRTCPeerConnection === 'function',
    mediaDevices: Boolean(nav.mediaDevices),
    getUserMedia: typeof nav.mediaDevices?.getUserMedia === 'function',
    getDisplayMedia:
      typeof (nav.mediaDevices as MediaDevices & { getDisplayMedia?: unknown } | undefined)?.getDisplayMedia === 'function',
    speechRecognition:
      typeof (win as { SpeechRecognition?: unknown }).SpeechRecognition === 'function' ||
      typeof (win as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition === 'function',
    audioContext:
      typeof win.AudioContext === 'function' ||
      typeof (win as { webkitAudioContext?: unknown }).webkitAudioContext === 'function',
    mediaRecorder: typeof win.MediaRecorder === 'function',
    localStorage: storage,
    indexedDb: typeof win.indexedDB?.open === 'function',
    fetch: typeof win.fetch === 'function',
    eventSource: typeof win.EventSource === 'function',
    webgl2: hasWebgl2(win),
    serviceWorker: typeof nav.serviceWorker?.register === 'function',
    share: typeof (nav as { share?: unknown }).share === 'function',
    clipboard: Boolean(nav.clipboard),
    wakeLock: typeof (nav as { wakeLock?: unknown }).wakeLock === 'object',
    androidWebView: /;\s*wv\)/.test(nav.userAgent),
  };
}

function hasWebgl2(win: Window & typeof globalThis): boolean {
  try {
    const canvas = win.document.createElement('canvas');
    return typeof canvas.getContext === 'function' && Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

/**
 * The rows, in the order a teacher meets them during a class. `screenShare` is reported as false in an
 * Android WebView even when the API string exists, because the shell cannot feed it a screen.
 */
export function deviceRows(surface: DeviceSurface): DeviceRow[] {
  const rows: DeviceRow[] = [
    {
      id: 'network',
      label: { bn: 'সার্ভারের সাথে সংযোগ (SSE)', en: 'Connection to the school server (SSE)' },
      need: { bn: 'বোর্ড লাইভ আসবে না', en: 'the live board would not arrive' },
      ok: surface.fetch && surface.eventSource,
    },
    {
      id: 'storage',
      label: { bn: 'এই ডিভাইসে ক্লাস সংরক্ষণ', en: 'Keep the class on this device' },
      need: { bn: 'রিলোড করলে বোর্ড হারাবে', en: 'a reload would lose the board' },
      ok: surface.localStorage && surface.indexedDb,
    },
    {
      id: 'webrtc',
      label: { bn: 'ভিডিও/অডিও লিংক (WebRTC)', en: 'Video and audio link (WebRTC)' },
      need: { bn: 'শিক্ষকের কণ্ঠ রিলে দিয়ে আসবে না, শুধু বোর্ড দেখা যাবে', en: 'the teacher’s voice and cameras would not travel; only the board would' },
      ok: surface.rtcPeerConnection || surface.legacyRtcPeerConnection,
    },
    {
      id: 'camera',
      label: { bn: 'ক্যামেরা', en: 'Camera' },
      need: { bn: 'নিজের ছবি বা শিক্ষার্থীর ভিডিও দেখানো যাবে না', en: 'no self-view and no student video' },
      ok: surface.mediaDevices && surface.getUserMedia,
    },
    {
      id: 'microphone',
      label: { bn: 'মাইক ও শিক্ষকের আসল কণ্ঠ', en: 'Microphone and the real teacher voice' },
      need: { bn: 'শিক্ষকের কণ্ঠ ক্লাসে যাবে না, ভয়েস কমান্ডও নয়', en: 'the class would hear nothing and voice commands would not work' },
      ok: surface.mediaDevices && surface.getUserMedia && surface.audioContext,
    },
    {
      id: 'screenShare',
      label: { bn: 'স্ক্রিন দেখানো (Zoom, Meet, স্লাইড)', en: 'Present a screen (Zoom, Meet, slides)' },
      need: { bn: 'ফোন থেকে স্ক্রিন দেখানো যাবে না — ল্যাপটপ থেকে দেখাতে হবে', en: 'a phone cannot share its screen; present from a laptop' },
      ok: surface.getDisplayMedia && !surface.androidWebView,
    },
    {
      id: 'speechRecognition',
      label: { bn: 'ভয়েস কমান্ড (ব্রাউজার)', en: 'Voice commands (browser recogniser)' },
      need: { bn: 'টাইপ করে বা lokাল ASR দিয়ে কমান্ড দিতে হবে', en: 'command by typing, or through the local ASR service' },
      ok: surface.speechRecognition,
    },
    {
      id: 'mediaRecorder',
      label: { bn: 'ক্লাস রেকর্ডিং', en: 'Record the class' },
      need: { bn: 'শিক্ষকের রেকর্ডিং বোতাম কাজ করবে না', en: 'the teacher’s record button would not work' },
      ok: surface.mediaRecorder,
    },
    {
      id: 'webgl2',
      label: { bn: '3D শিক্ষক (WebGL2)', en: '3D teacher (WebGL2)' },
      need: { bn: '2D ছবি ব্যবহার হবে — পাঠ একই থাকবে', en: 'the 2D figure is used; the lesson is the same' },
      ok: surface.webgl2,
    },
    {
      id: 'serviceWorker',
      label: { bn: 'অফলাইন শেল (সার্ভিস ওয়ার্কার)', en: 'Offline shell (service worker)' },
      need: { bn: 'সার্ভার বন্ধ থাকলে অ্যাপ খুলবে না', en: 'the app would not open while the server is off' },
      ok: surface.serviceWorker,
    },
    {
      id: 'share',
      label: { bn: 'লিংক শেয়ার শিট', en: 'Share sheet for the class link' },
      need: { bn: 'লিংক কপি করে পাঠাতে হবে', en: 'copy the link and send it by hand' },
      ok: surface.share,
    },
    {
      id: 'clipboard',
      label: { bn: 'এক চাপে কপি', en: 'One-tap copy' },
      need: { bn: 'হাতে সিলেক্ট করে কপি করতে হবে', en: 'select and copy by hand' },
      ok: surface.clipboard,
    },
    {
      id: 'wakeLock',
      label: { bn: 'ক্লাসের সময় স্ক্রিন জাগানো', en: 'Keep the screen awake during class' },
      need: { bn: 'স্ক্রিন নিজে বন্ধ হতে পারে', en: 'the screen may sleep by itself' },
      ok: surface.wakeLock,
    },
  ];
  return rows;
}

/** A one-line verdict: how many of the lesson's features this device can run. */
export function deviceVerdict(rows: DeviceRow[]): { ok: number; total: number; teaching: boolean; learning: boolean } {
  const has = (id: DeviceCapability) => rows.find((row) => row.id === id)?.ok === true;
  return {
    ok: rows.filter((row) => row.ok).length,
    total: rows.length,
    teaching: has('webrtc') && has('microphone') && has('network') && has('storage'),
    learning: has('webrtc') && has('network'),
  };
}
