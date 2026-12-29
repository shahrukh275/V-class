import * as THREE from 'three';
import { poseAt, type Joint } from '../engine/rig3d';
import { lookById, type TeacherLook } from '../engine/look';
import type { AvatarState } from '../engine/types';

export interface AvatarScene {
  update(avatar: AvatarState, mouth: number, timeMs: number): void;
  /** Repaint coat, skin and hair without rebuilding the rig (ADR-061). */
  setLook(look: TeacherLook): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

/**
 * A procedural, low-poly humanoid: primitives and a ten-joint rig, no downloaded mesh or texture.
 * That keeps the whole 3D path free of asset licences and of a per-viewer GPU server, and the figure
 * still walks, points, writes, turns, blinks and moves its mouth with the real teacher's voice.
 */
export function createAvatarScene(canvas: HTMLCanvasElement, onFail?: () => void, initialLook?: TeacherLook): AvatarScene {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
  // frame the 1.79-unit rig inside the avatar box: feet on the floor, head near the top, no wasted margin
  camera.position.set(0, 0.93, 2.63);
  camera.lookAt(0, 0.93, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4250, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.25);
  key.position.set(2.4, 4, 3.2);
  scene.add(key);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const geometry = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const material = (color: number): THREE.MeshLambertMaterial => {
    const m = new THREE.MeshLambertMaterial({ color });
    materials.push(m);
    return m;
  };

  const skin = material(0xe8b48c);
  const shirt = material(0x2f5d8a);
  const trousers = material(0x243b53);
  const hairMat = material(0x20262e);
  const dark = material(0x161c24);
  const markerMat = material(0x0d1117);
  const collarMat = material(0xdfe8f2);
  const tieMat = material(0x16283d);
  const shoeMat = material(0x0f1622);

  /** A colour string from the look book becomes the mesh colour; a bad value keeps the last one. */
  const repaint = (mat: THREE.MeshLambertMaterial, value: string) => {
    try {
      mat.color.set(value);
    } catch {
      /* keep the previous colour rather than paint the teacher black */
    }
  };
  const setLook = (look: TeacherLook) => {
    repaint(skin, look.skin);
    repaint(shirt, look.coat);
    repaint(trousers, look.trousers);
    repaint(hairMat, look.hair);
    repaint(collarMat, look.shirt);
    repaint(tieMat, look.tie);
    repaint(shoeMat, look.shoes);
  };
  setLook(initialLook ?? lookById('classic'));

  const headGeo = geometry(new THREE.SphereGeometry(0.115, 18, 14));
  const eyeGeo = geometry(new THREE.SphereGeometry(0.021, 10, 8));
  const earGeo = geometry(new THREE.SphereGeometry(0.026, 8, 6));
  const handGeo = geometry(new THREE.SphereGeometry(0.043, 10, 8));
  const neckGeo = geometry(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10));
  const torsoGeo = geometry(new THREE.CylinderGeometry(0.19, 0.165, 0.55, 10));
  const hipsGeo = geometry(new THREE.CylinderGeometry(0.16, 0.155, 0.18, 10));
  const collarGeo = geometry(new THREE.BoxGeometry(0.16, 0.035, 0.02));
  const tieGeo = geometry(new THREE.BoxGeometry(0.035, 0.2, 0.015));
  const upperGeo = geometry(new THREE.CylinderGeometry(0.042, 0.05, 0.3, 8));
  const foreGeo = geometry(new THREE.CylinderGeometry(0.036, 0.042, 0.28, 8));
  const thighGeo = geometry(new THREE.CylinderGeometry(0.055, 0.065, 0.45, 8));
  const shinGeo = geometry(new THREE.CylinderGeometry(0.045, 0.055, 0.45, 8));
  const footGeo = geometry(new THREE.BoxGeometry(0.1, 0.06, 0.2));
  const browGeo = geometry(new THREE.BoxGeometry(0.05, 0.009, 0.012));
  const noseGeo = geometry(new THREE.ConeGeometry(0.02, 0.05, 8));
  const mouthGeo = geometry(new THREE.BoxGeometry(0.075, 0.02, 0.02));
  const hairGeo = geometry(new THREE.SphereGeometry(0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const markerGeo = geometry(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 8));
  const shadowGeo = geometry(new THREE.CircleGeometry(0.34, 20));
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 });
  materials.push(shadowMat);

  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const root = new THREE.Group();
  scene.add(root);

  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  root.add(shadow);

  const hipBase = new THREE.Group();
  hipBase.position.y = 0.95;
  root.add(hipBase);

  const spine = new THREE.Group();
  hipBase.add(spine);

  const hipsMesh = add(spine, hipsGeo, trousers, 0, 0, 0);
  hipsMesh.scale.z = 0.55;
  const torso = add(spine, torsoGeo, shirt, 0, 0.28, 0);
  torso.scale.z = 0.62;
  add(spine, neckGeo, skin, 0, 0.6, 0);
  add(spine, collarGeo, collarMat, 0, 0.525, 0.112);
  add(spine, tieGeo, tieMat, 0, 0.42, 0.115);

  const head = new THREE.Group();
  head.position.y = 0.72;
  spine.add(head);
  const skull = add(head, headGeo, skin, 0, 0, 0);
  skull.scale.y = 1.08;
  add(head, earGeo, skin, -0.112, 0, 0);
  add(head, earGeo, skin, 0.112, 0, 0);
  const eyeL = add(head, eyeGeo, dark, -0.042, 0.02, 0.101);
  const eyeR = add(head, eyeGeo, dark, 0.042, 0.02, 0.101);
  eyeL.scale.z = 0.7;
  eyeR.scale.z = 0.7;
  const browY = 0.056;
  const browL = add(head, browGeo, hairMat, -0.042, browY, 0.106);
  const browR = add(head, browGeo, hairMat, 0.042, browY, 0.106);
  const nose = add(head, noseGeo, skin, 0, -0.006, 0.112);
  nose.rotation.x = Math.PI / 2;
  const mouthMesh = add(head, mouthGeo, dark, 0, -0.058, 0.108);
  mouthMesh.scale.y = 0.35;
  add(head, hairGeo, hairMat, 0, 0.005, -0.004);
  const backHair = add(head, headGeo, hairMat, 0, -0.005, -0.03);
  backHair.scale.set(1, 1.05, 0.55);

  const arm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.215 * side, 0.5, 0);
    spine.add(shoulder);
    add(shoulder, upperGeo, shirt, 0, -0.15, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    add(elbow, foreGeo, skin, 0, -0.14, 0);
    add(elbow, handGeo, skin, 0, -0.29, 0);
    return { shoulder, elbow };
  };
  const left = arm(-1);
  const right = arm(1);
  const markerR = add(right.elbow, markerGeo, markerMat, 0, -0.3, 0.07);
  markerR.rotation.x = -0.55;
  const markerL = add(left.elbow, markerGeo, markerMat, 0, -0.3, 0.07);
  markerL.rotation.x = -0.55;
  markerL.visible = false;

  const leg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(0.095 * side, 0, 0);
    hipBase.add(hip);
    add(hip, thighGeo, trousers, 0, -0.225, 0);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    hip.add(knee);
    add(knee, shinGeo, trousers, 0, -0.225, 0);
    add(knee, footGeo, shoeMat, 0, -0.45, 0.04);
    return { hip, knee };
  };
  const legL = leg(-1);
  const legR = leg(1);

  const joints: Record<Joint, THREE.Group> = {
    spine,
    head,
    shoulderL: left.shoulder,
    elbowL: left.elbow,
    shoulderR: right.shoulder,
    elbowR: right.elbow,
    hipL: legL.hip,
    kneeL: legL.knee,
    hipR: legR.hip,
    kneeR: legR.knee,
  };

  let dead = false;
  const onLost = (event: Event) => {
    event.preventDefault();
    dead = true;
    onFail?.();
  };
  canvas.addEventListener('webglcontextlost', onLost, false);

  const update = (avatar: AvatarState, mouth: number, timeMs: number) => {
    if (dead) return;
    const pose = poseAt(avatar, mouth, timeMs);
    root.rotation.y = pose.yaw + pose.turn;
    hipBase.position.y = 0.95 + pose.bob;
    for (const name of Object.keys(joints) as Joint[]) {
      const [x, y, z] = pose.joints[name];
      joints[name].rotation.set(x, y, z);
    }
    markerL.visible = pose.arm === 'L';
    markerR.visible = pose.arm !== 'L';
    mouthMesh.scale.y = 0.35 + pose.mouth * 2.4;
    const eye = Math.max(0.08, 1 - pose.blink * 0.95);
    eyeL.scale.y = eye;
    eyeR.scale.y = eye;
    browL.position.y = browY + (1 - eye) * 0.004;
    browR.position.y = browY + (1 - eye) * 0.004;
    renderer.render(scene, camera);
  };

  const resize = (width: number, height: number) => {
    if (!(width > 0) || !(height > 0)) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const dispose = () => {
    canvas.removeEventListener('webglcontextlost', onLost, false);
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    renderer.dispose();
    scene.clear();
  };

  return { update, resize, dispose, setLook };
}
