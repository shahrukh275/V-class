import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recordedAtLabel } from '../src/recordings';

describe('the recording shelf', () => {
  it('labels a recording with its date in both languages', () => {
    const at = new Date(2026, 11, 30, 9, 5).getTime();
    expect(recordedAtLabel(at)).toBe('2026-12-30 09:05');
    expect(recordedAtLabel(0)).toBe('সময় অজানা');
    expect(recordedAtLabel(0, 'en')).toBe('time unknown');
  });

  it('is a page of its own, behind ?view=recordings', () => {
    const app = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf8');
    expect(app).toContain("view === 'recordings'");
    expect(app).toContain('<RecordingsView />');
  });

  it('downloads through saveBlob, because the APK has no download shelf', () => {
    const view = readFileSync(resolve(__dirname, '../src/views/RecordingsView.tsx'), 'utf8');
    expect(view).toContain('saveBlob');
    expect(view).not.toContain('.click()');
    expect(view).toContain('recordingFileUrl');
    expect(view).toContain('deleteRecording');
  });

  it('the recording panel links to it', () => {
    const panel = readFileSync(resolve(__dirname, '../src/components/RecordingPanel.tsx'), 'utf8');
    expect(panel).toContain('?view=recordings');
  });
});
