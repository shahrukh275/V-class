import { execFile } from 'node:child_process';
import { arch, cpus, platform, release, totalmem } from 'node:os';

/**
 * Hardware detection, so a teacher learns what this machine can do *before* the first class
 * (Vclass.md §15) instead of after a lesson that stutters.
 *
 * The thresholds below are engineering estimates, not benchmark results: they say what the
 * classroom engine needs and what a self-hosted voice model would need, and nothing more. The voice
 * row is marked unavailable because there is no local ASR/TTS yet — the estimate is only advice for
 * choosing hardware.
 */
export const THRESHOLDS = {
  classroom: { cores: 2, ramGB: 2 },
  maths: { cores: 2, ramGB: 2 },
  voice: { cores: 4, ramGB: 8 },
};

/**
 * Performance profiles (8 / 16 / 32 GB and up). One application, one installer: only the model
 * choice, the rendering budget and the number of background tasks change. The numbers are budgets
 * this application enforces itself, not predictions of what a model will do on this CPU — nothing
 * here has been benchmarked on the target hardware yet.
 */
export const PROFILE_CAPS = {
  low: {
    label: 'low',
    bn: 'কম রিসোর্স',
    boardObjects: 200,
    backgroundTasks: 1,
    avatar3d: false,
    speech: 'small quantised model only',
    llm: 'off: no local LLM is bundled',
  },
  balanced: {
    label: 'balanced',
    bn: 'ভারসাম্যপূর্ণ',
    boardObjects: 500,
    backgroundTasks: 2,
    avatar3d: false,
    speech: 'medium model options',
    llm: 'off by default: optional model pack',
  },
  high: {
    label: 'high',
    bn: 'উচ্চ',
    boardObjects: 1000,
    backgroundTasks: 4,
    avatar3d: true,
    speech: 'larger model options',
    llm: 'optional model pack',
  },
  advanced: {
    label: 'advanced',
    bn: 'উন্নত',
    boardObjects: 2000,
    backgroundTasks: 8,
    avatar3d: true,
    speech: 'largest model options',
    llm: 'optional model pack',
  },
};

/** Pure: RAM first, cores second, a GPU as a note (nothing in the classroom uses one yet). */
export function chooseProfile({ cores = 1, ramGB = 0, gpu = null } = {}) {
  let name = 'low';
  if (ramGB >= 32) name = 'advanced';
  else if (ramGB >= 16 && cores >= 8) name = 'high';
  else if (ramGB >= 16 || (ramGB >= 8 && cores >= 4)) name = 'balanced';

  const caps = PROFILE_CAPS[name];
  const reasons = [`${ramGB} GB RAM and ${cores} cores`];
  if (name === 'balanced' && ramGB < 16) reasons.push('8 GB with 4 or more cores: the classroom fits, big AI models do not');
  if (name === 'low') reasons.push('under 8 GB or under 4 cores: the board and the classroom still run, AI stays off');
  if (name === 'high') reasons.push('16 GB or more with 8 or more cores; the high profile needs both');
  if (name === 'balanced' && ramGB >= 16) reasons.push('16 GB or more but fewer than 8 cores: the high profile needs 8 cores');
  if (name === 'advanced') reasons.push('32 GB or more: larger optional models and 3D become reasonable');
  if (gpu) reasons.push(`GPU seen (${gpu}); it changes nothing today because no bundled component uses one`);
  else reasons.push('no GPU detected, and none is required');

  return { name, ...caps, reasons, ramGB, cores, gpu };
}

const GB = 1024 ** 3;

function verdictFor(need, cores, ramGB) {
  if (cores >= need.cores * 2 && ramGB >= need.ramGB * 2) return 'comfortable';
  if (cores >= need.cores && ramGB >= need.ramGB) return 'workable';
  return 'too small';
}

