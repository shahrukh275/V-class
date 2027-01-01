// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { Stage } from '../src/components/Stage';

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(element: ReturnType<typeof createElement>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(element));
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});

const STREAM = { id: 'teacher-camera', getTracks: () => [] } as unknown as MediaStream;

describe('the teacher\'s own camera on the student stage (ADR-069)', () => {
  it('shows the camera instead of any drawn figure', () => {
    const c = new Classroom();
    const el = render(createElement(Stage, { classroom: c, interactive: false, teacherLive: STREAM }));
    const live = el.querySelector('video.teacher-live');
    expect(live).not.toBeNull();
    expect(el.querySelector('.avatar')).toBeNull();
    expect(el.querySelector('.avatar-canvas')).toBeNull();
  });

  it('leaves the board alone when no camera is connected', () => {
    const c = new Classroom();
    const el = render(createElement(Stage, { classroom: c, interactive: false }));
    expect(el.querySelector('video.teacher-live')).toBeNull();
    expect(el.querySelector('.avatar')).toBeNull();
    expect(el.querySelector('svg.board-svg')).not.toBeNull();
  });

  it('keeps the stage empty when the teacher is hidden, camera or not', () => {
    const c = new Classroom();
    c.setTeacherHidden(true);
    const el = render(createElement(Stage, { classroom: c, interactive: false, teacherLive: STREAM }));
    expect(el.querySelector('video.teacher-live')).toBeNull();
    expect(el.querySelector('.avatar')).toBeNull();
    expect(el.querySelector('svg.board-svg, .board-surface')).not.toBeNull();
  });
});

describe('a hidden teacher shows no picture at all', () => {
  it('drops the camera tile as well as the figure', () => {
    const source = readFileSync(resolve(__dirname, '../src/components/StudentVideo.tsx'), 'utf8');
    // the teacher tile is behind the same flag as the figure on the stage
    expect(source).toContain('teacherHidden?: boolean');
    // hidden means no camera tile — unless the teacher is presenting a screen, which is the lesson
    // the tile is a wrapper that also carries the teacher's ink overlay, so the flag now guards the div
    expect(source).toMatch(/\(!teacherHidden \|\| presenting\) && \(\s*<div className=/);
    expect(source).toContain('presenting?: boolean');
  });

  it('is wired to the classroom flag, so one switch hides both', () => {
    const view = readFileSync(resolve(__dirname, '../src/views/StudentView.tsx'), 'utf8');
    expect(view).toContain('teacherHidden={classroom.teacherHidden}');
  });
});

describe('presenting a screen', () => {
  const source = readFileSync(resolve(__dirname, '../src/components/TeacherCamera.tsx'), 'utf8');

  it('captures a screen, not the microphone, and publishes it over the same link', () => {
    expect(source).toContain('getDisplayMedia({ video: { frameRate: 15 }, audio: false })');
    expect(source).toMatch(/await openLink\(screen\)/);
  });

  it('tells the classroom, so the student stage knows to show it', () => {
    expect(source).toContain('onPresenting?.(true)');
    expect(source).toContain('onPresenting?.(false)');
    const view = readFileSync(resolve(__dirname, '../src/views/TeacherView.tsx'), 'utf8');
    expect(view).toContain('onPresenting={(on) => classroom.setPresenting(on)}');
  });

  it('returns to the camera when the screen stops, or stops when there is none', () => {
    expect(source).toMatch(/const stopPresent = \(\) => \{[\s\S]*if \(streamRef\.current\) \{[\s\S]*void openLink\(streamRef\.current\)[\s\S]*stop\(\);/);
    expect(source).toContain("getVideoTracks()[0]?.addEventListener('ended'");
  });

  it('never lets a student mute the teacher: only the teacher sends rtc control', () => {
    const relay = readFileSync(resolve(__dirname, '../../../crates/vclass-server/src/relay.rs'), 'utf8');
    expect(relay).toContain('fn only_the_teacher_may_send_control');
    expect(relay).toMatch(/&\["offer", "ice", "bye"\]/);
  });
});

describe('the presented screen is live state', () => {
  it('a teacher page that reloads clears the flag, because no screen is being sent', () => {
    const view = readFileSync(resolve(__dirname, '../src/views/TeacherView.tsx'), 'utf8');
    expect(view).toMatch(/useEffect\(\(\) => \{\s*classroom\.setPresenting\(false\);\s*\}, \[classroom\]\);/);
  });
});
