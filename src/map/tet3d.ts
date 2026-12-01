// The 3D map's Tết look (lib/season.ts): the mai tree, a yellow apricot (cây mai) in a glazed
// blue pot, with red lanterns, lì xì envelopes and twinkling fairy lights. It is built from the
// same design as the 2D art (lib/tetLook.ts), so every part sits in the same place in both maps.
// scene3d.ts places it in Main Office's free corner and lights it (animateMaiTree).
//
// The model stands on y = 0, centred on its pot, facing +z (the camera), MAI_MODEL.width wide.
// The 2D drawing's x maps to x and its y to height; branches fan out front and back for depth.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  MAI_BLOSSOMS, MAI_BRANCHES, MAI_BULBS, MAI_CARD_SPOTS, MAI_ENVELOPES, MAI_LANTERNS, MAI_LIGHT_WIRES,
  TET_COLOURS, TET_LIGHT_COLOURS, type Point,
} from '../lib/tetLook.ts';
import { bulbMaterials, lightBulbs } from './bulbs3d.ts';

const INK = 0x2a2657;
const C = Object.fromEntries(Object.entries(TET_COLOURS).map(([k, v]) => [k, new THREE.Color(v).getHex()])) as Record<keyof typeof TET_COLOURS, number>;

/** The model's size before scaling: 10 wide (the 2D drawing's 100), 10 tall, its pot 2 across the rim. */
export const MAI_MODEL = { width: 10, height: 10, potRadius: 2 } as const;

interface MeshOptions {
  x?: number;
  y?: number;
  z?: number;
  shadow?: boolean;
}

/** What the scene lends the builder: its shared toon materials and mesh helper (as FestiveTools). */
export interface MaiTools {
  mat: (color: number) => THREE.Material;
  mesh: (geometry: THREE.BufferGeometry, color: number | THREE.Material, options?: MeshOptions) => THREE.Mesh;
  look: MaiLook;
}

/** The tree's own materials, the ones that glow or twinkle. The scene owns and disposes them. */
export interface MaiLook {
  blossom: THREE.MeshToonMaterial;
  lantern: THREE.MeshToonMaterial;
  bulbs: THREE.MeshBasicMaterial[];
  halo: THREE.SpriteMaterial;
  crown: THREE.SpriteMaterial;
  pool: THREE.MeshBasicMaterial;
  dispose(): void;
}

/**
 * Makes the tree's materials. `glow` is a soft round texture (the scene's glowTexture). Bulbs
 * ignore the sunlight, so they can be dimmed nearly dark and back, which shows by day too.
 */
export function maiMaterials(ramp: THREE.Texture, glow: THREE.Texture): MaiLook {
  const blossom = new THREE.MeshToonMaterial({ color: C.blossom, emissive: C.goldLight, emissiveIntensity: 0.05, gradientMap: ramp });
  const lantern = new THREE.MeshToonMaterial({ color: C.lantern, emissive: 0xff4a1a, emissiveIntensity: 0.1, gradientMap: ramp });
  const bulbs = bulbMaterials(TET_LIGHT_COLOURS);
  const glowing = { map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending } as const;
  const halo = new THREE.SpriteMaterial({ ...glowing, color: C.glow });
  const crown = new THREE.SpriteMaterial({ ...glowing, color: C.goldLight });
  const pool = new THREE.MeshBasicMaterial({ ...glowing, color: C.glow });
  return {
    blossom, lantern, bulbs, halo, crown, pool,
    dispose() {
      for (const m of [blossom, lantern, ...bulbs, halo, crown, pool]) m.dispose();
    },
  };
}

/**
 * Lights the tree for the time of day: lanterns glow from within and the crown and the floor
 * under it glow as the lamps come on (`lampLevel`), and the bulbs twinkle from nearly dark to
 * full like the Christmas lights (lightBulbs), so it shows in sunshine. Steady with reduced motion.
 */
export function animateMaiTree(look: MaiLook, time: number, lampLevel: number, reducedMotion: boolean) {
  lightBulbs(look.bulbs, time, reducedMotion, lampLevel);
  look.lantern.emissiveIntensity = 0.1 + lampLevel * 1.1;
  look.blossom.emissiveIntensity = 0.05 + lampLevel * 0.3;
  look.halo.opacity = lampLevel * 0.9;
  look.crown.opacity = lampLevel * 0.35;
  look.pool.opacity = lampLevel * 0.75;
}

