import { describe, expect, it } from 'vitest';
import { deviceRows, deviceVerdict, type DeviceSurface } from '../src/engine/device';

const laptop: DeviceSurface = {
  rtcPeerConnection: true,
  legacyRtcPeerConnection: false,
  mediaDevices: true,
  getUserMedia: true,
  getDisplayMedia: true,
  speechRecognition: true,
  audioContext: true,
  mediaRecorder: true,
  localStorage: true,
  indexedDb: true,
  fetch: true,
  eventSource: true,
  webgl2: true,
  serviceWorker: true,
  share: true,
  clipboard: true,
  wakeLock: true,
  androidWebView: false,
};

describe('the device probe', () => {
  it('a Windows laptop with Chrome passes everything a lesson needs', () => {
    const rows = deviceRows(laptop);
    expect(rows.every((row) => row.ok)).toBe(true);
    expect(deviceVerdict(rows)).toMatchObject({ ok: rows.length, total: rows.length, teaching: true, learning: true });
  });

  it('the Android shell can join and hear, but cannot present a screen', () => {
    const phone: DeviceSurface = { ...laptop, getDisplayMedia: true, androidWebView: true, webgl2: false, share: true };
    const rows = deviceRows(phone);
    const screen = rows.find((row) => row.id === 'screenShare');
    expect(screen?.ok).toBe(false);
    expect(screen?.need.bn).toContain('ল্যাপটপ');
    const verdict = deviceVerdict(rows);
    expect(verdict.teaching).toBe(true);
    expect(verdict.learning).toBe(true);
  });

  it('a browser without WebRTC signs the class up for the board only', () => {
    const rows = deviceRows({ ...laptop, rtcPeerConnection: false, legacyRtcPeerConnection: false });
    const verdict = deviceVerdict(rows);
    expect(verdict.teaching).toBe(false);
    expect(verdict.learning).toBe(false);
    expect(rows.find((row) => row.id === 'webrtc')?.need.en).toContain('only the board');
  });

  it('every row is bilingual, because a teacher reads one of them only', () => {
    for (const row of deviceRows(laptop)) {
      expect(row.label.bn.trim().length).toBeGreaterThan(0);
      expect(row.label.en.trim().length).toBeGreaterThan(0);
      expect(row.need.bn.trim().length).toBeGreaterThan(0);
      expect(row.need.en.trim().length).toBeGreaterThan(0);
    }
  });

  it('a firefox-like browser without the speech API still teaches by typing', () => {
    const rows = deviceRows({ ...laptop, speechRecognition: false });
    expect(rows.find((row) => row.id === 'speechRecognition')?.ok).toBe(false);
    expect(deviceVerdict(rows).teaching).toBe(true);
  });
});
