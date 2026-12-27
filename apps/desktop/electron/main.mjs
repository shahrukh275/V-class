/**
 * V-Class desktop application shell.
 *
 * Electron is the runtime that makes the product self-contained: the installer carries its own
 * Chromium and its own Node, so a teacher never installs Node.js, a browser or a server. The
 * classroom itself is unchanged — the same `server.mjs` that already runs on a laptop runs here as
 * a child process, using Electron's bundled Node (`ELECTRON_RUN_AS_NODE=1`), and the window loads
 * the page it serves.
 *
 * Why not Tauri: Tauri reuses the system WebView and has no Node, so the classroom server would have
 * to be rewritten in Rust before a single lesson could open. ADR-027 records this choice.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, statfsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { app, BrowserWindow, clipboard, dialog, Menu, net, session, shell } from 'electron';
import { parseServerOutput, studentLinks } from './classroom-lines.mjs';
import { assessReadiness, blockerText, firstRunText } from './readiness.mjs';
import { decidePermission } from './permissions.mjs';
import { createLogger } from './run-log.mjs';

const isDev = !app.isPackaged;

let logger = null;
function log(kind, text) {
  if (!logger) return;
  logger.write(kind, text);
}

/** Crash handlers installed before anything else: a failure at startup is exactly what needs a file. */
function installCrashHandlers() {
  const report = (error) => {
    const text = error?.stack ?? String(error);
    log('FATAL', text);
    try {
      dialog.showErrorBox(
        'V-Class stopped unexpectedly',
        `${text.split('\n').slice(0, 6).join('\n')}\n\nA log was written to:\n${logger?.path() ?? app.getPath('userData')}`,
      );
    } catch {
      /* no window to complain to */
    }
  };
  process.on('uncaughtException', report);
  process.on('unhandledRejection', report);
}

/** Where the classroom's own files live, packaged or straight from the repository. */
function classroomPaths() {
  if (isDev) {
    const repo = resolve(app.getAppPath(), '..', '..');
    return {
      server: join(repo, 'apps', 'desktop', 'server.mjs'),
      root: join(repo, 'apps', 'web', 'dist'),
      core: null,
    };
  }
  const base = join(process.resourcesPath, 'classroom');
  return {
    server: join(base, 'server.mjs'),
    root: join(base, 'web'),
    core: join(base, 'bin', 'vclass-core.exe'),
  };
}

let serverProcess = null;
let windowRef = null;
let startup = parseServerOutput('');
let printed = '';
let loaded = false;
let quitting = false;

