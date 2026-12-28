// The office cat in 3D: big shiny eyes, tabby fur (fur3d.ts, coloured by catCoat.ts) and a tail
// that curls. It sits when standing still, walks on four legs when the scene moves it, and curls
// up asleep when nobody is in. Its face and ears show its mood, and it hops when fed. Its name and
// keyboard button sit in `slot`, which Map3D fills. Where it walks is the scene's job
// (scene3d.ts); this only poses it.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PetMood, PetStage } from '../../shared/pet.ts';
import { CAT, GREETINGS, STAGE_SCALE, type Greeting, type PetShown } from '../lib/petLook.ts';
import { isBlinking } from '../lib/facePaint.ts';
import { CAT_SHAPE, chestLayer, coatAt, type CoatPart } from '../lib/catCoat.ts';
import { createFur } from './fur3d.ts';

const HOP_S = 0.8;
/** A grown cat's width at scale 1. */
const MODEL_WIDTH = 2.4;
const TAIL_PARTS = 7;
type V3 = [number, number, number];
type Pose = 'sit' | 'walk' | 'sleep' | 'roll';
/** Where a part is when nothing moves it: its place, turn and size. */
interface Rest { p: V3; r: V3; s: V3 }

/** How far above the floor the name sits in each pose, clear of the ears. */
const LABEL_HEIGHT: Record<Pose, number> = { sit: 2.85, walk: 2.85, sleep: 1.85, roll: 2.1 };

export interface OfficeCat3D {
  group: THREE.Group;
  slot: HTMLElement;
  set(pet: PetShown): void;
  /** Whether the scene is walking it somewhere: it stands up and trots. */
  setWalking(on: boolean): void;
  /** What it does beside someone it is visiting, or null to stop. */
  greet(kind: Greeting | null): void;
  /** How far its body reaches from its middle, for keeping clear of furniture and people. */
  radius(): number;
  /** How many layers of fur to draw: 0 far away, up to MAX_LAYERS (fur3d.ts) close up. */
  setDetail(layers: number): void;
  animate(time: number): void;
  /** Holds still in its finished pose until the next animate(), for when motion is turned down. */
  still(): void;
}

