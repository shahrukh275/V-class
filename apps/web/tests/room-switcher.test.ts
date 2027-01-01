// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { Classroom } from '../src/engine/classroom';
import { forgetRoom, readRoom, roomBook, saveRoom } from '../src/engine/rooms';

const board = (classroom: Classroom, text: string) =>
  classroom.board.add({ type: 'text', text, x: 100, y: 100, w: 200, h: 60 } as never);

describe('one tab can hold several rooms', () => {
  beforeEach(() => {
    for (const entry of roomBook()) forgetRoom(entry.room);
    globalThis.localStorage.clear();
  });

  it('saves the open class under its room and remembers it', () => {
    saveRoom('class-9', { title: 'বিজ্ঞান', subject: 'Science', objects: [1, 2, 3] });
    const book = roomBook();
    expect(book).toHaveLength(1);
    expect(book[0].room).toBe('class-9');
    expect(book[0].title).toBe('বিজ্ঞান');
    expect(book[0].objects).toBe(3);
  });

  it('repairs a broken book instead of throwing', () => {
    globalThis.localStorage.setItem('vclass.rooms.v1', 'not json');
    expect(roomBook()).toHaveLength(0);
    globalThis.localStorage.setItem('vclass.rooms.v1', JSON.stringify({ a: null, b: { title: 'x' } }));
    expect(roomBook()).toHaveLength(0);
  });

  it('switching rooms keeps the first board and loads the second one back', () => {
    const classroom = new Classroom();
    classroom.room = 'class-9';
    board(classroom, 'ক্লাস ৯');
    expect(classroom.switchRoom('class-10')).toBe(true);
    expect(classroom.room).toBe('class-10');
    // a room never opened starts empty
    expect(classroom.snapshot().objects.filter((o) => !(o as { deleted?: boolean }).deleted)).toHaveLength(0);
    board(classroom, 'ক্লাস ১০');
    classroom.switchRoom('class-9');
    const texts = classroom
      .snapshot()
      .objects.filter((o) => !(o as { deleted?: boolean }).deleted)
      .map((o) => o.text);
    expect(texts).toEqual(['ক্লাস ৯']);
    expect(readRoom('class-10')).toBeTruthy();
  });

  it('refuses a blank room and the room already open', () => {
    const classroom = new Classroom();
    classroom.room = 'class-9';
    expect(classroom.switchRoom('   ')).toBe(false);
    expect(classroom.switchRoom('class-9')).toBe(false);
  });

  it('the header offers the switcher and points the relay at the new room', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const view = readFileSync(resolve(__dirname, '../src/views/TeacherView.tsx'), 'utf8');
    expect(view).toContain('<RoomSwitcher classroom={classroom} />');
    const switcher = readFileSync(resolve(__dirname, '../src/components/RoomSwitcher.tsx'), 'utf8');
    expect(switcher).toContain('saveRelayConfig({ ...relay, room: trimmed })');
    expect(switcher).toContain('classroom.switchRoom(trimmed)');
  });
});
