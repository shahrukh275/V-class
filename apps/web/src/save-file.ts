/**
 * A download is a file on the teacher's device, not a browser-only gesture. The Android shell
 * exposes `VClassHost.saveData`; a normal browser keeps the blob-anchor path. The offline APK has
 * no download manager, so without the bridge an exported board, lesson or CSV silently vanished.
 */
export type SaveTarget = 'native' | 'browser';

declare global {
  interface Window {
    VClassHost?: {
      saveData?: (name: string, mime: string, base64: string) => void;
      printPage?: () => void;
    };
  }
}

/** True inside the Android shell, where a download must go through the bridge instead of an anchor. */
export function hasNativeHost(): boolean {
  return typeof host()?.saveData === 'function';
}

function host(): Window['VClassHost'] | undefined {
  return typeof window === 'undefined' ? undefined : window.VClassHost;
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function saveBlob(blob: Blob, filename: string): Promise<SaveTarget> {
  const bridge = host();
  if (bridge?.saveData) {
    try {
      bridge.saveData(filename, blob.type || 'application/octet-stream', await base64(blob));
      return 'native';
    } catch {
      // fall through to the browser anchor
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'browser';
}

export function saveText(text: string, filename: string, mime = 'application/json'): Promise<SaveTarget> {
  return saveBlob(new Blob([text], { type: mime }), filename);
}

/** Android's WebView has no print dialog of its own; the shell hands the page to PrintManager. */
export function printPageNative(): boolean {
  const bridge = host();
  if (!bridge?.printPage) return false;
  try {
    bridge.printPage();
    return true;
  } catch {
    return false;
  }
}
