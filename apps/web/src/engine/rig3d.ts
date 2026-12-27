import { BOARD_HEIGHT, type AvatarPose, type AvatarState } from './types';

/** The joints the 3D renderer animates. Kept deliberately small: a humanoid does not need more. */
export type Joint =
  | 'spine'
  | 'head'
  | 'shoulderL'
  | 'elbowL'
  | 'shoulderR'
  | 'elbowR'
  | 'hipL'
  | 'kneeL'
  | 'hipR'
  | 'kneeR';

export interface RigPose {
  /** body yaw: 0 faces the students, PI faces the board */
  yaw: number;
  /** the teacher's own turn control, radians */
  turn: number;
  /** vertical breathing/walk bob, metres */
  bob: number;
  mouth: number;
  blink: number;
  /** the hand holding the marker, when the arm is aiming at a target */
  arm: 'L' | 'R' | null;
  joints: Record<Joint, [number, number, number]>;
}

const DEG = Math.PI / 180;

/** The 3D box is 80% of the board (ADR-036); the rig is 1.79 model units tall. */
const BOX_H = BOARD_HEIGHT * 0.8;
const MODEL_H = 1.79;
const SHOULDER_H = 1.45;
const UPPER_ARM = 0.3;
const FOREARM = 0.29;
const ARM_MIN = Math.abs(UPPER_ARM - FOREARM) + 0.02;
const ARM_MAX = UPPER_ARM + FOREARM - 0.01;
const ARM_LIMIT = 2.7;

export interface ArmAim {
  /** the near-side arm; pointing across the chest looks wrong */
  side: 'L' | 'R';
  shoulderZ: number;
  elbowZ: number;
}

/**
 * Planar two-bone aim for the pointing/writing arm. The target is a board-space point; the result is
 * the shoulder and elbow rotation about Z so the hand points at it. Not full-body IK and no collision:
 * a distant target is aimed at, not reached.
 */
export function gestureArm(avatar: AvatarState): ArmAim | null {
  const g = avatar.gesture;
  if (!g || !Number.isFinite(g.x) || !Number.isFinite(g.y)) return null;
  const box = BOX_H * (1 + (Number.isFinite(avatar.depth) ? avatar.depth : 0) * 0.12);
  const scale = MODEL_H / box;
  const shoulderY = avatar.y - box * (SHOULDER_H / MODEL_H);
  const dx = (g.x - avatar.x) * scale;
  const up = (shoulderY - g.y) * scale;
  const lx = avatar.facing === 'board' ? -dx : dx;
  const side: 'L' | 'R' = lx >= 0 ? 'R' : 'L';
  const shoulderX = side === 'R' ? 0.215 : -0.215;
  const ax = lx - shoulderX;
  const d = Math.min(ARM_MAX, Math.max(ARM_MIN, Math.hypot(ax, up)));
  const target = Math.atan2(ax, -up);
  const cosElbow = Math.max(-1, Math.min(1, (d * d - UPPER_ARM * UPPER_ARM - FOREARM * FOREARM) / (2 * UPPER_ARM * FOREARM)));
  const elbowZ = Math.min(ARM_LIMIT, Math.acos(cosElbow));
  const shoulderZ = target - Math.atan2(FOREARM * Math.sin(elbowZ), UPPER_ARM + FOREARM * Math.cos(elbowZ));
  const clamp = (v: number) => Math.max(-ARM_LIMIT, Math.min(ARM_LIMIT, v));
  return { side, shoulderZ: clamp(shoulderZ), elbowZ };
}
const BLINK_PERIOD = 5_700;
const BLINK_MS = 90;

