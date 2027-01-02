// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { AssessmentPanel } from '../src/components/AssessmentPanel';
import { AttendancePanel } from '../src/components/AttendancePanel';
import { BoardDock } from '../src/components/BoardDock';
import { BoardToolbar } from '../src/components/BoardToolbar';
import { BookSearch } from '../src/components/BookSearch';
import { ClassFeed } from '../src/components/ClassFeed';
import { ClassTimer } from '../src/components/ClassTimer';
import { GradebookPanel } from '../src/components/GradebookPanel';
import { HomeworkPanel } from '../src/components/HomeworkPanel';
import { JoinCard } from '../src/components/JoinCard';
import { ManipulativesPanel } from '../src/components/ManipulativesPanel';
import { MarkSheetPanel } from '../src/components/MarkSheetPanel';
import { ModelsCard } from '../src/components/ModelsCard';
import { ObjectTools } from '../src/components/ObjectTools';
import { PageSorterPanel } from '../src/components/PageSorterPanel';
import { QuestionBankPanel } from '../src/components/QuestionBankPanel';
import { RecordingPanel } from '../src/components/RecordingPanel';
import { RoomSwitcher } from '../src/components/RoomSwitcher';
import { RosterPanel } from '../src/components/RosterPanel';
import { SharePanel } from '../src/components/SharePanel';
import { SpeechCard } from '../src/components/SpeechCard';

/**
 * The accessibility audit a school's purchase office asks for (ADR-146). It is not a WCAG certificate: it checks the
 * two failures a keyboard or screen-reader user hits first — a control with no accessible name, and a form field with
 * no label — plus a picture with no `alt` and a positive `tabindex`.
 */
const PANELS: [string, unknown][] = [
  ['AssessmentPanel', AssessmentPanel],
  ['AttendancePanel', AttendancePanel],
  ['BoardDock', BoardDock],
  ['BoardToolbar', BoardToolbar],
  ['BookSearch', BookSearch],
  ['ClassFeed', ClassFeed],
  ['ClassTimer', ClassTimer],
  ['GradebookPanel', GradebookPanel],
  ['HomeworkPanel', HomeworkPanel],
  ['JoinCard', JoinCard],
  ['ManipulativesPanel', ManipulativesPanel],
  ['MarkSheetPanel', MarkSheetPanel],
  ['ModelsCard', ModelsCard],
  ['ObjectTools', ObjectTools],
  ['PageSorterPanel', PageSorterPanel],
  ['QuestionBankPanel', QuestionBankPanel],
  ['RecordingPanel', RecordingPanel],
  ['RoomSwitcher', RoomSwitcher],
  ['RosterPanel', RosterPanel],
  ['SharePanel', SharePanel],
  ['SpeechCard', SpeechCard],
];

const render = (component: unknown) => {
  const classroom = new Classroom();
  return renderToStaticMarkup(
    createElement(component as never, { classroom, room: 'a11y-room', onClose: () => {}, studentName: 'Rima' } as never),
  );
};

const named = (node: Element): boolean => {
  const label = (node.getAttribute('aria-label') ?? '').trim();
  if (label) return true;
  if ((node.getAttribute('title') ?? '').trim()) return true;
  const by = node.getAttribute('aria-labelledby');
  if (by && by.split(/\s+/).every((id) => node.ownerDocument.getElementById(id))) return true;
  return (node.textContent ?? '').trim().length > 0;
};

const labelledField = (node: Element): boolean => {
  const label = (node.getAttribute('aria-label') ?? '').trim();
  if (label) return true;
  if ((node.getAttribute('title') ?? '').trim()) return true;
  const by = node.getAttribute('aria-labelledby');
  if (by) return true;
  const id = node.getAttribute('id');
  if (id && node.ownerDocument.querySelector(`label[for="${id}"]`)) return true;
  return Boolean(node.closest('label'));
};

const violations = (html: string): string[] => {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const found: string[] = [];
  for (const button of Array.from(doc.querySelectorAll('button'))) {
    if (!named(button)) found.push(`button with no name: ${button.outerHTML.slice(0, 120)}`);
  }
  for (const link of Array.from(doc.querySelectorAll('a'))) {
    if (!named(link)) found.push(`link with no name: ${link.outerHTML.slice(0, 120)}`);
  }
  for (const field of Array.from(doc.querySelectorAll('input, select, textarea'))) {
    const type = field.getAttribute('type') ?? '';
    if (type === 'hidden') continue;
    if (!labelledField(field)) found.push(`field with no label: ${field.outerHTML.slice(0, 120)}`);
  }
  for (const img of Array.from(doc.querySelectorAll('img'))) {
    if (!img.hasAttribute('alt')) found.push(`img with no alt: ${img.outerHTML.slice(0, 120)}`);
  }
  for (const node of Array.from(doc.querySelectorAll('[tabindex]'))) {
    if (Number(node.getAttribute('tabindex')) > 0) found.push(`positive tabindex: ${node.outerHTML.slice(0, 120)}`);
  }
  return found;
};

describe('every panel a teacher or student reaches has accessible names (ADR-146)', () => {
  for (const [name, component] of PANELS) {
    it(`${name} passes the audit`, () => {
      const html = render(component);
      const found = violations(html);
      expect(found, `${name}:\n${found.join('\n')}`).toEqual([]);
    });
  }

  it('audits a real set of panels, so a green run means something', () => {
    expect(PANELS.length).toBeGreaterThanOrEqual(20);
  });

  it('the audit itself catches a broken control', () => {
    // a canary: without it a green run could simply mean the checker looks at nothing
    expect(violations('<button></button>')).toEqual([expect.stringContaining('button with no name')]);
    expect(violations('<input type="text" />')).toEqual([expect.stringContaining('field with no label')]);
    expect(violations('<img src="x.png" />')).toEqual([expect.stringContaining('img with no alt')]);
    expect(violations('<button title="বন্ধ · close"></button>')).toEqual([]);
    expect(violations('<label>নাম <input type="text" /></label>')).toEqual([]);
  });

  it('every picture in the source carries an alt, including the panels this audit cannot render', () => {
    const dir = join(process.cwd(), 'src', 'components');
    const offenders: string[] = [];
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.tsx'))) {
      const source = readFileSync(join(dir, file), 'utf8');
      for (const match of source.matchAll(/<img\b[^>]*>/gs)) {
        if (!/\balt\s*=/.test(match[0])) offenders.push(`${file}: ${match[0].replace(/\s+/g, ' ').slice(0, 90)}`);
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([]);
  });
});
