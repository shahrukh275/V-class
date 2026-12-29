const KEY = 'vclass.avatar3d';
const listeners = new Set<() => void>();

function read(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const query = new URLSearchParams(window.location.search).get('avatar3d');
    if (query === '1') return true;
    if (query === '0') return false;
    const stored = window.localStorage.getItem(KEY);
    // the illustrated figure is the default; a teacher can switch the 3D rig on per browser
    return stored === '1';
  } catch {
    return false;
  }
}

let enabled = read();

/** On by default; the teacher can opt out and the SVG figure stays as the fallback. */
export function avatar3DFlag(): boolean {
  return enabled;
}

export function setAvatar3D(next: boolean): void {
  enabled = next;
  try {
    window.localStorage.setItem(KEY, next ? '1' : '0');
  } catch {
    // storage can be blocked; the session still honours the toggle
  }
  for (const listener of listeners) listener();
}

export function subscribeAvatar3D(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let webgl2: boolean | null = null;

/** Cached probe: creating a context per render would leak contexts on some browsers. */
export function supportsWebGL2(): boolean {
  if (webgl2 !== null) return webgl2;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    webgl2 = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl2 = false;
  }
  return webgl2;
}