/** Deterministic blink: closed once per period, 0 elsewhere. Pure, so it is unit-tested. */
export function blinkAt(timeMs: number): number {
  if (!Number.isFinite(timeMs)) return 0;
  const t = ((timeMs % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD;
  return t < BLINK_MS ? Math.sin((t / BLINK_MS) * Math.PI) : 0;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

const zero = (): [number, number, number] => [0, 0, 0];

function poseFor(pose: AvatarPose, phase: number): Partial<Record<Joint, [number, number, number]>> {
  const swing = Math.sin(phase * 4);
  switch (pose) {
    case 'walk':
      return {
        hipL: [swing * 0.5, 0, 0],
        hipR: [-swing * 0.5, 0, 0],
        kneeL: [Math.max(0, -swing) * 0.7, 0, 0],
        kneeR: [Math.max(0, swing) * 0.7, 0, 0],
        shoulderL: [swing * 0.35, 0, 0.06],
        shoulderR: [-swing * 0.35, 0, -0.06],
      };
    case 'write':
      return {
        shoulderR: [-0.2, 0, 2.1],
        elbowR: [-0.15, 0, 0.15],
        shoulderL: [-0.22, 0, 0.12],
        elbowL: [-0.2, 0, 0],
        head: [0.16, 0, 0],
      };
    case 'erase':
      return {
        shoulderR: [-0.2, 0, 2.35],
        elbowR: [-0.1, 0, 0.1],
        shoulderL: [-0.18, 0, 0.1],
        head: [0.12, 0, 0],
      };
    case 'point':
      return {
        shoulderR: [-0.2, 0, 1.68],
        elbowR: [-0.05, 0, 0],
        shoulderL: [-0.18, 0, 0.1],
      };
    case 'talk':
      return {
        shoulderL: [-0.35, 0, 0.25],
        elbowL: [-0.45, 0, 0],
        shoulderR: [-0.3, 0, -0.22],
        elbowR: [-0.4, 0, 0],
      };
    default:
      return {
        shoulderL: [-0.05, 0, 0.1],
        shoulderR: [-0.05, 0, -0.1],
      };
  }
}

/**
 * Pure mapping from classroom state to a rig pose. The renderer only applies numbers; it never decides
 * behaviour, so the same pose can be unit-tested and later reused by a glTF rig unchanged.
 */
export function poseAt(avatar: AvatarState, mouth: number, timeMs: number): RigPose {
  const time = Number.isFinite(timeMs) ? timeMs : 0;
  const phase = time / 1000;
  const joints: Record<Joint, [number, number, number]> = {
    spine: zero(),
    head: zero(),
    shoulderL: zero(),
    elbowL: zero(),
    shoulderR: zero(),
    elbowR: zero(),
    hipL: zero(),
    kneeL: zero(),
    hipR: zero(),
    kneeR: zero(),
  };
  const special = poseFor(avatar.pose, phase);
  for (const [name, value] of Object.entries(special) as [Joint, [number, number, number]][]) {
    joints[name] = [value[0], value[1], value[2]];
  }
  const aim =
    avatar.pose === 'write' || avatar.pose === 'erase' || avatar.pose === 'point' ? gestureArm(avatar) : null;
  if (aim) {
    joints.shoulderL = [0, 0, 0];
    joints.elbowL = [0, 0, 0];
    joints.shoulderR = [0, 0, 0];
    joints.elbowR = [0, 0, 0];
    if (aim.side === 'L') {
      joints.shoulderL = [0, 0, aim.shoulderZ];
      joints.elbowL = [0, 0, aim.elbowZ];
    } else {
      joints.shoulderR = [0, 0, aim.shoulderZ];
      joints.elbowR = [0, 0, aim.elbowZ];
    }
  }
  // idle life: a slow breath and a small head turn, never enough to look broken
  joints.spine[0] += Math.sin(phase * 0.9) * 0.02;
  joints.head[1] += Math.sin(phase * 0.5) * 0.05;
  if (avatar.pose === 'talk') joints.head[0] += Math.sin(phase * 1.9) * 0.03;
  const bob = avatar.pose === 'walk' ? Math.abs(Math.sin(phase * 4)) * 0.02 : Math.sin(phase * 1.6) * 0.006;
  return {
    yaw: avatar.facing === 'board' ? Math.PI : 0,
    turn: Number.isFinite(avatar.rotation) ? avatar.rotation * DEG : 0,
    bob,
    mouth: clamp01(mouth),
    blink: blinkAt(time),
    arm: aim?.side ?? null,
    joints,
  };
}
