import type { ClassroomSnapshot } from './engine/types';

/**
 * Local presentation channel: the teacher window publishes the authoritative snapshot and the
 * student window renders it. Same machine, same origin, no server, no network.
 */
type Message =
  | { t: 'snapshot'; snapshot: ClassroomSnapshot }
  | { t: 'hello'; from: 'student' };

const CHANNEL = 'vclass-classroom';

export type SyncChannel = ReturnType<typeof createSyncChannel>;

export function createSyncChannel(role: 'teacher' | 'student') {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  let closed = false;

  const post = (msg: Message) => {
    if (!channel || closed) return;
    try {
      channel.postMessage(msg);
    } catch {
      // the browser can close a channel without warning; a dropped snapshot is recoverable
    }
  };

  const listen = (handler: (ev: MessageEvent<Message>) => void) => {
    if (!channel) return () => {};
    const listener = (ev: MessageEvent<Message>) => {
      if (!closed) handler(ev);
    };
    channel.addEventListener('message', listener);
    return () => channel.removeEventListener('message', listener);
  };

  return {
    publish(snapshot: ClassroomSnapshot) {
      if (role === 'teacher') post({ t: 'snapshot', snapshot });
    },
    requestSnapshot() {
      post({ t: 'hello', from: 'student' });
    },
    onSnapshot(handler: (s: ClassroomSnapshot) => void) {
      return listen((ev) => {
        if (ev.data?.t === 'snapshot') handler(ev.data.snapshot);
      });
    },
    onHello(handler: () => void) {
      return listen((ev) => {
        if (ev.data?.t === 'hello') handler();
      });
    },
    close() {
      closed = true;
      channel?.close();
    },
  };
}
