/**
 * Whether Electron should let a page use the microphone.
 *
 * Electron asks for every permission through one handler, and a blanket "yes" would give microphone and
 * camera to any page that ever loads in the window. This decision is therefore a pure function with one
 * rule: media only, and only for the classroom the launcher itself serves. It is separated from `main.mjs`
 * so the rule can be tested without starting Electron.
 */
export function isLoopbackUrl(url) {
  const text = String(url);
  if (text.startsWith('file://')) return true;
  return /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+(\/|$)/.test(text);
}

export function decidePermission({ permission, mediaTypes = [], requestingUrl = '', allowedPrefixes = [], loopback = false }) {
  if (permission !== 'media' && permission !== 'microphone') return 'deny';
  const types = mediaTypes.length > 0 ? mediaTypes : [permission === 'microphone' ? 'audio' : 'video'];
  // the camera is not used by the classroom yet; refusing video keeps the promise small and honest
  if (types.some((type) => type === 'video')) return 'deny';
  if (!types.includes('audio')) return 'deny';
  const url = String(requestingUrl);
  if (allowedPrefixes.some((prefix) => url.startsWith(prefix))) return 'allow';
  return loopback && isLoopbackUrl(url) ? 'allow' : 'deny';
}

/** The prefixes the launcher serves: loopback only, never a remote page. */
export function localPrefixes(port) {
  return [`http://127.0.0.1:${port}`, `http://localhost:${port}`, `file://`];
}
