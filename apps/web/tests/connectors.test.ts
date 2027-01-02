import { describe, expect, it } from 'vitest';
import { connectorBox, connectorEnds, connectorPlan, edgePoint, elbowPlan, elbowPoints } from '../src/engine/connectors';
import { Board } from '../src/engine/board';
import { Classroom } from '../src/engine/classroom';

const at = (x: number, y: number, w = 200, h = 100) => ({ x, y, w, h });

describe('a connector between two boxes', () => {
  it('leaves the box on the edge that faces the other box, never from the centre', () => {
    const left = at(0, 0, 100, 100);
    const point = edgePoint(left, { x: 400, y: 50 });
    expect(point).toEqual({ x: 100, y: 50 });
    expect(edgePoint(left, { x: 50, y: 900 }).y).toBe(100);
  });

  it('runs flat between two boxes that sit side by side', () => {
    const box = connectorBox(at(0, 0, 100, 100), at(300, 0, 100, 100));
    expect(box.rotation).toBe(0);
    expect(box.w).toBe(200);
    const ends = connectorEnds(box);
    expect(ends.from.x).toBeCloseTo(100, 0);
    expect(ends.to.x).toBeCloseTo(300, 0);
    expect(ends.from.y).toBeCloseTo(50, 0);
  });

  it('stands upright between two boxes stacked one above the other', () => {
    const box = connectorBox(at(0, 0, 100, 100), at(0, 400, 100, 100));
    expect(box.rotation).toBe(90);
    const ends = connectorEnds(box);
    expect(ends.from.y).toBeCloseTo(100, 0);
    expect(ends.to.y).toBeCloseTo(400, 0);
  });
});

describe('connectors on the board', () => {
  const two = () => {
    const board = new Board();
    const a = board.add({ type: 'text', text: 'A', x: 40, y: 100, w: 200, h: 100 });
    const b = board.add({ type: 'text', text: 'B', x: 500, y: 100, w: 200, h: 100 });
    return { board, a, b };
  };

  it('creates an arrow that remembers both ends', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id)!;
    expect(arrow.shape).toBe('arrow');
    expect(arrow.connector).toMatchObject({ from: a.id, to: b.id, route: 'straight', points: null });
    expect(arrow.geometry.rotation).toBe(0);
  });

  it('refuses to join an object to itself or to something that is gone', () => {
    const { board, a } = two();
    expect(board.connectObjects(a.id, a.id)).toBeNull();
    expect(board.connectObjects(a.id, 'nope')).toBeNull();
  });

  it('follows a box that moves, and one undo puts both back', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id)!;
    const before = { ...arrow.geometry };

    board.moveBy(a.id, 0, 300);
    const moved = board.live().find((object) => object.id === arrow.id)!;
    expect(moved.geometry.rotation).not.toBe(0);
    expect(moved.geometry.y).not.toBe(before.y);

    expect(board.undo()).toBe(true);
    const restored = board.live().find((object) => object.id === arrow.id)!;
    const restoredA = board.live().find((object) => object.id === a.id)!;
    expect(restoredA.geometry.y).toBe(100);
    expect(restored.geometry.rotation).toBe(before.rotation);
    expect(restored.geometry.y).toBe(before.y);
  });

  it('an erased end leaves the arrow where it was drawn, as a plain arrow', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id)!;
    const drawn = { ...arrow.geometry };
    board.eraseIds([b.id]);
    const kept = board.live().find((object) => object.id === arrow.id)!;
    expect(kept.connector).toBeNull();
    expect(kept.geometry).toEqual(drawn);
  });

  it('the teacher joins a selection of exactly two, and anything else is refused', () => {
    const classroom = new Classroom();
    const a = classroom.board.add({ type: 'text', text: 'A', x: 40, y: 100, w: 200, h: 100 });
    const b = classroom.board.add({ type: 'text', text: 'B', x: 500, y: 100, w: 200, h: 100 });
    expect(classroom.connectSelection().ok).toBe(false);

    classroom.select([a.id, b.id]);
    expect(classroom.connectSelection().ok).toBe(true);
    const arrows = classroom.board.live().filter((object) => object.connector);
    expect(arrows).toHaveLength(1);
    expect(arrows[0].connector).toMatchObject({ from: a.id, to: b.id });
  });

  it('the control is on the object tools', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const tools = fs.readFileSync('src/components/ObjectTools.tsx', 'utf8');
    expect(tools).toContain('জোড়ো · Connect');
  });
});