/** An egg shape around a point; `bend` moves its corners. Smooth all round, without a seam. */
function blob(rx: number, ry: number, rz: number, at: V3 = [0, 0, 0], detail = 40, bend?: (v: THREE.Vector3) => void) {
  const raw = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const geometry = mergeVertices(raw, 1e-4);
  raw.dispose();
  const position = geometry.attributes.position!;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    bend?.(v);
    position.setXYZ(i, v.x * rx + at[0], v.y * ry + at[1], v.z * rz + at[2]);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Paints the coat on, and says how long the fur is and which way it lies. */
function dress(geometry: THREE.BufferGeometry, part: CoatPart, comb: V3 | ((v: THREE.Vector3) => V3), index = 0) {
  const position = geometry.attributes.position!;
  const colors = new Float32Array(position.count * 3);
  const lengths = new Float32Array(position.count);
  const combs = new Float32Array(position.count * 3);
  const thicks = new Float32Array(position.count);
  geometry.setAttribute('furThick', new THREE.BufferAttribute(thicks, 1));
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const { color, length, thick = 0 } = coatAt(part, v.x, v.y, v.z, index);
    c.setRGB(...color, THREE.SRGBColorSpace).toArray(colors, i * 3);
    lengths[i] = length;
    thicks[i] = thick;
    combs.set(typeof comb === 'function' ? comb(v) : comb, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('furLength', new THREE.BufferAttribute(lengths, 1));
  geometry.setAttribute('comb', new THREE.BufferAttribute(combs, 3));
  return geometry;
}

/** `size` is a grown cat's width in world units. */
export function createOfficeCat(size: number): OfficeCat3D {
  const group = new THREE.Group();
  group.name = 'office-cat';
  const inner = new THREE.Group();
  group.add(inner);
  const fur = createFur();
  const materials = {
    skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    pink: new THREE.MeshStandardMaterial({ color: 0xffa9b4, roughness: 0.7 }),
    nose: new THREE.MeshStandardMaterial({ color: CAT.nose, roughness: 0.35 }),
    ink: new THREE.MeshStandardMaterial({ color: 0x3b2230, roughness: 0.6 }),
    eye: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12 }),
    glint: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    whisker: new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.6 }),
    tear: new THREE.MeshStandardMaterial({ color: 0x6fc0ff, roughness: 0.1 }),
  };

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: V3 = [0, 0, 0], shadow = false) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.castShadow = shadow;
    mesh.userData.pet = true;
    mesh.userData.ownedMaterial = true;
    parent.add(mesh);
    return mesh;
  }
  function furry(parent: THREE.Object3D, geometry: THREE.BufferGeometry) {
    const mesh = add(parent, geometry, materials.skin, [0, 0, 0], true);
    mesh.receiveShadow = true;
    fur.over(mesh).userData.ownedMaterial = true;
    return mesh;
  }
  const joint = (parent: THREE.Object3D) => {
    const node = new THREE.Group();
    node.rotation.order = 'YXZ';
    parent.add(node);
    return node;
  };

  // ---- Body, legs and tail ----
  // The body stands on its end when sitting and lies down for walking, so its back is always -z.
  const body = joint(inner);
  furry(body, dress(blob(0.66, 0.78, 0.62, [0, 0, 0], 48, (v) => {
    const slim = 1 - 0.3 * Math.max(0, v.y) - 0.04 * Math.max(0, -v.y);
    v.x *= slim;
    v.z *= slim;
  }), 'body', [0, -1, 0]));
  const ruff = joint(body);
  furry(ruff, dress(blob(0.36, 0.4, 0.24, [0, 0, 0], 96, (v) => {
    // Each layer puffs out over the one below it: thick, without longer strands.
    const puff = 1 + 0.08 * chestLayer(v.x * 0.36, v.y * 0.4) * (1 - v.y * v.y);
    v.x *= puff;
    v.z *= puff;
  }), 'ruff', [0, -0.45, 0]));

  // Pairs share one shape, as making them is the slow part.
  const thigh = dress(blob(0.27, 0.36, 0.42, [0, 0, 0], 26), 'haunch', [0, -0.8, -0.3]);
  const haunches = [-1, 1].map(() => {
    const node = joint(inner);
    furry(node, thigh);
    return node;
  });

  const merged = (parts: THREE.BufferGeometry[]) => {
    const geometry = mergeGeometries(parts)!;
    parts.forEach((part) => part.dispose());
    return geometry;
  };
  const limb = dress(merged([
    blob(0.15, 0.32, 0.16, [0, -0.24, 0], 20),
    blob(0.18, 0.125, 0.22, [0, -0.5, 0.07], 24),
  ]), 'leg', [0, -0.8, 0]);
  // Pink toe beans under the paw, seen when it sits or rolls over.
  const beans = merged([
    blob(0.075, 0.03, 0.06, [0, -0.632, 0.03], 12),
    ...[-0.085, 0, 0.085].map((x) => blob(0.034, 0.025, 0.034, [x, -0.628, 0.15 - Math.abs(x) * 0.3], 8)),
  ]);
  // Front left, front right, back left, back right. Each swings from the hip.
  const legs = [0, 1, 2, 3].map(() => {
    const hip = joint(inner);
    furry(hip, limb);
    add(hip, beans, materials.pink);
    return hip;
  });

  const tailBase = joint(inner);
  const tail: THREE.Group[] = [];
  for (let i = 0; i < TAIL_PARTS; i++) {
    const node = joint(tail[i - 1] ?? tailBase);
    node.position.y = i ? 0.24 : 0;
    const width = 0.13 + 0.03 * Math.sin((i / (TAIL_PARTS - 1)) * Math.PI);
    furry(node, dress(blob(width, 0.27, width, [0, 0.12, 0], 24), 'tail', [0, 0.9, 0], i));
    tail.push(node);
  }

  // ---- Head ----
  const head = joint(inner);
  const skull = [
    blob(0.82, 0.68, 0.66, [0, 0, 0], 60, (v) => {
      // Full cheeks low down, a slightly flatter crown.
      v.x *= 1 + 0.1 * Math.max(0, -v.y) * (1 + v.y) * 2;
      if (v.y > 0) v.y *= 0.95;
    }),
    blob(0.17, 0.13, 0.14, [-0.115, -0.265, 0.585], 22),
    blob(0.17, 0.13, 0.14, [0.115, -0.265, 0.585], 22),
    blob(0.15, 0.1, 0.12, [0, -0.39, 0.53], 18),
  ];
  furry(head, dress(merged(skull), 'head', (v) => [v.x * 1.1, -0.35 + v.y * 0.3, -0.5]));

  const point = (v: THREE.Vector3) => {
    const t = Math.max(0, v.y);
    v.x *= 1 - 0.62 * t * t;
    v.z *= 1 - 0.4 * t;
  };
  const outer = dress(blob(0.27, 0.44, 0.13, [0, 0, 0], 28, point), 'ear', [0, 0.8, 0]);
  const lining = blob(0.16, 0.3, 0.07, [0, 0.02, 0.1], 22, point);
  const ears = [-1, 1].map(() => {
    const ear = joint(head);
    furry(ear, outer);
    add(ear, lining, materials.pink);
    return ear;
  });

  // Eyes: a dark round pupil in warm amber, with a big and a small shine.
  const eyeball = (() => {
    const geometry = blob(0.145, 0.175, 0.075, [0, 0, 0], 56);
    const position = geometry.attributes.position!;
    const colors = new Float32Array(position.count * 3);
    const dark = new THREE.Color(0x2a1620);
    const c = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) / 0.145;
      const y = position.getY(i) / 0.175;
      const ring = Math.hypot(x, y);
      const pupil = Math.hypot(x / 0.8, (y - 0.08) / 0.82);
      c.set(0xb4581a).lerp(new THREE.Color(0xffc04d), THREE.MathUtils.clamp(0.35 - y * 0.85, 0, 1));
      c.lerp(dark, Math.max(1 - THREE.MathUtils.smoothstep(pupil, 0.85, 1.02), THREE.MathUtils.smoothstep(ring, 0.86, 0.95)));
      if (position.getZ(i) < 0) c.copy(dark);
      c.toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  })();
  const curve = (points: V3[], radius: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 18, radius, 6, false);
  const eyes = [-1, 1].map((side) => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.31, 0.0, 0.592);
    socket.rotation.set(-0.02, side * 0.42, 0);
    head.add(socket);
    const open = new THREE.Group();
    socket.add(open);
    add(open, eyeball, materials.eye);
    add(open, blob(0.045, 0.052, 0.02, [-0.042, 0.07, 0.07], 14), materials.glint);
    add(open, blob(0.022, 0.024, 0.014, [0.05, -0.065, 0.066], 10), materials.glint);
    const smile = add(socket, curve([[-0.13, -0.045, 0.03], [-0.075, 0.035, 0.06], [0, 0.065, 0.065], [0.075, 0.035, 0.06], [0.13, -0.045, 0.03]], 0.021), materials.ink);
    const asleep = add(socket, curve([[-0.13, 0.02, 0.03], [-0.07, -0.04, 0.055], [0, -0.06, 0.06], [0.07, -0.04, 0.055], [0.13, 0.02, 0.03]], 0.019), materials.ink);
    const brow = add(socket, curve([[-0.09, 0, 0], [0, 0.015, 0.02], [0.09, 0, 0]], 0.019), materials.ink, [0, 0.24, 0.0]);
    brow.rotation.z = -side * 0.42;
    return { socket, open, smile, asleep, brow };
  });
  const tear = add(head, blob(0.055, 0.085, 0.04, [0, 0, 0], 14, (v) => { if (v.y > 0) { v.x *= 1 - v.y * 0.8; v.z *= 1 - v.y * 0.8; } }), materials.tear, [0.4, -0.23, 0.63]);

  add(head, blob(0.068, 0.046, 0.045, [0, 0, 0], 20, (v) => { v.x *= 0.72 + 0.32 * v.y; }), materials.nose, [0, -0.165, 0.715]);
  const smileMouth = add(head, curve([[-0.15, -0.265, 0.71], [-0.115, -0.31, 0.728], [-0.055, -0.31, 0.735], [0, -0.245, 0.725], [0.055, -0.31, 0.735], [0.115, -0.31, 0.728], [0.15, -0.265, 0.71]], 0.013), materials.ink);
  const sadMouth = add(head, curve([[-0.08, -0.345, 0.7], [0, -0.295, 0.725], [0.08, -0.345, 0.7]], 0.013), materials.ink);
  const openMouth = add(head, blob(0.055, 0.06, 0.03, [0, -0.35, 0.68], 18), materials.nose);

  for (const side of [-1, 1]) {
    const whiskers = [0, 1, 2].map((i) => {
      const y = -0.2 - i * 0.055;
      const droop = (i - 0.6) * 0.09;
      return curve([[side * 0.22, y, 0.66], [side * 0.6, y + 0.035 - droop * 0.4, 0.7], [side * 1.06, y - droop - 0.02, 0.56]], 0.0075);
    });
    add(head, merged(whiskers), materials.whisker).name = 'whiskers';
  }

  // The name sits above the head, like people's, so it never covers the cat. CSS2DRenderer
  // owns the anchor's transform, so the scene scales the slot inside it, as it does for people.
  const anchor = document.createElement('div');
  const slot = document.createElement('div');
  Object.assign(slot.style, { display: 'flex', justifyContent: 'center', transformOrigin: '50% 100%' });
  anchor.append(slot);
  const label = new CSS2DObject(anchor);
  label.center.set(0.5, 1);
  group.add(label);

  // ---- Poses ----
  const rests = new Map<THREE.Object3D, { now: Rest; to: Rest }>();
  const setRest = (node: THREE.Object3D, p: V3, r: V3 = [0, 0, 0], s: number | V3 = 1) => {
    const to: Rest = { p, r, s: typeof s === 'number' ? [s, s, s] : s };
    const rest = rests.get(node);
    if (rest) rest.to = to;
    else rests.set(node, { now: structuredClone(to), to });
  };

  let mood: PetMood = 'content';
  let stage: PetStage = 'cat';
  let walking = false;
  let greeting: Greeting | null = null;
  let greetStart = -1;
  let cheer = -1;
  let hopStart = -Infinity;
  let pendingHop = false;
  let pose: Pose = 'sit';
  // When it last moved, or -1 while it holds still.
  let last = -1;
  let layers = -1;

  const scale = () => (size / MODEL_WIDTH) * STAGE_SCALE[stage] * 0.92;

  function applyPose() {
    pose = mood === 'sleeping' ? 'sleep' : walking ? 'walk' : greeting === 'roll' ? 'roll' : 'sit';
    const sad = mood === 'sad';
    const shape = CAT_SHAPE[stage];
    const b = shape.body;
    const l = shape.legs;
    // Where the ruff sits on the body, in the body's own space.
    setRest(ruff, [0, 0.14, 0.4], [0.1, 0, 0]);
    // A big cat is rounder in the middle and in the cheeks.
    const round = (s: number): V3 => [s * shape.plump, s, s * shape.plump];
    const face = (s: number): V3 => [s * shape.cheeks, s, s];
    let tailBend: V3[];
    if (pose === 'sit') {
      setRest(body, [0, 0.74 * b, 0], [0.06, 0, 0], round(b));
      setRest(head, [0, 1.42 * b + 0.22 * shape.head - 0.06, sad ? 0.3 : 0.22], [sad ? 0.26 : 0, 0, 0], face(shape.head));
      setRest(haunches[0]!, [-0.44 * b * shape.plump, 0.34 * b, 0.04], [0, 0.2, 0], b);
      setRest(haunches[1]!, [0.44 * b * shape.plump, 0.34 * b, 0.04], [0, -0.2, 0], b);
      for (const i of [0, 1]) setRest(legs[i]!, [(i ? 1 : -1) * 0.17 * b, 0.62 * l, 0.47 * b * shape.plump], [0, 0, (i ? 1 : -1) * 0.03], l);
      for (const i of [2, 3]) setRest(legs[i]!, [(i === 3 ? 1 : -1) * 0.47 * b, 0.15, 0.08], [-1.45, (i === 3 ? 1 : -1) * 0.22, 0], l * 0.95);
      setRest(tailBase, [0.36 * b, 0.2, -0.34 * b], [0, -0.1, sad ? -1.5 : -1.3], shape.tail);
      tailBend = Array.from({ length: TAIL_PARTS }, (_, i) => [0, 0, sad ? -0.02 : [0, 0.12, 0.35, 0.45, 0.35, 0, -0.45][i]!]);
    } else if (pose === 'walk') {
      setRest(body, [0, 0.82 * l, -0.05], [1.45, 0, 0], [b * 0.88, b * 1.12, b * 0.84]);
      setRest(head, [0, 1.28 * l + 0.1 * shape.head, 0.92 * b], [sad ? 0.25 : -0.02, 0, 0], face(shape.head * 0.96));
      for (const i of [0, 1]) setRest(haunches[i]!, [(i ? 1 : -1) * 0.32 * b, 0.7 * l, -0.5 * b], [0, 0, 0], b * 0.85);
      legs.forEach((hip, i) => setRest(hip, [(i % 2 ? 1 : -1) * 0.29 * b, 0.62 * l, (i < 2 ? 0.48 : -0.55) * b], [0, 0, 0], l));
      setRest(tailBase, [0, 0.95 * l, -0.78 * b], [sad ? -1.6 : -0.55, 0, 0], shape.tail);
      tailBend = Array.from({ length: TAIL_PARTS }, (_, i) => [sad ? 0.02 : [0, 0.1, 0.12, 0.05, -0.15, -0.35, -0.45][i]!, 0, 0]);
    } else if (pose === 'sleep') {
      // Curled in a ball, chin on its paws and tail wrapped round the front.
      setRest(body, [-0.12, 0.45 * b, -0.18], [1.5, 1.35, 0], [b * 1.15, b * 1.08, b * 0.78]);
      setRest(head, [0.5 * b, 0.64 * shape.head, 0.4], [0.12, 0.05, -0.2], face(shape.head * 0.92));
      setRest(haunches[0]!, [-0.62 * b, 0.36, 0.22], [0, 1.1, 0], b * 1.05);
      setRest(haunches[1]!, [-0.5 * b, 0.36, -0.2], [0, 1.1, 0], b * 0.9);
      setRest(legs[0]!, [0.3, 0.13, 0.42], [-1.5, 0.5, 0], l * 0.85);
      setRest(legs[1]!, [0.68, 0.13, 0.36], [-1.5, -0.1, 0], l * 0.85);
      setRest(legs[2]!, [-0.5, 0.13, 0.15], [-1.5, 0.3, 0], l * 0.85);
      setRest(legs[3]!, [-0.3, 0.13, -0.2], [-1.5, 0.3, 0], l * 0.85);
      setRest(tailBase, [-0.98 * b, 0.17, -0.1], [Math.PI / 2, 0, 0.35], shape.tail * 0.95);
      tailBend = Array.from({ length: TAIL_PARTS }, (_, i) => [0, 0, [-0.15, -0.4, -0.45, -0.4, -0.3, -0.05, 0.1][i]!]);
    } else {
      // On its back, paws in the air.
      setRest(body, [-0.15, 0.55 * b, 0], [-1.5, -1.4, 0], b);
      setRest(head, [0.78 * b, 0.86 * shape.head, 0.2], [-0.1, -0.1, -0.95], face(shape.head * 0.95));
      setRest(haunches[0]!, [-0.55, 0.55, 0.32], [0, 1.4, 1.2], b * 0.95);
      setRest(haunches[1]!, [-0.55, 0.55, -0.32], [0, 1.4, 1.2], b * 0.95);
      setRest(legs[0]!, [0.18, 0.85 * b, 0.3], [0.45, 0, Math.PI - 0.25], l);
      setRest(legs[1]!, [0.3, 0.88 * b, -0.12], [0.35, 0, Math.PI - 0.15], l);
      setRest(legs[2]!, [-0.62, 0.72 * b, 0.36], [0.55, 0, Math.PI + 0.3], l);
      setRest(legs[3]!, [-0.62, 0.75 * b, -0.15], [0.4, 0, Math.PI + 0.35], l);
      setRest(tailBase, [-0.85 * b, 0.25, 0], [0, 0.2, 1.45], shape.tail);
      tailBend = Array.from({ length: TAIL_PARTS }, (_, i) => [0, 0, [0, -0.1, -0.25, -0.35, -0.35, -0.2, 0.1][i]!]);
    }
    tail.forEach((node, i) => setRest(node, [0, i ? 0.24 : 0, 0], tailBend[i]!));
    ears.forEach((ear, i) => {
      const side = i ? 1 : -1;
      if (sad) setRest(ear, [side * 0.6, 0.38, -0.08], [-0.35, 0, -side * 1.05]);
      else setRest(ear, [side * 0.47, 0.56, 0], [0, side * 0.18, -side * 0.34]);
    });

    const asleep = pose === 'sleep' || greeting === 'cuddle';
    const joy = !asleep && (mood === 'joyful' || greeting === 'rub' || greeting === 'roll' || greeting === 'purr');
    for (const eye of eyes) {
      eye.open.visible = !asleep && !joy;
      eye.smile.visible = joy;
      eye.asleep.visible = asleep;
      eye.brow.visible = sad && !asleep && !joy;
      eye.socket.scale.setScalar(shape.eyes);
    }
    tear.visible = sad && !greeting;
    smileMouth.visible = !sad;
    sadMouth.visible = sad;
    openMouth.visible = joy && mood !== 'sad';
    fur.setFluff(shape.fluff);
    fur.setSmooth(shape.smooth);
    label.position.set(0, LABEL_HEIGHT[pose] * scale(), 0);
    // Before the first frame, or when motion is off, there is nothing to ease from.
    if (last < 0) settle(1);
    place();
  }

  function settle(k: number) {
    for (const { now, to } of rests.values()) {
      for (const key of ['p', 'r', 's'] as const) for (const i of [0, 1, 2]) now[key][i]! += (to[key][i]! - now[key][i]!) * k;
    }
  }
  function place() {
    for (const [node, { now }] of rests) {
      node.position.set(...now.p);
      node.rotation.set(...now.r);
      node.scale.set(...now.s);
    }
    inner.scale.setScalar(scale());
    // Up a little, so the paws stand on the floor and not in it.
    inner.position.set(0, 0.04 * scale(), 0);
    inner.rotation.set(0, 0, 0);
  }
  applyPose();

  /** A quick there-and-back now and then: 0 most of the time, up to 1. */
  const twitch = (time: number, every: number, length: number, phase: number) => {
    const t = (time + phase) % every;
    return t < length ? Math.sin((t / length) * Math.PI) : 0;
  };

  function setDetail(count: number) {
    if (count === layers) return;
    layers = count;
    fur.setLayers(count);
    // The skin is a little darker under fur, like the roots.
    materials.skin.color.setScalar(count ? 0.8 : 1);
  }
  setDetail(8);

  return {
    group,
    slot,
    setDetail,
    still() {
      if (last < 0) return;
      last = -1;
      settle(1);
      place();
      for (const eye of eyes) eye.open.scale.y = 1;
    },
    set(pet) {
      const changed = pet.mood !== mood || pet.stage !== stage;
      mood = pet.mood;
      stage = pet.stage;
      if (cheer >= 0 && pet.cheer > cheer) pendingHop = true;
      cheer = pet.cheer;
      if (changed) applyPose();
    },
    setWalking(on) {
      if (on === walking) return;
      walking = on;
      applyPose();
    },
    greet(kind) {
      if (kind === greeting) return;
      greeting = kind;
      greetStart = -1;
      applyPose();
    },
    radius: () => 0.9 * (size / MODEL_WIDTH) * STAGE_SCALE[stage],
    animate(time) {
      const dt = last < 0 ? 0 : Math.max(0, Math.min(0.1, time - last));
      last = time;
      settle(1 - Math.exp(-dt * 11));
      place();
      if (pendingHop) {
        hopStart = time;
        pendingHop = false;
      }
      const s = scale();
      const asleep = mood === 'sleeping';
      const speed = mood === 'joyful' ? 6.5 : mood === 'happy' ? 3.6 : asleep ? 0.7 : mood === 'sad' ? 1 : 2;
      const sway = asleep ? 0.012 : mood === 'sad' ? 0.03 : 0.1;
      // The wave runs along the tail, so the tip follows the base.
      tail.forEach((node, i) => {
        const wave = Math.sin(time * speed - i * 0.55) * sway * (0.5 + i * 0.2);
        node.rotation.z += wave;
      });
      const breath = Math.sin(time * (asleep ? 1.6 : 2.4)) * (asleep ? 0.03 : 0.014);
      body.scale.x *= 1 + breath;
      body.scale.z *= 1 + breath;
      const flick = twitch(time, 5.3, 0.28, 0);
      ears[0]!.rotation.z += flick * 0.28;
      ears[1]!.rotation.z -= twitch(time, 7.1, 0.28, 2) * 0.28;
      const blink = isBlinking(time, 0) ? 0.08 : 1;
      for (const eye of eyes) eye.open.scale.y = blink;

      const t = (time - hopStart) / HOP_S;
      const hop = t >= 0 && t < 1 ? Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t) * 1.2 : 0;
      if (pose === 'walk') {
        const swing = Math.sin(time * 12) * 0.55;
        legs.forEach((hip, i) => (hip.rotation.x += i === 0 || i === 3 ? swing : -swing));
        inner.position.y += (hop + Math.abs(Math.sin(time * 12)) * 0.07) * s;
        body.rotation.y += Math.sin(time * 12) * 0.05;
        head.rotation.z += Math.sin(time * 6) * 0.03;
        return;
      }
      inner.position.y += hop || (mood === 'joyful' && !greeting ? Math.abs(Math.sin(time * 4)) * 0.12 : 0);
      if (asleep) return;
      if (!greeting) {
        // Looks about, and now and then tilts its head at you.
        head.rotation.y += Math.sin(time * 0.6) * 0.1;
        head.rotation.z += twitch(time, 9, 2.4, 4) * 0.24 + Math.sin(time * 0.9) * 0.02;
        return;
      }
      if (greetStart < 0) greetStart = time;
      const g = time - greetStart;
      const ease = Math.min(1, g / 0.5);
      if (greeting === 'sniff') {
        head.rotation.x += 0.2 * ease + Math.sin(time * 16) * 0.04;
        head.position.z += 0.12 * ease;
      } else if (greeting === 'purr') {
        inner.position.x = Math.sin(time * 45) * 0.012 * s;
        head.rotation.z += 0.12 * ease;
      } else if (greeting === 'cuddle') {
        inner.position.x = Math.sin(time * 45) * 0.01 * s;
        inner.rotation.z = 0.06 * ease;
        body.scale.y *= 1 - 0.08 * ease;
        head.position.y -= 0.12 * ease;
        head.rotation.x += 0.14 * ease;
        head.rotation.z += (0.2 + Math.sin(g * 1.6) * 0.09) * ease;
      } else if (greeting === 'rub') {
        inner.position.x = Math.sin(g * 4) * 0.28 * ease * s;
        inner.rotation.z = -Math.sin(g * 4) * 0.13 * ease;
        head.rotation.z -= Math.sin(g * 4) * 0.3 * ease;
      } else {
        inner.rotation.x = Math.sin(g * 5) * 0.12 * ease;
        head.rotation.z += Math.sin(g * 5) * 0.12;
        legs.forEach((hip, i) => (hip.rotation.x += Math.sin(g * 8 + i * 1.6) * 0.28));
        // Gets up again just before the greeting ends.
        if (g > GREETINGS.roll.seconds) greetStart = time;
      }
    },
  };
}
