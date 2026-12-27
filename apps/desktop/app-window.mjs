import { existsSync } from 'node:fs';
import { join, posix, win32 as winPath } from 'node:path';

/**
 * Opening the classroom in an application window instead of a browser tab.
 *
 * Chromium-based browsers accept `--app=<url>` and drop the tabs and the address bar, which is the
 * closest thing to a desktop app that needs no extra runtime. When none is installed the launcher
 * falls back to the system handler — a tab is worse, but still a classroom.
 */

/** Candidate executables, most likely first. Pure: the caller supplies the platform. */
export function appWindowCandidates(platformName = process.platform, env = process.env) {
  if (platformName === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ];
  }
  if (platformName === 'win32') {
    // the Windows environment is absent when this runs on another OS (tests, CI), so keep defaults
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
    const base = roots.length ? roots : ['C:\\Program Files', 'C:\\Program Files (x86)'];
    const rel = [
      'Google\\Chrome\\Application\\chrome.exe',
      'Microsoft\\Edge\\Application\\msedge.exe',
      'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      'Chromium\\Application\\chrome.exe',
    ];
    return base.flatMap((root) => rel.map((suffix) => winPath.join(root, suffix)));
  }
  return ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'];
}

/** First candidate that exists, looking on PATH for bare names. */
export function findAppBrowser(
  candidates = appWindowCandidates(),
  exists = existsSync,
  env = process.env,
  platformName = process.platform,
) {
  const dirs = (env.PATH ?? '').split(platformName === 'win32' ? ';' : ':').filter(Boolean);
  // the answer must depend on the platform being asked about, not on the one running the test
  const joinFor = platformName === 'win32' ? win32.join : posix.join;
  for (const candidate of candidates) {
    if (candidate.includes('/') || candidate.includes('\\')) {
      if (exists(candidate)) return candidate;
      continue;
    }
    for (const dir of dirs) {
      const full = joinFor(dir, candidate);
      if (exists(full)) return full;
    }
  }
  return null;
}

/** How to open `url`: an app window when possible, otherwise the platform's handler. */
export function openCommand(platformName, url, browser = findAppBrowser(appWindowCandidates(platformName))) {
  // both arguments are optional: the caller decides when to look for a browser at all
  if (browser) return { cmd: browser, args: [`--app=${url}`, '--class=V-Class'] };
  if (platformName === 'darwin') return { cmd: 'open', args: [url] };
  if (platformName === 'win32') return { cmd: 'cmd', args: ['/c', 'start', '', url] };
  return { cmd: 'xdg-open', args: [url] };
}
