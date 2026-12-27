/**
 * The launcher's hardware report (`GET /api/system`, loopback only) — what this computer can do.
 *
 * The launcher answers with estimates, so the labels here must read like advice, not like a promise:
 * "comfortable" means the classroom needs less than this machine has, not "measured".
 */
export type VerdictStatus = 'comfortable' | 'workable' | 'too small' | 'unavailable';

export interface SystemVerdict {
  status: VerdictStatus;
  why: string;
  wouldNeed?: string;
  gpuHelps?: boolean;
}

export interface SystemProfile {
  name: 'low' | 'balanced' | 'high' | 'advanced';
  bn: string;
  boardObjects: number;
  backgroundTasks: number;
  avatar3d: boolean;
  speech: string;
  llm: string;
  reasons: string[];
}

export interface SystemReport {
  os: { platform: string; release: string; arch: string };
  cpu: { model: string; cores: number };
  ramGB: number;
  gpu: string | null;
  node: string;
  verdicts: { classroom: SystemVerdict; maths: SystemVerdict; voice: SystemVerdict };
  profile: SystemProfile;
  notes: string[];
}

/** Null when the page is not served by the launcher, or the launcher refused (a student's device). */
export async function fetchSystemReport(fetchImpl: typeof fetch = fetch): Promise<SystemReport | null> {
  try {
    const res = await fetchImpl('/api/system', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok?: boolean; report?: SystemReport };
    return body?.ok && body.report ? body.report : null;
  } catch {
    return null;
  }
}

const LABELS: Record<VerdictStatus, { bn: string; en: string; tone: 'good' | 'warn' | 'off' }> = {
  comfortable: { bn: 'আরামে চলবে', en: 'comfortable', tone: 'good' },
  workable: { bn: 'চলবে', en: 'workable', tone: 'warn' },
  'too small': { bn: 'কম', en: 'too small', tone: 'off' },
  unavailable: { bn: 'এখনো নেই', en: 'not built yet', tone: 'off' },
};

export function verdictLabel(status: VerdictStatus): { text: string; tone: 'good' | 'warn' | 'off' } {
  const label = LABELS[status] ?? LABELS['too small'];
  return { text: `${label.bn} / ${label.en}`, tone: label.tone };
}

/** The profile as one line: what the application will do with the hardware it found. */
export function profileLine(profile: SystemProfile): string {
  return `${profile.name} (${profile.bn}) · ${profile.boardObjects} board objects · 3D avatar ${profile.avatar3d ? 'allowed' : 'off'}`;
}

/** One line the teacher can read out when someone asks "will this laptop manage?". */
export function summarise(report: SystemReport): string {
  const parts = [`${report.cpu.cores} cores`, `${report.ramGB} GB RAM`];
  if (report.gpu) parts.push(report.gpu);
  return parts.join(' · ');
}

/**
 * Publish the profile to the document so the stylesheet can render more cheaply (ADR-028).
 *
 * `unknown` is deliberate: when the launcher is not there, nothing is assumed, so a plain browser
 * keeps the full look and a low-profile laptop never gets the heavy one.
 */
export function applyProfile(root: Pick<HTMLElement, 'dataset'>, report: SystemReport | null): string {
  const name = report?.profile.name ?? 'unknown';
  root.dataset.profile = name;
  root.dataset.avatar3d = String(report ? report.profile.avatar3d : true);
  return name;
}
