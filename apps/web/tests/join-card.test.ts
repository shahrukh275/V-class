// @vitest-environment jsdom
import { createElement } from 'react';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JoinCard } from '../src/components/JoinCard';
import { buildRoster, clearIdentity, loadIdentity, saveRoster } from '../src/roster';

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function render(props: { room: string; initialCode?: string }) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(createElement(JoinCard, props));
    await Promise.resolve();
  });
  return host;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe('a printed card names the child when it is scanned', () => {
  it('claims the code that travelled in the link, without a tap', async () => {
    const roster = buildRoster('room-1', ['Rima Akter']).roster;
    saveRoster(roster);
    const code = roster.entries[0].code;
    const view = await render({ room: 'room-1', initialCode: code });
    expect(loadIdentity('room-1')?.name).toBe('Rima Akter');
    expect(view.textContent).toContain('Rima Akter');
  });

  it('says so when the card carries a code that is not on the roll', async () => {
    const roster = buildRoster('room-1', ['Rima Akter']).roster;
    saveRoster(roster);
    const view = await render({ room: 'room-1', initialCode: 'ZZZZZZ' });
    expect(loadIdentity('room-1')).toBeNull();
    expect(view.textContent).toContain('কোডটি মেলেনি');
  });

  it('claims nothing when there is no card code and no name on this device', async () => {
    const roster = buildRoster('room-1', ['Rima Akter']).roster;
    saveRoster(roster);
    await render({ room: 'room-1' });
    expect(loadIdentity('room-1')).toBeNull();
  });

  it('does not overwrite a name this device already has', async () => {
    const roster = buildRoster('room-1', ['Rima Akter', 'Jamal Hossain']).roster;
    saveRoster(roster);
    const first = roster.entries[0];
    await render({ room: 'room-1', initialCode: first.code });
    expect(loadIdentity('room-1')?.name).toBe('Rima Akter');
    // a reload of the same card keeps the claim instead of re-claiming
    act(() => root?.unmount());
    const again = await render({ room: 'room-1', initialCode: roster.entries[1].code });
    expect(loadIdentity('room-1')?.name).toBe('Rima Akter');
    expect(again.textContent).toContain('Rima Akter');
    clearIdentity('room-1');
  });
});
