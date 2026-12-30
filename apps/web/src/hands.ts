import { readRelayConfig } from './relay';
import { feedRoom } from './roomfeed';
import { teacherToken } from './session-store';

/** A waiting student on the gateway's raise-hand list (services/gateway/hands.go). */
export interface RaisedHand {
  name: string;
  at: number;
}

export const STUDENT_NAME_KEY = 'vclass.student-name';

export function readStudentName(): string {
  try {
    return localStorage.getItem(STUDENT_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveStudentName(name: string): void {
  try {
    localStorage.setItem(STUDENT_NAME_KEY, name);
  } catch {
    /* private windows can refuse storage; the name still works for this request */
  }
}

function base(): string | null {
  const relay = readRelayConfig();
  if (relay) return relay.base;
  if (typeof window !== 'undefined') return window.location.origin;
  return null;
}

export type HandMode = 'gateway' | 'relay';

function endpoint(mode: HandMode): string | null {
  const root = base();
  if (!root) return null;
  const room = encodeURIComponent(feedRoom());
  return mode === 'relay' ? `${root}/api/classroom/${room}/hand` : `${root}/api/gateway/hand/${room}`;
}

function teacherHeaders(mode: HandMode, json = false): Record<string, string> {
  const token = mode === 'relay' ? readRelayConfig()?.token : teacherToken();
  return { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { 'x-vclass-token': token } : {}) };
}

async function parse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `raise hand failed (${response.status})`);
  return body;
}

export async function raiseHand(name: string, mode: HandMode = 'gateway'): Promise<number> {
  const url = endpoint(mode);
  if (!url) throw new Error('no classroom relay');
  const clean = name.trim();
  if (!clean) throw new Error('আপনার নাম লিখুন · enter your name');
  saveStudentName(clean);
  const body = await parse<{ count: number }>(
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: clean }) }),
  );
  return body.count ?? 0;
}

export async function fetchHands(mode: HandMode = 'gateway'): Promise<RaisedHand[]> {
  const url = endpoint(mode);
  if (!url) return [];
  const response = await fetch(url, { cache: 'no-store', headers: teacherHeaders(mode) });
  if (!response.ok) return [];
  return (await parse<{ hands: RaisedHand[] }>(response)).hands ?? [];
}

export async function lowerHand(name: string, mode: HandMode = 'gateway'): Promise<RaisedHand[]> {
  const url = endpoint(mode);
  if (!url) throw new Error('no classroom relay');
  const body = await parse<{ hands: RaisedHand[] }>(
    await fetch(`${url}?name=${encodeURIComponent(name)}`, { method: 'DELETE', headers: teacherHeaders(mode) }),
  );
  return body.hands ?? [];
}

export async function clearHands(mode: HandMode = 'gateway'): Promise<void> {
  const url = endpoint(mode);
  if (!url) throw new Error('no classroom relay');
  await parse<{ ok: boolean }>(await fetch(url, { method: 'DELETE', headers: teacherHeaders(mode) }));
}