/** Pure: everything the report needs is passed in, so the verdicts are testable. */
export function describeSystem({
  platformName = platform(),
  archName = arch(),
  osRelease = release(),
  cpuModel = cpus()[0]?.model?.trim() ?? 'unknown CPU',
  cores = cpus().length,
  ramBytes = totalmem(),
  gpuName = null,
  nodeVersion = process.version,
} = {}) {
  const ramGB = Math.round((ramBytes / GB) * 10) / 10;
  const gpu = gpuName && gpuName.trim() ? gpuName.trim() : null;
  return {
    os: { platform: platformName, release: osRelease, arch: archName },
    cpu: { model: cpuModel, cores },
    ramGB,
    gpu,
    node: nodeVersion,
    verdicts: {
      classroom: {
        status: verdictFor(THRESHOLDS.classroom, cores, ramGB),
        why: `the board, the writing engine and the LAN stream need ${THRESHOLDS.classroom.cores} cores and ${THRESHOLDS.classroom.ramGB} GB`,
      },
      maths: {
        status: verdictFor(THRESHOLDS.maths, cores, ramGB),
        why: `the local SymPy service is CPU only, no GPU needed (${THRESHOLDS.maths.cores} cores, ${THRESHOLDS.maths.ramGB} GB)`,
      },
      voice: {
        status: 'unavailable',
        why: 'no self-hosted speech recognition or voice is built yet, so this row is advice only',
        wouldNeed: `${THRESHOLDS.voice.cores} cores and ${THRESHOLDS.voice.ramGB} GB for a CPU-only voice model; a GPU makes it comfortable`,
        gpuHelps: true,
      },
    },
    profile: chooseProfile({ cores, ramGB, gpu }),
    notes: [
      gpu
        ? `GPU seen: ${gpu}. Nothing in the classroom needs it today.`
        : 'No GPU detected. Nothing in the classroom needs one today.',
      'These verdicts are estimates for choosing hardware, not measurements of this machine.',
    ],
  };
}

/** Best effort, 2 s, never throws: an unknown GPU is reported as unknown, not guessed. */
export function probeGpu(platformName = platform(), run = execPromise) {
  const command = gpuCommand(platformName);
  if (!command) return Promise.resolve(null);
  return run(command.cmd, command.args, 2000)
    .then((out) => command.parse(out))
    .catch(() => null);
}

function execPromise(cmd, args, timeout) {
  return new Promise((resolvePromise, reject) => {
    execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout) => {
      if (err) reject(err);
      else resolvePromise(stdout);
    });
  });
}

export function gpuCommand(platformName) {
  if (platformName === 'win32') {
    return {
      cmd: 'powershell',
      args: ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name'],
      parse: firstLine,
    };
  }
  if (platformName === 'darwin') {
    return {
      cmd: 'system_profiler',
      args: ['SPDisplaysDataType'],
      parse: (out) => firstLine(/(Chipset Model|Chip):\s*(.+)/.exec(out)?.[2] ?? ''),
    };
  }
  if (platformName === 'linux') {
    return {
      cmd: 'sh',
      args: ['-c', 'nvidia-smi --query-gpu=name --format=csv,noheader 2>/dev/null || lspci 2>/dev/null | grep -Ei "(vga|3d|display)"'],
      parse: (out) => firstLine(out.replace(/^.*?:\s*/, '')),
    };
  }
  return null;
}

function firstLine(text) {
  const line = String(text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !/^\[/i.test(l));
  return line || null;
}

export async function systemReport(probe = probeGpu) {
  return describeSystem({ gpuName: await probe() });
}

/** Human-readable, for `node install.mjs --check`. */
export function formatReport(report) {
  const lines = [
    `OS      ${report.os.platform} ${report.os.release} (${report.os.arch})`,
    `CPU     ${report.cpu.model}, ${report.cpu.cores} cores`,
    `RAM     ${report.ramGB} GB`,
    `GPU     ${report.gpu ?? 'none detected'}`,
    `Node    ${report.node}`,
    '',
    `Profile ${report.profile.name} (${report.profile.bn}) — ${report.profile.reasons.join('; ')}`,
    `Budgets: ${report.profile.boardObjects} board objects, ${report.profile.backgroundTasks} background task(s), 3D avatar ${report.profile.avatar3d ? 'allowed' : 'off'}`,
    '',
    'What this machine can do:',
  ];
  for (const [area, verdict] of Object.entries(report.verdicts)) {
    const label = verdict.status === 'unavailable' ? 'not built yet' : verdict.status;
    lines.push(`  ${area.padEnd(10)} ${label.padEnd(14)} ${verdict.why}`);
  }
  lines.push('', ...report.notes.map((n) => `note: ${n}`));
  return lines.join('\n');
}
