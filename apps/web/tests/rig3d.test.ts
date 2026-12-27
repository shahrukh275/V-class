import { describe, expect, it } from 'vitest';
import { blinkAt, gestureArm, poseAt, type Joint } from '../src/engine/rig3d';
import type { AvatarState } from '../src/engine/types';

const base: AvatarState = { x: 0, y: 0, depth: 0, rotation: 0, facing: 'students', pose: 'idle' };
const at = (over: Partial<AvatarState>): AvatarState => ({ ...base, ...over });

describe('the 3D rig pose is pure and deterministic', () => {
  it('turns the body away when the teacher faces the board', () => {
    expect(poseAt(at({ facing: 'students' }), 0, 0).yaw).toBe(0);
    expect(poseAt(at({ facing: 'board' }), 0, 0).yaw).toBeCloseTo(Math.PI, 6);
  });

  it('maps the teacher turn control from degrees to radians', () => {
    expect(poseAt(at({ rotation: 90 }), 0, 0).turn).toBeCloseTo(Math.PI / 2, 6);
    expect(poseAt(at({ rotation: 0 }), 0, 0).turn).toBe(0);
  });

  it('clamps the mouth and ignores NaN', () => {
    expect(poseAt(base, 5, 0).mouth).toBe(1);
    expect(poseAt(base, -2, 0).mouth).toBe(0);
    expect(poseAt(base, Number.NaN, 0).mouth).toBe(0);
  });

  it('blinks once per period and stays in range', () => {
    expect(blinkAt(0)).toBe(0);
    expect(blinkAt(45)).toBeCloseTo(1, 6);
    expect(blinkAt(100)).toBe(0);
    // negative time wraps to just before the period end, outside the blink window, and must not throw
    expect(blinkAt(-45)).toBe(0);
    expect(blinkAt(Number.NaN)).toBe(0);
    for (let t = 0; t < 12_000; t += 137) {
      expect(blinkAt(t)).toBeGreaterThanOrEqual(0);
      expect(blinkAt(t)).toBeLessThanOrEqual(1);
    }
  });

  it('walking moves the legs in opposite directions', () => {
    const pose = poseAt(at({ pose: 'walk' }), 0, 250);
    const hipL = pose.joints.hipL[0] as number;
    const hipR = pose.joints.hipR[0] as number;
    expect(Math.sign(hipL)).toBe(-Math.sign(hipR));
    expect(Math.abs(hipL)).toBeGreaterThan(0);
  });

  it('writing bends the right arm while the left stays quiet', () => {
    const pose = poseAt(at({ pose: 'write' }), 0, 0);
    expect(Math.abs(pose.joints.shoulderR[2] as number)).toBeGreaterThan(0.5);
    expect(Math.abs(pose.joints.elbowR[2] as number)).toBeGreaterThan(0.1);
    expect(Math.abs(pose.joints.elbowL[0] as number)).toBeLessThan(0.3);
  });

  it('aims the writing arm at the target, and flips when the body faces the board', () => {
    const right = gestureArm(at({ x: 320, y: 720, pose: 'write', facing: 'students', gesture: { x: 900, y: 400 } }));
    const left = gestureArm(at({ x: 320, y: 720, pose: 'write', facing: 'students', gesture: { x: 40, y: 400 } }));
    const behind = gestureArm(at({ x: 320, y: 720, pose: 'write', facing: 'board', gesture: { x: 900, y: 400 } }));
    expect(right).not.toBeNull();
    expect(left).not.toBeNull();
    expect(behind).not.toBeNull();
    expect(right!.side).toBe('R');
    expect(right!.shoulderZ).toBeGreaterThan(0.2);
    expect(left!.side).toBe('L');
    expect(left!.shoulderZ).toBeLessThan(0);
    // facing the board mirrors the screen direction, so the near arm changes side
    expect(behind!.side).toBe('L');
    expect(poseAt(at({ pose: 'point', facing: 'students', gesture: { x: 900, y: 400 } }), 0, 0).arm).toBe('R');
    expect(poseAt(at({ pose: 'idle' }), 0, 0).arm).toBeNull();
    expect(gestureArm(at({ pose: 'write' }))).toBeNull();
  });

  it('bends the elbow for a target the arm cannot reach straight', () => {
    const near = gestureArm(at({ x: 320, y: 720, pose: 'write', facing: 'students', gesture: { x: 360, y: 253 } }));
    expect(near).not.toBeNull();
    expect(near!.elbowZ).toBeGreaterThan(1);
  });

  it('returns finite numbers for hostile input', () => {
    const pose = poseAt(at({ rotation: Number.NaN, pose: 'walk' }), Number.NaN, Number.NaN);
    const names = Object.keys(pose.joints) as Joint[];
    for (const name of names) {
      for (const value of pose.joints[name]) expect(Number.isFinite(value)).toBe(true);
    }
    expect(Number.isFinite(pose.bob)).toBe(true);
    expect(Number.isFinite(pose.turn)).toBe(true);
  });

  it('gives the same pose for the same inputs', () => {
    const a = poseAt(at({ pose: 'talk' }), 0.4, 1234);
    const b = poseAt(at({ pose: 'talk' }), 0.4, 1234);
    expect(a).toEqual(b);
  });
});