function startClassroomServer() {
  const paths = classroomPaths();
  const dataFile = join(app.getPath('userData'), 'classroom.sqlite');
  const args = [paths.server, '--root', paths.root, '--port', '0', '--no-open', '--data', dataFile];
  if (paths.core && existsSync(paths.core)) args.push('--core', paths.core);

  serverProcess = spawn(process.execPath, args, {
    // ELECTRON_RUN_AS_NODE turns the packaged Electron binary into plain Node: no extra runtime
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const onData = (chunk) => {
    printed += chunk.toString();
    log('INFO', chunk.toString());
    if (process.env.VCLASS_DEBUG) process.stdout.write(chunk);
    startup = parseServerOutput(printed);
    // the first line the server prints is its address: that is when the window can load
    if (startup.url && windowRef && !loaded) {
      loaded = true;
      void windowRef.loadURL(startup.url);
    }
  };
  serverProcess.stdout.on('data', onData);
  serverProcess.stderr.on('data', (chunk) => {
    log('ERR', chunk.toString());
    if (process.env.VCLASS_DEBUG) process.stderr.write(chunk.toString());
  });
  serverProcess.on('exit', (code) => {
    serverProcess = null;
    if (quitting) return;
    dialog.showErrorBox(
      'V-Class stopped',
      `The classroom server exited with code ${code}. Your saved classes are safe in:\n${app.getPath('userData')}\n\nA log was written to:\n${logger?.path() ?? ''}`,
    );
    app.quit();
  });
}

function stopClassroomServer() {
  if (!serverProcess) return;
  const child = serverProcess;
  serverProcess = null;
  try {
    child.kill();
  } catch {
    /* already gone */
  }
}

const hardwareText = (report) =>
  [
    `OS    ${report.os.platform} ${report.os.release} (${report.os.arch})`,
    `CPU   ${report.cpu.model}, ${report.cpu.cores} cores`,
    `RAM   ${report.ramGB} GB`,
    `GPU   ${report.gpu ?? 'none detected'}`,
    '',
    'What this machine can do:',
    ...Object.entries(report.verdicts).map(
      ([area, verdict]) => `  ${area.padEnd(10)} ${verdict.status.padEnd(14)} ${verdict.wouldNeed ?? verdict.why}`,
    ),
    '',
    ...report.notes.map((note) => `note: ${note}`),
  ].join('\n');

async function showHardware() {
  if (!startup.url) {
    dialog.showMessageBox({ message: 'The classroom is still starting. Try again in a moment.' });
    return;
  }
  try {
    const response = await net.fetch(`${startup.url}/api/system`);
    const body = await response.json();
    if (!body?.ok) throw new Error(body?.error ?? 'no report');
    await dialog.showMessageBox({ title: 'This computer', message: 'Hardware report', detail: hardwareText(body.report) });
  } catch (error) {
    dialog.showMessageBox({ message: 'Could not read the hardware report.', detail: String(error?.message ?? error) });
  }
}

function buildMenu() {
  const links = () => studentLinks(startup);
  return Menu.buildFromTemplate([
    {
      label: 'Class',
      submenu: [
        {
          label: 'Copy student link',
          accelerator: 'CmdOrCtrl+L',
          click: () => {
            const { lan } = links();
            clipboard.writeText(lan ?? startup.url ?? '');
          },
        },
        { label: 'Open student view in browser', click: () => shell.openExternal(links().local ?? startup.url ?? '') },
        { type: 'separator' },
        {
          label: 'Copy teacher token',
          click: () => clipboard.writeText(startup.token ?? ''),
        },
        { label: 'Open the classes folder', click: () => shell.openPath(app.getPath('userData')) },
        { label: 'Show today\u2019s log file', click: () => shell.showItemInFolder(logger?.path() ?? app.getPath('userData')) },
        { label: 'This computer…', click: () => void showHardware() },
        { type: 'separator' },
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => windowRef?.reload() },
        { label: 'Quit', accelerator: 'CmdOrCtrl+Q', role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
  ]);
}

function createWindow() {
  windowRef = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#101418',
    title: 'V-Class',
    show: false,
    webPreferences: {
      // the classroom is plain web code served from this machine: it needs no Node access at all
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webviewTag: false,
    },
  });

  windowRef.once('ready-to-show', () => windowRef?.show());
  windowRef.on('closed', () => {
    windowRef = null;
  });

  // nothing in the classroom opens a second window; links go to the real browser instead
  windowRef.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1') || url.startsWith(`http://localhost`)) return { action: 'deny' };
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  // and the window never leaves the classroom: an idle window must not become a browser
  windowRef.webContents.on('will-navigate', (event, url) => {
    if (!startup.url || !url.startsWith(startup.url)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });

  if (startup.url) void windowRef.loadURL(startup.url);
}

/** Probes for the pre-flight check. Each one may fail; a failed probe reports "not measured". */
function probeReadiness(dataDir) {
  let dataWritable = true;
  try {
    mkdirSync(dataDir, { recursive: true });
    const probe = join(dataDir, '.write-probe');
    writeFileSync(probe, 'ok');
  } catch {
    dataWritable = false;
  }
  let freeDiskGB = null;
  try {
    const stats = statfsSync(dataDir);
    freeDiskGB = (stats.bavail * stats.bsize) / 1024 ** 3;
  } catch {
    freeDiskGB = null;
  }
  return assessReadiness({ dataWritable, freeDiskGB });
}

app.on('second-instance', () => {
  if (windowRef) {
    if (windowRef.isMinimized()) windowRef.restore();
    windowRef.focus();
  }
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    const dataDir = app.getPath('userData');
    logger = createLogger(join(dataDir, 'logs'));
    installCrashHandlers();
    log('BOOT', `V-Class ${app.getVersion()} on ${process.platform} ${process.arch}, electron ${process.versions.electron}`);
    const readiness = probeReadiness(dataDir);
    if (!readiness.ok) {
      // nothing has been started yet, so quitting here leaves the machine exactly as it was
      dialog.showErrorBox('V-Class cannot start', blockerText(readiness));
      app.quit();
      return;
    }

    Menu.setApplicationMenu(buildMenu());

    // The microphone is the one permission the classroom needs, and it is granted only to a loopback
    // page this launcher serves — never to a remote page, and never for the camera (ADR-039).
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
      const verdict = decidePermission({
        permission,
        mediaTypes: details?.mediaTypes ?? [],
        requestingUrl: details?.requestingUrl ?? contents?.getURL?.() ?? '',
        loopback: true,
      });
      log('PERMISSION', `${permission} from ${details?.requestingUrl ?? contents?.getURL?.() ?? '?'} -> ${verdict}`);
      callback(verdict === 'allow');
    });
    session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin, details) => {
      return (
        decidePermission({
          permission,
          mediaTypes: details?.mediaType ? [details.mediaType] : [],
          requestingUrl: requestingOrigin ?? '',
          loopback: true,
        }) === 'allow'
      );
    });

    startClassroomServer();
    createWindow();

    // once: where the work lives, so a backup is possible before it is needed
    const firstRunFlag = join(dataDir, 'first-run.json');
    if (!existsSync(firstRunFlag)) {
      try {
        writeFileSync(firstRunFlag, JSON.stringify({ at: new Date().toISOString() }));
        void dialog.showMessageBox({ title: 'Welcome to V-Class', message: 'Where your classes are saved', detail: firstRunText(dataDir) });
      } catch {
        /* the welcome note is a courtesy, never a requirement */
      }
    }
  });

  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    quitting = true;
    stopClassroomServer();
  });
}