// ---- From the 2D drawing to the model ------------------------------------------------------

/** How far each branch fans out of the drawing's plane, towards the camera (+) or away (−). */
const DEPTH = [0, 0.55, -0.55, -0.25, -0.8, 0.7, -0.95, 0.95, 0.8, -0.8, 0.95, -0.95, -0.95, 0.95, 1.2, 1.2, 1.1, 1.1];

const toModel = (x: number, y: number, z = 0) => new THREE.Vector3((x - 50) / 10, (100 - y) / 10, z);

/** Each branch's points in the model, each starting where it leaves its parent. */
const BRANCH_POINTS: THREE.Vector3[][] = [];
for (const [i, [, points]] of MAI_BRANCHES.entries()) {
  const start = points[0]!;
  let z = BRANCH_POINTS.length ? depthAt(start) : 0;
  const out = [toModel(start[0], start[1], z)];
  for (let k = 1; k < points.length; k++) {
    const [ax, ay] = points[k - 1]!;
    const [bx, by] = points[k]!;
    z += (DEPTH[i] ?? 0) * (Math.hypot(bx - ax, by - ay) / 10);
    out.push(toModel(bx, by, z));
  }
  BRANCH_POINTS.push(out);
}

/** The depth of the branch nearest a point of the drawing, so things hang on their branch. */
function depthAt([x, y]: Point): number {
  let best = Infinity;
  let depth = 0;
  const p = new THREE.Vector2((x - 50) / 10, (100 - y) / 10);
  for (const points of BRANCH_POINTS) {
    for (let k = 1; k < points.length; k++) {
      const a = points[k - 1]!;
      const b = points[k]!;
      const ab = new THREE.Vector2(b.x - a.x, b.y - a.y);
      const t = THREE.MathUtils.clamp(new THREE.Vector2(p.x - a.x, p.y - a.y).dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1);
      const d = p.distanceTo(new THREE.Vector2(a.x + ab.x * t, a.y + ab.y * t));
      if (d < best) {
        best = d;
        depth = a.z + (b.z - a.z) * t;
      }
    }
  }
  return depth;
}

const onBranch = ([x, y]: Point, forward = 0) => toModel(x, y, depthAt([x, y]) + forward);

/**
 * Where the wish cards hang in the model, in MAI_CARD_SPOTS's order: the point where
 * each card's string meets its branch, brought forward past the front blossoms (which sit up to
 * 0.45 in front of their branch) so the cards aren't hidden. A card (0.7 wide, 0.5 tall) hangs
 * 0.15 below, facing +z.
 */
export const MAI_CARD_SPOTS_3D: readonly THREE.Vector3[] = MAI_CARD_SPOTS.map((spot) => onBranch(spot, 0.55));

// ---- Shapes --------------------------------------------------------------------------------

/** A flat five-petalled flower facing +z, `r` from its middle to a petal's tip. */
function flowerGeometry(r: number, inner = 1) {
  const shape = new THREE.Shape();
  const at = (angle: number, radius: number) => [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 + Math.PI / 2;
    const [sx, sy] = at(a - Math.PI / 5, r * 0.3 * inner);
    if (i === 0) shape.moveTo(sx, sy);
    const [c1x, c1y] = at(a - 0.66, r * 1.18);
    const [c2x, c2y] = at(a + 0.66, r * 1.18);
    const [ex, ey] = at(a + Math.PI / 5, r * 0.3 * inner);
    shape.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
  }
  return new THREE.ShapeGeometry(shape, 8);
}

function tube(points: THREE.Vector3[], radius: number) {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, Math.max(4, points.length * 5), radius, 6);
}

/** Moves a geometry, for merging. */
function placed(geometry: THREE.BufferGeometry, x: number, y: number, z: number, rotateZ = 0) {
  if (rotateZ) geometry.rotateZ(rotateZ);
  return geometry.translate(x, y, z);
}

/** A little random number generator with a fixed seed, so the tree is the same on every screen. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Blossom spots in the model: each 2D blossom on its branch, and about half of them again on the
 * other side of the branch, so the crown looks full from the side too. [position, facing, size].
 */