describe('a connector can turn a corner (ADR-124)', () => {
  const two = () => {
    const board = new Board();
    const a = board.add({ type: 'text', text: 'A', x: 40, y: 100, w: 200, h: 100 });
    const b = board.add({ type: 'text', text: 'B', x: 520, y: 420, w: 200, h: 100 });
    return { board, a, b };
  };

  it('runs two right-angled segments from the edge of one box to the edge of the other', () => {
    const from = at(0, 0, 100, 100);
    const to = at(400, 300, 100, 100);
    const plan = elbowPlan(from, to);
    expect(plan.points).toHaveLength(3);
    const [a, corner, b] = elbowPoints(plan.box, plan.points!);
    // it leaves the first box on its right edge and arrives at the second on its left edge
    expect(a.x).toBeCloseTo(100, 0);
    expect(b.x).toBeCloseTo(400, 0);
    // the corner shares one coordinate with each end, which is what makes it a right angle
    expect(corner.x === a.x || corner.x === b.x).toBe(true);
    expect(corner.y === a.y || corner.y === b.y).toBe(true);
    expect(plan.box.rotation).toBe(0);
  });

  it('a straight connector carries no polyline, an elbow does', () => {
    const from = at(0, 0, 100, 100);
    const to = at(400, 300, 100, 100);
    expect(connectorPlan(from, to).points).toBeNull();
    expect(connectorPlan(from, to, 'elbow').points).toHaveLength(3);
  });

  it('an elbow follows a box that moves, and it stays upright', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id, 'সংযোগ', 'elbow')!;
    expect(arrow.connector?.route).toBe('elbow');
    expect(arrow.geometry.rotation).toBe(0);
    const before = JSON.stringify(arrow.connector?.points);

    board.moveBy(b.id, 0, 400);
    const moved = board.live().find((object) => object.id === arrow.id)!;
    expect(moved.geometry.rotation).toBe(0);
    expect(JSON.stringify(moved.connector?.points)).not.toBe(before);
  });

  it('straighten and elbow are one undo step each', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id)!;
    expect(board.setConnectorRoute(arrow.id, 'elbow')?.connector?.route).toBe('elbow');
    expect(board.live().find((object) => object.id === arrow.id)!.connector?.points).toHaveLength(3);

    board.undo();
    const back = board.live().find((object) => object.id === arrow.id)!;
    expect(back.connector?.route).toBe('straight');
    expect(back.connector?.points).toBeNull();
  });

  it('a caption can be put on the line and taken off again', () => {
    const { board, a, b } = two();
    const arrow = board.connectObjects(a.id, b.id, 'সংযোগ', 'elbow')!;
    expect(board.setConnectorCaption(arrow.id, 'কারণ')?.connector?.caption).toBe('কারণ');
    expect(board.setConnectorCaption(arrow.id, '')?.connector?.caption).toBe('');
    expect(board.setConnectorCaption('nope', 'x')).toBeNull();
    expect(board.setConnectorRoute(a.id, 'elbow')).toBeNull();
  });

  it('the teacher picks the elbow when joining, and can switch it afterwards', () => {
    const classroom = new Classroom();
    const a = classroom.board.add({ type: 'text', text: 'A', x: 40, y: 100, w: 200, h: 100 });
    const b = classroom.board.add({ type: 'text', text: 'B', x: 520, y: 420, w: 200, h: 100 });
    classroom.select([a.id, b.id]);
    expect(classroom.connectSelection('elbow').ok).toBe(true);
    const arrow = classroom.board.live().find((object) => object.connector)!;
    expect(arrow.connector?.route).toBe('elbow');

    expect(classroom.setConnectorRoute(arrow.id, 'straight')).toBe(true);
    expect(classroom.board.live().find((object) => object.id === arrow.id)!.connector?.route).toBe('straight');
    expect(classroom.setConnectorCaption(arrow.id, 'পথ')).toBe(true);
  });

  it('the renderer paints the elbow polyline and the caption', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const layer = fs.readFileSync('src/components/BoardLayer.tsx', 'utf8');
    expect(layer).toContain('connector={obj.connector}');
    expect(layer).toContain('function ConnectorBody');
    expect(layer).toContain('connector-caption');
    const tools = fs.readFileSync('src/components/ObjectTools.tsx', 'utf8');
    expect(tools).toContain('কোণা · Elbow');
    expect(tools).toContain('setConnectorCaption');
  });
});

describe('a shape can hold a picture (ADR-115)', () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/AF+3Z0AAAAASUVORK5CYII=';

  it('fills a shape with a local picture and records it on the object', () => {
    const classroom = new Classroom();
    const circle = classroom.board.add({ type: 'shape', shape: 'circle', label: 'বৃত্ত', x: 60, y: 60, w: 200, h: 200 });
    expect(classroom.fillShape(circle.id, png, 'ছবি')).toBe(true);
    const filled = classroom.board.live().find((object) => object.id === circle.id)!;
    expect(filled.fill).toEqual({ src: png, alt: 'ছবি' });
  });

  it('refuses a remote url, an oversized picture and anything that is not a shape', () => {
    const classroom = new Classroom();
    const rect = classroom.board.add({ type: 'shape', shape: 'rect', label: 'আয়ত', x: 40, y: 40, w: 200, h: 120 });
    const text = classroom.board.add({ type: 'text', text: 'লেখা', x: 40, y: 300 });
    expect(classroom.fillShape(rect.id, 'https://example.com/a.png')).toBe(false);
    expect(classroom.fillShape(rect.id, `data:image/png;base64,${'A'.repeat(3_000_001)}`)).toBe(false);
    expect(classroom.fillShape(text.id, png)).toBe(false);
  });

  it('the picture is clipped to the shape outline in the renderer', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const layer = fs.readFileSync('src/components/BoardLayer.tsx', 'utf8');
    expect(layer).toContain("obj.type === 'shape' && obj.fill");
    expect(layer).toContain('clipPath={`url(#clip-${obj.id})`}');
    const tools = fs.readFileSync('src/components/ObjectTools.tsx', 'utf8');
    expect(tools).toContain('ছবি ভরো · Fill');
  });
});
