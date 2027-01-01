import { cleanPhoto, PHOTO_HARD_CAP } from './engine/photo';
import { readRelayConfig } from './relay';
import { saveBlob } from './save-file';
import { teacherToken } from './session-store';

/** The gateway's per-room notice board and private student inbox (services/gateway/feed.go). */
export interface RoomPost {
  id: string;
  kind: 'message' | 'link' | 'file';
  author: 'teacher' | 'student';
  name?: string;
  text?: string;
  url?: string;
  file?: string;
  filename?: string;
  mime?: string;
  size?: number;
  private?: boolean;
  at: number;
}

export interface NewRoomPost {
  kind: 'message' | 'link';
  name?: string;
  text?: string;
  url?: string;
}

export const MAX_FEED_FILE = 5 * 1024 * 1024;
const ALLOWED = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
const BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function base(): string | null {
  const relay = readRelayConfig();
  if (relay) return relay.base;
  if (typeof window !== 'undefined') return window.location.origin;
  return null;
}

export function feedRoom(): string {
  return readRelayConfig()?.room ?? new URLSearchParams(window.location.search).get('room') ?? 'classroom';
}

function endpoint(suffix: string): string | null {
  const root = base();
  if (!root) return null;
  return `${root}/api/gateway/room/${encodeURIComponent(feedRoom())}/${suffix}`;
}

function teacherHeaders(json = false): Record<string, string> {
  const token = teacherToken();
  return { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { 'x-vclass-token': token } : {}) };
}

async function parse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `room feed failed (${response.status})`);
  return body;
}

export async function fetchRoomFeed(): Promise<RoomPost[]> {
  const url = endpoint('feed');
  if (!url) return [];
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) return [];
  return (await parse<{ posts: RoomPost[] }>(response)).posts ?? [];
}

export async function fetchRoomInbox(): Promise<RoomPost[]> {
  const url = endpoint('inbox');
  if (!url) return [];
  const response = await fetch(url, { cache: 'no-store', headers: teacherHeaders() });
  if (!response.ok) return [];
  return (await parse<{ posts: RoomPost[] }>(response)).posts ?? [];
}

export async function postTeacherPost(input: NewRoomPost): Promise<RoomPost> {
  const url = endpoint('feed');
  if (!url) throw new Error('no classroom relay');
  const body = await parse<{ post: RoomPost }>(
    await fetch(url, { method: 'POST', headers: teacherHeaders(true), body: JSON.stringify(input) }),
  );
  return body.post;
}

export async function postStudentPost(input: NewRoomPost & { name: string }): Promise<RoomPost> {
  const url = endpoint('inbox');
  if (!url) throw new Error('no classroom relay');
  const body = await parse<{ post: RoomPost }>(
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }),
  );
  return body.post;
}

/**
 * The type gate. A photo is not refused for being big: `cleanPhoto` redraws it at 1600 px first, so a
 * normal phone photo fits the cap. A PDF is sent as it is, so it must fit already.
 */
export function fileAllowed(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const type = file.type || BY_EXTENSION[extension] || '';
  if (!ALLOWED.has(type)) return 'PDF, PNG, JPEG বা WebP দিন · use PDF, PNG, JPEG or WebP';
  const photo = type !== 'application/pdf';
  if (photo && file.size > PHOTO_HARD_CAP) {
    return 'ছবিটি ২৫ MB-এর বেশি · the picture is larger than 25 MB';
  }
  if (!photo && file.size > MAX_FEED_FILE) return 'ফাইল ৫ MB-এর বেশি · file is larger than 5 MB';
  return null;
}

export async function uploadRoomFile(input: {
  file: File;
  caption?: string;
  name?: string;
  teacher: boolean;
}): Promise<RoomPost> {
  const problem = fileAllowed(input.file);
  if (problem) throw new Error(problem);
  const url = endpoint('upload');
  if (!url) throw new Error('no classroom relay');
  // GPS and device metadata never leave the device: the picture is redrawn before it is sent.
  const { file } = await cleanPhoto(input.file);
  if (file.size > MAX_FEED_FILE) throw new Error('ফাইল ৫ MB-এর বেশি · file is larger than 5 MB');
  const form = new FormData();
  form.append('file', file);
  if (input.caption?.trim()) form.append('caption', input.caption.trim());
  if (input.name?.trim()) form.append('name', input.name.trim());
  const body = await parse<{ post: RoomPost }>(
    await fetch(url, { method: 'POST', headers: teacherHeaders(), body: form }),
  );
  return body.post;
}

export function roomFileUrl(post: RoomPost): string | null {
  if (!post.file) return null;
  const root = base();
  if (!root) return null;
  return `${root}/api/gateway/room/${encodeURIComponent(feedRoom())}/file/${encodeURIComponent(post.file)}`;
}

/** Files may be private (student submissions), so download through fetch with the teacher token. */
export async function downloadRoomFile(post: RoomPost, teacher: boolean): Promise<void> {
  const url = roomFileUrl(post);
  if (!url) throw new Error('no classroom relay');
  const response = await fetch(url, { headers: teacher ? teacherHeaders() : {} });
  if (!response.ok) throw new Error(`download failed (${response.status})`);
  await saveBlob(await response.blob(), post.filename || 'vclass-file');
}
