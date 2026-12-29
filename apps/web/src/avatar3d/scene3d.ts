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
 * A procedural humanoid built from primitives: a ten-joint rig, a face with sclera, iris, lids, brows,
 * nose and lips, a collared shirt and tie, sleeves with cuffs and seamed trousers. No downloaded mesh,
 * texture or face model, so the whole 3D path stays free of asset licences and of a per-viewer GPU
 * server — and the figure still walks, points, writes, turns, blinks and moves its mouth with the real
 * teacher's voice.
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
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
  // frame the 1.79-unit rig inside the avatar box: feet on the floor, head near the top, no wasted margin
  camera.position.set(0, 0.9, 2.55);
  camera.lookAt(0, 0.9, 0);

  // a portrait setup: a warm key, a cool fill and a rim that separates hair and shoulders from the board
  scene.add(new THREE.HemisphereLight(0xf3f8ff, 0x2a3240, 0.85));
  const key = new THREE.DirectionalLight(0xfff4e6, 1.35);
  key.position.set(1.8, 3.6, 3.0);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xbfd8ff, 0.45);
  fill.position.set(-2.6, 1.8, 2.2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.55);
  rim.position.set(-0.6, 2.6, -3.0);
  scene.add(rim);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const geometry = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const material = (color: number, roughness = 0.82, metalness = 0): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    materials.push(m);
    return m;
  };

  const coat = material(0x2f6f8f);
  const coatShade = material(0x1f4f66);
  const skin = material(0xe8b48c, 0.72);
  const skinShade = material(0xd79c73, 0.75);
  const trousers = material(0x243b53);
  const hairMat = material(0x20262e, 0.62);
  const markerMat = material(0x0d1117, 0.5);
  const shirtMat = material(0xf4f7fa, 0.55);
  const tieMat = material(0x1f4f66, 0.5);
  const shoeMat = material(0x12212f, 0.45);
  const soleMat = material(0x0a1019, 0.7);
  const scleraMat = material(0xf7f7f2, 0.28);
  const irisMat = material(0x3b2a1d, 0.3);
  const pupilMat = material(0x05070a, 0.25);
  const lipMat = material(0xa2564a, 0.6);
  const mouthMat = material(0x3d1a17, 0.8);
  const teethMat = material(0xfbfbf6, 0.35);
  const glintMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.25 });
  materials.push(glintMat);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2b3340, roughness: 0.35, metalness: 0.2 });
  materials.push(glassMat);

  /** A colour string from the look book becomes the mesh colour; a bad value keeps the last one. */
  const repaint = (mat: THREE.MeshStandardMaterial, value: string) => {
    try {
      mat.color.set(value);
    } catch {
      /* keep the previous colour rather than paint the teacher black */
    }
  };
  const setLook = (look: TeacherLook) => {
    repaint(skin, look.skin);
    repaint(skinShade, look.skinShade);
    repaint(coat, look.coat);
    repaint(coatShade, look.coatShade);
    repaint(trousers, look.trousers);
    repaint(hairMat, look.hair);
    repaint(shirtMat, look.shirt);
    repaint(tieMat, look.tie);
    repaint(shoeMat, look.shoes);
  };
  setLook(initialLook ?? lookById('classic'));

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

  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 });
  materials.push(shadowMat);
  const shadow = new THREE.Mesh(geometry(new THREE.CircleGeometry(0.36, 28)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  root.add(shadow);

  const hipBase = new THREE.Group();
  hipBase.position.y = 0.95;
  root.add(hipBase);

  const spine = new THREE.Group();
  hipBase.add(spine);

  // ---- torso ----
  const hipsMesh = add(spine, geometry(new THREE.CylinderGeometry(0.158, 0.152, 0.2, 20)), trousers, 0, 0.02, 0);
  hipsMesh.scale.z = 0.62;
  const torso = add(spine, geometry(new THREE.CylinderGeometry(0.186, 0.152, 0.56, 22)), coat, 0, 0.28, 0);
  torso.scale.z = 0.6;
  // jacket front panels, so the coat has an opening instead of a painted stripe
  for (const side of [-1, 1] as const) {
    const panel = add(spine, geometry(new THREE.BoxGeometry(0.13, 0.5, 0.03)), coatShade, side * 0.062, 0.29, 0.072);
    panel.rotation.z = side * 0.05;
  }
  // shoulder caps: soft, so the arms do not join the torso in a hard line
  for (const side of [-1, 1] as const) {
    const cap = add(spine, geometry(new THREE.SphereGeometry(0.075, 14, 10)), coat, side * 0.175, 0.485, 0);
    cap.scale.set(1.1, 0.85, 0.9);
  }
  const front = add(spine, geometry(new THREE.BoxGeometry(0.098, 0.18, 0.012)), shirtMat, 0, 0.45, 0.092);
  front.rotation.x = -0.05;
  for (const side of [-1, 1] as const) {
    const lapel = add(spine, geometry(new THREE.BoxGeometry(0.052, 0.2, 0.02)), coatShade, side * 0.062, 0.44, 0.096);
    lapel.rotation.z = side * 0.22;
  }
  for (const side of [-1, 1] as const) {
    const wing = add(spine, geometry(new THREE.BoxGeometry(0.075, 0.03, 0.02)), shirtMat, side * 0.048, 0.545, 0.082);
    wing.rotation.z = side * 0.5;
  }
  add(spine, geometry(new THREE.BoxGeometry(0.042, 0.034, 0.024)), tieMat, 0, 0.512, 0.096);
  const blade = add(spine, geometry(new THREE.BoxGeometry(0.036, 0.2, 0.016)), tieMat, 0, 0.39, 0.097);
  blade.rotation.x = -0.03;
  add(spine, geometry(new THREE.SphereGeometry(0.007, 8, 6)), coatShade, 0.012, 0.2, 0.093);
  add(spine, geometry(new THREE.SphereGeometry(0.007, 8, 6)), coatShade, 0.012, 0.14, 0.094);
  const neck = add(spine, geometry(new THREE.CylinderGeometry(0.042, 0.05, 0.11, 14)), skin, 0, 0.6, 0);
  neck.scale.z = 0.9;

  // ---- head ----
  const head = new THREE.Group();
  head.position.y = 0.72;
  spine.add(head);

  const skull = add(head, geometry(new THREE.SphereGeometry(0.112, 26, 20)), skin, 0, 0.004, 0);
  skull.scale.set(0.98, 1.06, 0.96);
  const jaw = add(head, geometry(new THREE.SphereGeometry(0.088, 20, 16)), skin, 0, -0.05, 0.008);
  jaw.scale.set(0.94, 0.86, 0.92);
  const chin = add(head, geometry(new THREE.SphereGeometry(0.032, 12, 10)), skin, 0, -0.093, 0.055);
  chin.scale.set(1.1, 0.7, 0.8);
  for (const side of [-1, 1] as const) {
    const ear = add(head, geometry(new THREE.SphereGeometry(0.028, 12, 10)), skinShade, side * 0.108, -0.002, 0.004);
    ear.scale.set(0.45, 1, 0.7);
  }

  const eyeX = 0.042;
  const eyeY = 0.016;
  const eyeZ = 0.088;
  const eyes: THREE.Mesh[] = [];
  const irises: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const socket = add(head, geometry(new THREE.SphereGeometry(0.029, 14, 12)), skinShade, side * eyeX, eyeY, 0.078);
    socket.scale.set(1.05, 0.78, 0.5);
    const sclera = add(head, geometry(new THREE.SphereGeometry(0.0245, 16, 14)), scleraMat, side * eyeX, eyeY, eyeZ);
    sclera.scale.set(1, 0.86, 0.62);
    eyes.push(sclera);
    const iris = new THREE.Group();
    iris.position.set(side * eyeX, eyeY, eyeZ + 0.014);
    head.add(iris);
    add(iris, geometry(new THREE.CylinderGeometry(0.0118, 0.0118, 0.004, 18)), irisMat, 0, 0, 0).rotation.x = Math.PI / 2;
    add(iris, geometry(new THREE.CylinderGeometry(0.0055, 0.0055, 0.005, 14)), pupilMat, 0, 0, 0.0015).rotation.x = Math.PI / 2;
    add(iris, geometry(new THREE.SphereGeometry(0.0032, 8, 6)), glintMat, -0.004, 0.005, 0.004);
    irises.push(iris);
  }
  const lids: THREE.Mesh[] = [];
  const lidY = 0.0405;
  for (const side of [-1, 1] as const) {
    const lid = add(head, geometry(new THREE.SphereGeometry(0.0265, 14, 12)), skin, side * eyeX, lidY, 0.086);
    lid.scale.set(1.06, 0.62, 0.62);
    lids.push(lid);
  }
  for (const side of [-1, 1] as const) {
    const brow = add(head, geometry(new THREE.BoxGeometry(0.052, 0.011, 0.014)), hairMat, side * 0.045, 0.058, 0.096);
    brow.rotation.z = -side * 0.12;
  }
  const bridge = add(head, geometry(new THREE.BoxGeometry(0.019, 0.06, 0.024)), skin, 0, 0.0, 0.1);
  bridge.rotation.x = 0.18;
  const tip = add(head, geometry(new THREE.SphereGeometry(0.016, 12, 10)), skin, 0, -0.028, 0.108);
  tip.scale.set(1, 0.8, 0.9);
  for (const side of [-1, 1] as const) {
    const nostril = add(head, geometry(new THREE.SphereGeometry(0.0055, 8, 6)), skinShade, side * 0.011, -0.033, 0.112);
    nostril.scale.set(1.2, 0.7, 0.6);
  }

  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.062, 0.1);
  head.add(mouthGroup);
  const mouthMesh = add(mouthGroup, geometry(new THREE.BoxGeometry(0.054, 0.016, 0.012)), mouthMat, 0, 0, 0);
  const teeth = add(mouthGroup, geometry(new THREE.BoxGeometry(0.05, 0.006, 0.008)), teethMat, 0, 0.005, 0.003);
  const upperLip = add(head, geometry(new THREE.BoxGeometry(0.06, 0.01, 0.016)), lipMat, 0, -0.052, 0.103);
  upperLip.rotation.x = 0.25;
  const lowerLip = add(head, geometry(new THREE.BoxGeometry(0.052, 0.012, 0.016)), lipMat, 0, -0.072, 0.101);
  lowerLip.rotation.x = -0.2;

  // hair: a cap with a fringe and a side part; long hair adds a back mass, a bun adds the knot
  const hairCap = add(head, geometry(new THREE.SphereGeometry(0.119, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55)), hairMat, 0, 0.006, -0.004);
  hairCap.rotation.x = -0.06;
  const fringe = add(head, geometry(new THREE.BoxGeometry(0.19, 0.034, 0.05)), hairMat, 0.004, 0.077, 0.078);
  fringe.rotation.set(-0.25, 0, 0.06);
  const part = add(head, geometry(new THREE.BoxGeometry(0.02, 0.05, 0.05)), hairMat, -0.045, 0.098, 0.062);
  part.rotation.z = 0.25;
  const backHair = add(head, geometry(new THREE.SphereGeometry(0.116, 20, 16)), hairMat, 0, 0.0, -0.026);
  backHair.scale.set(1.0, 1.06, 0.62);
  const longHair = add(head, geometry(new THREE.SphereGeometry(0.118, 18, 14)), hairMat, 0, -0.06, -0.05);
  longHair.scale.set(1.05, 1.25, 0.55);
  longHair.visible = false;
  const bun = add(head, geometry(new THREE.SphereGeometry(0.045, 14, 12)), hairMat, 0, 0.045, -0.12);
  bun.visible = false;

  const glassGroup = new THREE.Group();
  head.add(glassGroup);
  for (const side of [-1, 1] as const) {
    const ring = add(glassGroup, geometry(new THREE.TorusGeometry(0.031, 0.0042, 8, 20)), glassMat, side * 0.045, 0.017, 0.104);
    ring.scale.set(1.05, 0.92, 1);
    const temple = add(glassGroup, geometry(new THREE.BoxGeometry(0.012, 0.005, 0.07)), glassMat, side * 0.086, 0.024, 0.062);
    temple.rotation.y = side * 0.25;
  }
  add(glassGroup, geometry(new THREE.BoxGeometry(0.03, 0.005, 0.006)), glassMat, 0, 0.02, 0.108);
  glassGroup.visible = false;

  const applyHair = (look: TeacherLook) => {
    longHair.visible = look.hairStyle === 'long';
    bun.visible = look.hairStyle === 'bun';
    glassGroup.visible = look.glasses;
  };
  applyHair(initialLook ?? lookById('classic'));

  // ---- arms: sleeve, cuff, hand; the marker sits in the right hand ----
  const arm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.2 * side, 0.49, 0);
    spine.add(shoulder);
    add(shoulder, geometry(new THREE.CylinderGeometry(0.05, 0.044, 0.3, 14)), coat, 0, -0.15, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    add(elbow, geometry(new THREE.CylinderGeometry(0.043, 0.036, 0.27, 14)), coat, 0, -0.135, 0);
    add(elbow, geometry(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 14)), shirtMat, 0, -0.272, 0);
    const palm = add(elbow, geometry(new THREE.SphereGeometry(0.038, 14, 12)), skin, 0, -0.305, 0.004);
    palm.scale.set(0.95, 1.15, 0.62);
    const thumb = add(elbow, geometry(new THREE.SphereGeometry(0.014, 10, 8)), skin, side * 0.026, -0.292, 0.02);
    thumb.scale.set(0.9, 1.2, 0.8);
    return { shoulder, elbow };
  };
  const left = arm(-1);
  const right = arm(1);
  const markerGeo = geometry(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 10));
  const markerR = add(right.elbow, markerGeo, markerMat, 0, -0.33, 0.055);
  markerR.rotation.x = -0.6;
  const markerL = add(left.elbow, markerGeo, markerMat, 0, -0.33, 0.055);
  markerL.rotation.x = -0.6;
  markerL.visible = false;

  // ---- legs: thigh, shin, shoe with a sole ----
  const leg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(0.092 * side, 0, 0);
    hipBase.add(hip);
    add(hip, geometry(new THREE.CylinderGeometry(0.062, 0.05, 0.46, 14)), trousers, 0, -0.225, 0);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    hip.add(knee);
    add(knee, geometry(new THREE.CylinderGeometry(0.05, 0.042, 0.45, 14)), trousers, 0, -0.222, 0);
    add(knee, geometry(new THREE.BoxGeometry(0.098, 0.058, 0.19)), shoeMat, 0, -0.452, 0.045);
    add(knee, geometry(new THREE.BoxGeometry(0.102, 0.018, 0.2)), soleMat, 0, -0.474, 0.045);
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
    mouthMesh.scale.y = 1 + pose.mouth * 2.2;
    teeth.position.y = 0.005 + pose.mouth * 0.004;
    for (const lid of lids) lid.position.y = lidY - pose.blink * 0.028;
    for (const eye of eyes) eye.scale.y = 0.86 - pose.blink * 0.2;
    for (const iris of irises) iris.position.y = eyeY - pose.blink * 0.006;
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

  return {
    update,
    resize,
    dispose,
    setLook: (look: TeacherLook) => {
      setLook(look);
      applyHair(look);
    },
  };
}
