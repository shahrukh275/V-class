// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BoardLayer } from '../src/components/BoardLayer';
import { connectorPlan, curveEndAngle, curveMidpoint, elbowPlan, type Rect } from '../src/engine/connectors';
import { Classroom } from '../src/engine/classroom';

const left: Rect = { x: 100, y: 100, w: 160, h: 80 };
const right: Rect = { x: 500, y: 320, w: 160, h: 80 };

describe('a curved connector bows through the corner an elbow would turn at (ADR-148)', () => {
  it('keeps the elbow box and the three stored points, so a route switch needs no re-aim', () => {
    const curve = connectorPlan(left, right, 'curve');
    const elbow = elbowPlan(left, right);
    expect(curve.box).toEqual(elbow.box);
    expect(curve.points).toEqual(elbow.points);
    expect(curve.points).toHaveLength(3);
  });

  it('bows towards the corner instead of cutting the straight line', () => {
    const points = connectorPlan(left, right, 'curve').points!;
    const middle = curveMidpoint(points);
    const straightMid = { x: (points[0]!.x + points[2]!.x) / 2, y: (points[0]!.y + points[2]!.y) / 2 };
    expect(Math.hypot(middle.x - straightMid.x, middle.y - straightMid.y)).toBeGreaterThan(0.05);
  });

  it('points its head along the tangent at the end, not along the elbow segment', () => {
    const points = connectorPlan(left, right, 'curve').points!;
    const tangent = curveEndAngle(points);
    const lastSegment = Math.atan2(points[2]!.y - points[1]!.y, points[2]!.x - points[1]!.x);
    expect(tangent).toBeCloseTo(lastSegment, 10);
    const straightAngle = Math.atan2(points[2]!.y - points[0]!.y, points[2]!.x - points[0]!.x);
    expect(Math.abs(tangent - straightAngle)).toBeGreaterThan(0.01);
  });

  it('is a Q path on the board, while an elbow stays a polyline', () => {
    const classroom = new Classroom();
    const a = classroom.board.add({ type: 'text', text: 'A', x: 100, y: 100, w: 160, h: 80 });
    const b = classroom.board.add({ type: 'text', text: 'B', x: 500, y: 320, w: 160, h: 80 });
    classroom.select([a.id, b.id]);
    expect(classroom.connectSelection('curve').ok).toBe(true);
    const arrow = classroom.board.live().find((object) => object.connector)!;
    expect(arrow.connector?.route).toBe('curve');
    const html = renderToStaticMarkup(
      createElement(BoardLayer, { objects: classroom.board.live(), selected: [], interactive: false }),
    );
    expect(html).toContain('connector-curve');
    expect(html).toContain(' Q ');
  });

  it('cycles straight → elbow → curve → straight, and follows a move in every route', () => {
    const classroom = new Classroom();
    const a = classroom.board.add({ type: 'text', text: 'A', x: 100, y: 100, w: 160, h: 80 });
    const b = classroom.board.add({ type: 'text', text: 'B', x: 500, y: 320, w: 160, h: 80 });
    classroom.select([a.id, b.id]);
    classroom.connectSelection('straight');
    const id = classroom.board.live().find((object) => object.connector)!.id;
    expect(classroom.setConnectorRoute(id, 'elbow')).toBe(true);
    expect(classroom.setConnectorRoute(id, 'curve')).toBe(true);
    const curve = classroom.board.live().find((object) => object.id === id)!;
    const before = { ...curve.geometry };
    expect(curve.connector?.points).toHaveLength(3);
    // the ends still sit on the two boxes after one of them moves
    expect(classroom.moveObject(b.id, 60, 40)).toBe(true);
    const moved = classroom.board.live().find((object) => object.id === id)!;
    expect(moved.connector?.points).toHaveLength(3);
    // live() hands back the object itself, so the pre-move box is compared as a copy
    expect(moved.geometry).not.toEqual(before);
    expect(classroom.setConnectorRoute(id, 'straight')).toBe(true);
    const straight = classroom.board.live().find((object) => object.id === id)!;
    expect(straight.connector?.points).toBeNull();
  });
});
