import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROFILE_CAPS, THRESHOLDS, chooseProfile, describeSystem, formatReport, gpuCommand, probeGpu } from '../system-info.mjs';

/**
 * Hardware detection (Vclass.md §15). The verdicts are estimates for choosing a machine, so the tests
 * pin the *rules* — a classroom laptop is comfortable, a phone-sized machine is not — and pin the
 * honesty: the voice row says "not built yet" no matter how powerful the hardware is.
 */
const GB = 1024 ** 3;
const machine = (overrides = {}) =>
  describeSystem({
    platformName: 'linux',
    archName: 'x64',
    osRelease: '6.8.0',
    cpuModel: 'Intel Core i5-8250U',
    cores: 8,
    ramBytes: 8 * GB,
    gpuName: null,
    nodeVersion: 'v20.11.0',
    ...overrides,
  });

test('a typical classroom laptop is comfortable for the classroom and the maths service', () => {
  const report = machine();
  assert.equal(report.verdicts.classroom.status, 'comfortable');
  assert.equal(report.verdicts.maths.status, 'comfortable');
  assert.equal(report.ramGB, 8);
  assert.equal(report.cpu.cores, 8);
  assert.equal(report.gpu, null);
});

test('a small machine is workable, not called comfortable', () => {
  const small = machine({ cores: 2, ramBytes: 2 * GB });
  assert.equal(small.verdicts.classroom.status, 'workable');
  const tiny = machine({ cores: 1, ramBytes: 1 * GB });
  assert.equal(tiny.verdicts.classroom.status, 'too small');
});

test('the voice row never claims to work: there is no local voice yet', () => {
  const strong = machine({ cores: 32, ramBytes: 128 * GB, gpuName: 'NVIDIA RTX 4090' });
  assert.equal(strong.verdicts.voice.status, 'unavailable');
  assert.match(strong.verdicts.voice.why, /not built|no self-hosted/i);
  assert.equal(strong.verdicts.voice.gpuHelps, true);
  assert.match(strong.verdicts.voice.wouldNeed, new RegExp(`${THRESHOLDS.voice.cores} cores`));
});

test('a GPU is reported when seen and never invented', () => {
  assert.match(machine({ gpuName: 'NVIDIA RTX 3050' }).notes[0], /GPU seen: NVIDIA RTX 3050/);
  assert.match(machine().notes[0], /No GPU detected/);
  assert.match(machine({ gpuName: '   ' }).notes[0], /No GPU detected/);
});

test('the report is honest about being an estimate', () => {
  assert.match(machine().notes.join(' '), /estimates for choosing hardware, not measurements/);
});

test('gpu probes exist for the three desktop systems and none for the rest', () => {
  assert.equal(gpuCommand('win32').cmd, 'powershell');
  assert.equal(gpuCommand('darwin').cmd, 'system_profiler');
  assert.equal(gpuCommand('linux').cmd, 'sh');
  assert.equal(gpuCommand('aix'), null);
  assert.equal(gpuCommand('darwin').parse('Chipset Model: Apple M2\nType: GPU'), 'Apple M2');
  assert.equal(gpuCommand('win32').parse('Intel UHD Graphics 620\r\n'), 'Intel UHD Graphics 620');
});

test('a failing probe is "unknown", not a crash', async () => {
  const failed = await probeGpu('linux', () => Promise.reject(new Error('lspci missing')));
  assert.equal(failed, null);
  const worked = await probeGpu('linux', () => Promise.resolve('NVIDIA GeForce GTX 1650\n'));
  assert.equal(worked, 'NVIDIA GeForce GTX 1650');
});

test('the printed report is readable and marks the missing voice row', () => {
  const text = formatReport(machine());
  assert.match(text, /OS\s+linux 6\.8\.0 \(x64\)/);
  assert.match(text, /CPU\s+Intel Core i5-8250U, 8 cores/);
  assert.match(text, /RAM\s+8 GB/);
  assert.match(text, /voice\s+not built yet/);
});

// ---- performance profiles (8 / 16 / 32 GB and up) -------------------------------------------
test('the three RAM classes the product must support pick their own profile', () => {
  assert.equal(chooseProfile({ cores: 4, ramGB: 8 }).name, 'balanced', 'i3/i5 with 8 GB');
  assert.equal(chooseProfile({ cores: 8, ramGB: 16 }).name, 'high', '16 GB with 8 threads');
  assert.equal(chooseProfile({ cores: 8, ramGB: 32 }).name, 'advanced', '32 GB');
  assert.equal(chooseProfile({ cores: 16, ramGB: 64 }).name, 'advanced', '64 GB stays advanced');
});

test('a small machine is still supported, at the low profile', () => {
  assert.equal(chooseProfile({ cores: 2, ramGB: 4 }).name, 'low');
  assert.equal(chooseProfile({ cores: 4, ramGB: 4 }).name, 'low');
  assert.equal(chooseProfile({}).name, 'low', 'unknown hardware must not claim a strong profile');
});

test('16 GB without the cores is balanced, not high', () => {
  assert.equal(chooseProfile({ cores: 4, ramGB: 16 }).name, 'balanced');
  assert.match(chooseProfile({ cores: 4, ramGB: 16 }).reasons.join(' '), /needs 8 cores/);
});

test('each profile carries budgets the application can enforce', () => {
  for (const name of ['low', 'balanced', 'high', 'advanced']) {
    const profile = chooseProfile({ cores: 8, ramGB: name === 'low' ? 4 : name === 'balanced' ? 8 : name === 'high' ? 16 : 32 });
    assert.equal(profile.name, name);
    assert.equal(profile.label, PROFILE_CAPS[name].label);
    assert.ok(profile.boardObjects >= 200);
    assert.ok(profile.backgroundTasks >= 1);
    assert.equal(typeof profile.avatar3d, 'boolean');
    assert.match(profile.speech, /model/);
  }
});

test('a GPU is mentioned and never silently promoted into a faster profile', () => {
  const withGpu = chooseProfile({ cores: 4, ramGB: 8, gpu: 'Intel UHD 620' });
  assert.equal(withGpu.name, 'balanced');
  assert.match(withGpu.reasons.join(' '), /GPU seen \(Intel UHD 620\)/);
  assert.match(chooseProfile({ cores: 4, ramGB: 8 }).reasons.join(' '), /no GPU detected/);
});

test('the report and the printed check both state the profile', () => {
  const report = machine({ cores: 4, ramBytes: 8 * GB });
  assert.equal(report.profile.name, 'balanced');
  const text = formatReport(report);
  assert.match(text, /Profile balanced \(ভারসাম্যপূর্ণ\)/);
  assert.match(text, /Budgets: 500 board objects, 2 background task\(s\)/);
});
