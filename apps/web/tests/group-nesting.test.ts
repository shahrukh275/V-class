import { describe, expect, it } from 'vitest';
import { Board } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';

const add = (board: Board, id: string, x = 100) => board.add({ type: 'text', text: id, x, y: 100, w: 200, h: 60 } as never);

describe('a group can hold a group', () => {
  it('grouping twice makes two levels instead of flattening the first', () => {
    const board = new Board();
    const a = add(board, 'a', 100);
    const b = add(board, 'b', 400);
    const c = add(board, 'c', 700);
    board.group([a.id, b.id]);
    const inner = board.live().find((o) => o.id === a.id)!.group!;
    board.group([a.id, b.id, c.id]);
    const after = board.live();
    const outer = after.find((o) => o.id === a.id)!.group!;
    expect(outer).not.toBe(inner);
    expect(outer.endsWith(`/${inner}`)).toBe(true);
    // the object that joined from outside sits at the top level only
    expect(after.find((o) => o.id === c.id)!.group).toBe(Board.topGroup(outer));
    // both levels still resolve from the outside
    expect(board.groupMembers(Board.topGroup(outer)).map((o) => o.id).sort()).toEqual([a.id, b.id, c.id].sort());
    expect(board.groupMembers(inner).map((o) => o.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('takes one level out at a time, and the last undo gives the block back', () => {
    const board = new Board();
    const a = add(board, 'a', 100);
    const b = add(board, 'b', 400);
    board.group([a.id, b.id]);
    const first = board.live().find((o) => o.id === a.id)!.group!;
    board.group([a.id, b.id]);
    expect(board.live().find((o) => o.id === a.id)!.group!.includes('/')).toBe(true);
    board.ungroup([a.id, b.id]);
    expect(board.live().find((o) => o.id === a.id)!.group).toBe(first);
    board.ungroup([a.id, b.id]);
    expect(board.live().find((o) => o.id === a.id)!.group).toBeNull();
  });

  it('a fresh group id never collides with a nested one already on the board', () => {
    const board = new Board();
    const a = add(board, 'a', 100);
    const b = add(board, 'b', 400);
    board.group([a.id, b.id]);
    board.group([a.id, b.id]);
    const ids = new Set(board.live().map((o) => o.group ?? ''));
    const deepest = [...ids].sort((x, y) => y.length - x.length)[0];
    const fresh = board.nextGroupId();
    for (const level of deepest.split('/')) expect(level).not.toBe(fresh);
  });
});

describe('the classroom chooses a nested group from the outside in', () => {
  const build = () => {
    const classroom = new Classroom();
    const a = classroom.board.add({ type: 'text', text: 'a', x: 100, y: 100, w: 200, h: 60 } as never);
    const b = classroom.board.add({ type: 'text', text: 'b', x: 400, y: 100, w: 200, h: 60 } as never);
    const c = classroom.board.add({ type: 'text', text: 'c', x: 700, y: 100, w: 200, h: 60 } as never);
    return { classroom, a, b, c };
  };

  it('one click selects the whole outer group', () => {
    const { classroom, a, b, c } = build();
    classroom.board.group([a.id, b.id]);
    classroom.board.group([a.id, b.id, c.id]);
    classroom.select([a.id]);
    expect(classroom.selected.slice().sort()).toEqual([a.id, b.id, c.id].sort());
  });

  it('dragging any member moves the whole outer group', () => {
    const { classroom, a, b, c } = build();
    classroom.board.group([a.id, b.id]);
    classroom.board.group([a.id, b.id, c.id]);
    const before = classroom.board.live().map((o) => ({ id: o.id, x: o.geometry.x }));
    classroom.moveObject(a.id, 40, 0);
    const after = classroom.board.live().map((o) => ({ id: o.id, x: o.geometry.x }));
    for (const start of before) expect(after.find((o) => o.id === start.id)!.x).toBe(start.x + 40);
  });

  it('one undo takes a nested grouping back', () => {
    const { classroom, a, b, c } = build();
    classroom.board.group([a.id, b.id]);
    const groupOf = () => classroom.snapshot().objects.find((o) => o.id === a.id)!.group;
    const inner = groupOf();
    classroom.select([a.id]);
    classroom.toggleSelection(c.id);
    classroom.groupSelection();
    expect(groupOf()).not.toBe(inner);
    classroom.board.undo();
    expect(groupOf()).toBe(inner);
  });
});

describe('a lasso selection turns as one block', () => {
  it('a rubber band over three objects turns every one of them by the same handle', () => {
    const classroom = new Classroom();
    const a = classroom.board.add({ type: 'shape', shape: 'rect', x: 100, y: 100, w: 200, h: 120 } as never);
    const b = classroom.board.add({ type: 'shape', shape: 'rect', x: 360, y: 100, w: 200, h: 120 } as never);
    const c = classroom.board.add({ type: 'text', text: 'c', x: 640, y: 100, w: 200, h: 60 } as never);
    classroom.selectInRect({ x: 60, y: 60, w: 900, h: 260 });
    expect(classroom.selected.slice().sort()).toEqual([a.id, b.id, c.id].sort());
    classroom.beginRotate();
    classroom.rotateSelectionBy(30);
    const turned = classroom.snapshot().objects.filter((o) => o.id === a.id || o.id === b.id || o.id === c.id);
    expect(turned.every((o) => o.geometry.rotation === 30)).toBe(true);
    classroom.board.undo();
    const back = classroom.snapshot().objects.filter((o) => o.id === a.id || o.id === b.id || o.id === c.id);
    expect(back.every((o) => o.geometry.rotation === 0)).toBe(true);
  });
});