function blossomSpots(): [THREE.Vector3, THREE.Vector3, number][] {
  const random = seeded(11);
  const middle = new THREE.Vector3(0, 6.6, 0);
  // Flowers face out of the crown, but mostly towards the map's camera, which looks down from the
  // front (its overview direction), so few are seen edge-on.
  const camera = new THREE.Vector3(0, 0.76, 0.64);
  const facing = (p: THREE.Vector3) => p.clone().sub(middle).normalize().multiplyScalar(0.6).add(camera).normalize();
  const out: [THREE.Vector3, THREE.Vector3, number][] = [];
  for (const [x, y, size] of MAI_BLOSSOMS) {
    const front = onBranch([x, y], 0.15 + random() * 0.3);
    out.push([front, facing(front), size / 8]);
    if (random() < 0.8) {
      const back = onBranch([x + (random() - 0.5) * 4, y + (random() - 0.5) * 3], -0.25 - random() * 0.4);
      out.push([back, facing(back), (size / 8) * 0.9]);
    }
  }
  return out;
}

/** One instanced mesh of flowers, each `lift` along its facing and `grow` times its size. */
function flowers(geometry: THREE.BufferGeometry, material: THREE.Material, spots: ReturnType<typeof blossomSpots>, lift: number, grow: number, shadow: boolean) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach(([at, facing, size], i) => {
    dummy.position.copy(at).addScaledVector(facing, lift);
    dummy.lookAt(dummy.position.clone().add(facing));
    dummy.rotateZ(i * 0.71);
    dummy.scale.setScalar(size * grow);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

/** The mai tree, as built by createMaiTree. */
export interface MaiTree3D {
  group: THREE.Group;
  /** An invisible shape round the crown for the pointer to hit (raycast), easier than 200 petals. */
  proxy: THREE.Mesh;
  /** Where the lanterns' glow goes, in the model, for night lights. */
  lanterns: THREE.Vector3[];
}

/**
 * Builds the mai tree once (with the town, not per frame), in about 22 draw calls: pot 2, moss 1,
 * trunk 1, branches 1, blossoms 3 (ink rim, petals, hearts), lanterns 2, gold 1, envelopes 1, bulbs 5
 * (one per colour), and 5 glow sprites and planes that only show after dark.
 */
export function createMaiTree(tools: MaiTools): MaiTree3D {
  const { mat, mesh, look } = tools;
  const group = new THREE.Group();
  const gold: THREE.BufferGeometry[] = [];

  // The pot: a glazed blue bowl with a gold rim and a pale band.
  const profile = [[0, 0], [1.2, 0], [1.28, 0.12], [1.86, 1.5], [1.9, 1.62], [0, 1.62]].map(([r, y]) => new THREE.Vector2(r, y));
  group.add(mesh(new THREE.LatheGeometry(profile, 20), C.pot));
  group.add(mesh(new THREE.CylinderGeometry(1.68, 1.62, 0.16, 20, 1, true), C.potPattern, { y: 0.9, shadow: false }));
  const rim = new THREE.TorusGeometry(1.92, 0.17, 6, 24);
  rim.rotateX(Math.PI / 2);
  gold.push(placed(rim, 0, 1.66, 0));

  // Moss on the soil, so the dark trunk stands out from above.
  group.add(mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.05, 20), C.moss, { y: 1.65, shadow: false }));

  // Trunk in dark wood, branches lighter, each one merged mesh.
  const trunk = [
    tube(BRANCH_POINTS[0]!, 0.34),
    placed(new THREE.CylinderGeometry(0.34, 0.6, 0.8, 8), 0, 2.2, 0),
  ];
  group.add(mesh(mergeGeometries(trunk.map((g) => g.toNonIndexed()))!, C.branchDark));
  const limbs = MAI_BRANCHES.slice(1).map(([width], i) => tube(BRANCH_POINTS[i + 1]!, width / 20));
  group.add(mesh(mergeGeometries(limbs)!, C.branch));

  // Blossoms: an ink rim behind each flower, the petals, and their deeper hearts.
  const spots = blossomSpots();
  const petal = flowerGeometry(1);
  group.add(flowers(petal, mat(INK), spots, -0.02, 1.14, false));
  group.add(flowers(petal, look.blossom, spots, 0, 1, true));
  group.add(flowers(flowerGeometry(0.42, 1.6), mat(C.blossomDeep), spots, 0.03, 1, false));

  // Lanterns: round red bodies with deep-red ribs, gold caps, strings and tassels.
  const bodies: THREE.BufferGeometry[] = [];
  const ribs: THREE.BufferGeometry[] = [];
  const lanterns: THREE.Vector3[] = [];
  for (const { x, y, size } of MAI_LANTERNS) {
    const hook = onBranch([x, y], 0.35);
    const s = size;
    const middle = hook.clone().add(new THREE.Vector3(0, -0.94 * s, 0));
    lanterns.push(middle);
    const body = new THREE.SphereGeometry(0.54 * s, 14, 10);
    body.scale(1, 1.04, 1);
    bodies.push(placed(body, middle.x, middle.y, middle.z));
    for (const turn of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      const rib = new THREE.TorusGeometry(0.55 * s, 0.025 * s, 4, 20);
      rib.scale(1, 1.04, 1);
      rib.rotateY(turn);
      ribs.push(placed(rib, middle.x, middle.y, middle.z));
    }
    gold.push(placed(new THREE.CylinderGeometry(0.024, 0.024, 0.32 * s, 4), hook.x, hook.y - 0.16 * s, hook.z));
    gold.push(placed(new THREE.CylinderGeometry(0.27 * s, 0.27 * s, 0.18 * s, 10), middle.x, middle.y + 0.55 * s, middle.z));
    gold.push(placed(new THREE.CylinderGeometry(0.27 * s, 0.27 * s, 0.18 * s, 10), middle.x, middle.y - 0.55 * s, middle.z));
    gold.push(placed(new THREE.CylinderGeometry(0.025, 0.025, 0.5 * s, 4), middle.x, middle.y - 0.88 * s, middle.z));
    gold.push(placed(new THREE.ConeGeometry(0.17 * s, 0.42 * s, 8), middle.x, middle.y - 1.25 * s, middle.z));
    const halo = new THREE.Sprite(look.halo);
    halo.position.copy(middle);
    halo.scale.setScalar(2.6 * s);
    group.add(halo);
  }
  group.add(mesh(mergeGeometries(bodies)!, look.lantern));
  group.add(mesh(mergeGeometries(ribs)!, C.lanternDeep, { shadow: false }));

  // Lì xì envelopes, tilted on their threads, with a gold seal each.
  const envelopes: THREE.BufferGeometry[] = [];
  for (const [x, y, tilt] of MAI_ENVELOPES) {
    const hook = onBranch([x, y], 0.3);
    const turn = -THREE.MathUtils.degToRad(tilt);
    const middle = new THREE.Vector3(0, -0.55, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), turn).add(hook);
    envelopes.push(placed(new THREE.BoxGeometry(0.54, 0.74, 0.07), middle.x, middle.y, middle.z, turn));
    const seal = new THREE.CylinderGeometry(0.11, 0.11, 0.02, 10);
    seal.rotateX(Math.PI / 2);
    gold.push(placed(seal, middle.x, middle.y + 0.04, middle.z + 0.045));
    gold.push(placed(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 4), hook.x, hook.y - 0.1, hook.z));
  }
  group.add(mesh(mergeGeometries(envelopes)!, C.lantern));

  // The fairy lights' gold wire, and the bulbs on it, one merged mesh per colour.
  for (const wire of MAI_LIGHT_WIRES) gold.push(tube(wire.map((p) => onBranch(p, 0.2)), 0.03));
  const byColour: THREE.BufferGeometry[][] = TET_LIGHT_COLOURS.map(() => []);
  MAI_BULBS.forEach((p, i) => {
    const at = onBranch(p, 0.25);
    byColour[i % TET_LIGHT_COLOURS.length]!.push(placed(new THREE.SphereGeometry(0.28, 8, 6), at.x, at.y, at.z));
  });
  byColour.forEach((geometries, i) => group.add(mesh(mergeGeometries(geometries)!, look.bulbs[i]!, { shadow: false })));

  group.add(mesh(mergeGeometries(gold.map((g) => (g.index ? g.toNonIndexed() : g)))!, C.gold));

  // Glow after dark: over the crown, and a warm pool of light on the floor under the tree.
  const crown = new THREE.Sprite(look.crown);
  crown.position.set(0, 6.4, 0.5);
  crown.scale.set(12, 8, 1);
  group.add(crown);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 24), look.pool);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.03;
  // Its material and the glow texture are kept and shared, so a rebuild must not free them.
  pool.userData.sharedMaterial = true;
  group.add(pool);

  const proxy = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 2.2, 9.6, 10), new THREE.MeshBasicMaterial());
  proxy.position.y = 4.8;
  proxy.visible = false;
  proxy.userData.maiTree = true;
  // Its own material, which the scene disposes with the town.
  proxy.userData.ownedMaterial = true;
  group.add(proxy);

  return { group, proxy, lanterns };
}
