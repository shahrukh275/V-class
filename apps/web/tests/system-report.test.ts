import { describe, expect, test } from 'vitest';
import { fetchSystemReport, profileLine, summarise, verdictLabel, type SystemReport } from '../src/system';

const report: SystemReport = {
  os: { platform: 'linux', release: '6.8.0', arch: 'x64' },
  cpu: { model: 'Intel Core i5-8250U', cores: 8 },
  ramGB: 8,
  gpu: null,
  node: 'v20.11.0',
  verdicts: {
    classroom: { status: 'comfortable', why: 'needs 2 cores' },
    maths: { status: 'workable', why: 'cpu only' },
    voice: { status: 'unavailable', why: 'no local voice yet', wouldNeed: '4 cores and 8 GB' },
  },
  profile: {
    name: 'balanced',
    bn: 'ভারসাম্যপূর্ণ',
    boardObjects: 500,
    backgroundTasks: 2,
    avatar3d: false,
    speech: 'medium model options',
    llm: 'off by default: optional model pack',
    reasons: ['8 GB RAM and 4 cores'],
  },
  notes: ['No GPU detected.'],
};

const answer = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('the hardware card', () => {
  test('reads the launcher report and nothing else', async () => {
    expect(await fetchSystemReport(answer(200, { ok: true, report }))).toEqual(report);
  });

  test('a student device (403) and a plain static page show no card at all', async () => {
    expect(await fetchSystemReport(answer(403, { ok: false, error: 'teacher machine only' }))).toBeNull();
    expect(await fetchSystemReport(answer(404, {}))).toBeNull();
    expect(await fetchSystemReport((async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch)).toBeNull();
    expect(await fetchSystemReport(answer(200, { ok: false }))).toBeNull();
  });

  test('verdicts read like advice, never like a promise', () => {
    expect(verdictLabel('comfortable')).toEqual({ text: 'আরামে চলবে / comfortable', tone: 'good' });
    expect(verdictLabel('workable').tone).toBe('warn');
    expect(verdictLabel('too small').tone).toBe('off');
    expect(verdictLabel('unavailable').text).toContain('not built yet');
  });

  test('the one-line summary names the parts a teacher would quote', () => {
    expect(summarise(report)).toBe('8 cores · 8 GB RAM');
    expect(summarise({ ...report, gpu: 'NVIDIA RTX 3050' })).toBe('8 cores · 8 GB RAM · NVIDIA RTX 3050');
  });
});

describe('the hardware profile', () => {
  test('the card states what the application will do with this machine', () => {
    expect(profileLine(report.profile)).toBe('balanced (ভারসাম্যপূর্ণ) · 500 board objects · 3D avatar off');
    expect(profileLine({ ...report.profile, name: 'advanced', avatar3d: true })).toContain('3D avatar allowed');
  });
});
