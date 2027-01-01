/**
 * The classroom's recording store: the teacher's finished WebM is uploaded to the local server (or the
 * gateway) and any device holding the room link can watch it again. The file never passes through a third
 * party; it sits beside the classroom data.
 */

export interface StoredRecording {
  id: string;
  name: string;
  size: number;
  at: number;
  mime: string;
}

export interface RecordingTarget {
  base: string;
  room: string;
  token?: string;
}

function trimBase(base: string): string {
  return base.replace(/\/+$/, '');
}

export function recordingsUrl(base: string, room: string): string {
  return `${trimBase(base)}/api/recordings/${encodeURIComponent(room)}`;
}

export function recordingFileUrl(base: string, room: string, id: string): string {
  return `${recordingsUrl(base, room)}/${encodeURIComponent(id)}`;
}

function authHeaders(token?: string): Record<string, string> {
  return token ? { 'x-vclass-token': token } : {};
}

/** A size a teacher can read at a glance: 3.4 MB, 812 KB. */
/** A recording's date, in the classroom's own Bengali/English pair. */
export function recordedAtLabel(at: number, lang: 'bn' | 'en' = 'bn'): string {
  if (!Number.isFinite(at) || at <= 0) return lang === 'bn' ? 'সময় অজানা' : 'time unknown';
  const when = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())} ${pad(when.getHours())}:${pad(when.getMinutes())}`;
}

export function sizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function listRecordings(target: RecordingTarget): Promise<StoredRecording[]> {
  const response = await fetch(recordingsUrl(target.base, target.room), {
    headers: authHeaders(target.token),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(await failure(response));
  const body = (await response.json()) as { recordings?: StoredRecording[] };
  return Array.isArray(body.recordings) ? body.recordings : [];
}

export async function uploadRecording(
  target: RecordingTarget,
  blob: Blob,
  name: string,
): Promise<StoredRecording> {
  if (!blob.size) throw new Error('the recording is empty');
  const response = await fetch(recordingsUrl(target.base, target.room), {
    method: 'POST',
    headers: {
      ...authHeaders(target.token),
      'content-type': blob.type || 'video/webm',
      // a header is visible ASCII only, so a Bengali lesson name is percent-encoded here and
      // decoded by the server before it becomes a file name
      'x-vclass-name': encodeURIComponent(name),
    },
    body: blob,
  });
  if (!response.ok) throw new Error(await failure(response));
  const body = (await response.json()) as { recording?: StoredRecording };
  if (!body.recording) throw new Error('the server did not return the stored recording');
  return body.recording;
}

export async function deleteRecording(target: RecordingTarget, id: string): Promise<void> {
  const response = await fetch(recordingFileUrl(target.base, target.room, id), {
    method: 'DELETE',
    headers: authHeaders(target.token),
  });
  if (!response.ok) throw new Error(await failure(response));
}

async function failure(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // a proxy may answer with HTML; the status is still the truth
  }
  return `the classroom answered ${response.status}`;
}
