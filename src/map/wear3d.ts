// The things a 3D character puts on, built as real parts: glasses, a mustache, whiskers, a clown
// nose, outfits, a cape and wings. They match the 2D lines in lib/shopArt.ts in color and place.
// What is part of the skin (eyes, mouth, cheeks, a tattoo) is painted instead: see
// lib/facePaint.ts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BODY_CENTER_Y, BODY_RADIUS, BODY_SCALE_Y, BODY_SCALE_Z, pointPairs, surfacePoint } from '../lib/drawing.ts';
import { CLOTHES_SCALE, CLOTHES_TOP_ANGLE } from '../lib/facePaint.ts';
import { JERSEYS } from '../lib/shopArt.ts';
import type { CharacterTools } from './character3d.ts';
import { shopParts } from './shopParts3d.ts';
import type { Effect3D } from './wearFx3d.ts';

const INK = 0x2a2657;
const WHITE = 0xffffff;
const FORWARD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Joins the meshes in `group` that share a material into one each, so a whole outfit is a few
 * draw calls. The group's own meshes are freed.
 */
function joined(group: THREE.Group, mesh: CharacterTools['mesh']): THREE.Mesh[] {
  group.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as THREE.Material;
    const parts = byMaterial.get(material) ?? [];
    byMaterial.set(material, parts);
    parts.push((node.geometry as THREE.BufferGeometry).applyMatrix4(node.matrixWorld));
  });
  const out: THREE.Mesh[] = [];
  for (const [material, parts] of byMaterial) {
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (merged) out.push(mesh(merged, material, { shadow: false }));
  }
  return out;
}

/** Stands `node` on the body at a point of the drawing, facing straight out from it. */
function onBody<T extends THREE.Object3D>(node: T, x: number, y: number, out = 0): T {
  const [px, py, pz] = surfacePoint(x, y);
  const normal = new THREE.Vector3(px, (py - BODY_CENTER_Y) / BODY_SCALE_Y ** 2, pz / BODY_SCALE_Z ** 2).normalize();
  node.position.set(px, py, pz).addScaledVector(normal, out);
  node.quaternion.setFromUnitVectors(FORWARD, normal);
  return node;
}

export interface Worn {
  glasses: string | null;
  whiskers: string | null;
  nose: string | null;
  outfit: string | null;
  back: string | null;
  /** The fund's suit, bow tie and monocle, worn over anything from the shop. */
  fundSuit: boolean;
  fundBowtie: boolean;
  fundMonocle: boolean;
}

/** Whether these clothes cover the lower body, so what the fund paints there must sit on top of them. */
export function coversBody(worn: Worn): boolean {
  return worn.fundSuit || (worn.outfit !== null && worn.outfit !== 'bowtie' && worn.outfit !== 'scarf');
}

/** Adds everything in `worn` to the character. Returns the parts that move. */
export function addWorn(inner: THREE.Group, worn: Worn, { mat, mesh }: CharacterTools): Effect3D[] {
  const still = new THREE.Group();
  const effects: Effect3D[] = [];
  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number | THREE.Material, x = 0, y = 0, z = 0) => {
    const part = mesh(geometry, typeof color === 'number' ? mat(color) : color, { x, y, z });
    parent.add(part);
    return part;
  };
  const rod = (from: THREE.Vector3, to: THREE.Vector3, radius: number, color: number) => {
    const along = to.clone().sub(from);
    const part = add(still, new THREE.CylinderGeometry(radius, radius, along.length(), 8), color);
    part.position.copy(from).addScaledVector(along, 0.5);
    part.quaternion.setFromUnitVectors(UP, along.normalize());
  };
  /** A line through points of the drawing, held `out` above the body. */
  const cord = (points: [number, number][], out: number, radius: number, color: number) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => onBody(new THREE.Object3D(), x, y, out).position));
    add(still, new THREE.TubeGeometry(curve, points.length * 5, radius, 6, false), color);
  };

  // ---- Clothes ----------------------------------------------------------

  /** Cloth all the way round the body, from the collar down. A `gap` leaves it open at the front. */
  const cloth = (color: number, gap = 0) => {
    const part = add(still, new THREE.SphereGeometry(BODY_RADIUS * CLOTHES_SCALE, 36, 10, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, CLOTHES_TOP_ANGLE, Math.PI - CLOTHES_TOP_ANGLE), color, 0, BODY_CENTER_Y, 0);
    part.scale.set(1, BODY_SCALE_Y, BODY_SCALE_Z);
  };
  /** A ring round the body, as thick as `tube`. */
  const collar = (angle: number, tube: number, color: number, squash = 1) => {
    const holder = new THREE.Group();
    holder.position.y = BODY_CENTER_Y + BODY_RADIUS * BODY_SCALE_Y * Math.cos(angle);
    holder.scale.z = BODY_SCALE_Z;
    still.add(holder);
    const ring = add(holder, new THREE.TorusGeometry(BODY_RADIUS * Math.sin(angle) * 1.02, tube, 8, 40), color);
    ring.rotation.x = Math.PI / 2;
    ring.scale.z = squash;
  };
  const bowtie = (color: number, knot: number) => {
    const bow = onBody(new THREE.Group(), 32, 49, 0.12);
    still.add(bow);
    for (const side of [-1, 1]) {
      const wing = add(bow, new THREE.ConeGeometry(0.17, 0.32, 12), color, side * 0.17);
      wing.rotation.z = (side * Math.PI) / 2;
      wing.scale.z = 0.55;
    }
    add(bow, new THREE.SphereGeometry(0.085, 10, 8), knot, 0, 0, 0.03);
  };
  const lapels = (color: number, spread: number) => {
    for (const side of [-1, 1]) {
      const lapel = onBody(new THREE.Group(), 32 + side * spread, 53, 0.07);
      still.add(lapel);
      add(lapel, new THREE.BoxGeometry(0.2, 0.62, 0.06), color).rotation.z = side * 0.36;
    }
  };

  const jersey = JERSEYS[worn.outfit ?? ''];
  if (worn.fundSuit) {
    cloth(INK, 0.75);
    collar(CLOTHES_TOP_ANGLE, 0.07, INK);
    lapels(INK, 8.5);
  } else if (jersey) {
    const trim = parseInt(jersey.trim.slice(1), 16);
    cloth(parseInt(jersey.color.slice(1), 16));
    collar(CLOTHES_TOP_ANGLE, 0.045, trim);
    // Rotate the markings half a turn so the number reads correctly from behind.
    for (const side of [1, -1]) {
      for (const digit of jersey.digits) {
        let previous: THREE.Vector3 | undefined;
        for (const [x, y] of pointPairs(digit)) {
          // Leave space for the raised collar above the number.
          const point = onBody(new THREE.Object3D(), x, y + 1, 0.072).position;
          point.x *= side;
          point.z *= side;
          if (previous) rod(previous, point, 0.044, trim);
          add(still, new THREE.SphereGeometry(0.044, 8, 6), trim, point.x, point.y, point.z);
          previous = point;
        }
      }
      cord([[32 + side * 18, 48.5], [32 + side * 16, 52], [32 + side * 13, 56]], 0.07, 0.072, trim);
    }
  } else if (worn.outfit === 'kendo') {
    cloth(0x384776);
    collar(CLOTHES_TOP_ANGLE + 0.1, 0.13, 0x212a45);
    collar(CLOTHES_TOP_ANGLE, 0.04, 0xffcc7a);
    for (const side of [-1, 1]) cord([[32 + side * 5, 54], [32 + side * 6, 58]], 0.06, 0.043, INK);
  } else if (worn.outfit === 'courier') {
    cloth(0x20b59c);
    for (const side of [-1, 1]) {
      cord([[32 + side * 19, 50], [32 + side * 13, 52], [32 + side * 7, 54]], 0.06, 0.078, 0xeaff87);
    }
    cord([[32, 48], [32, 53], [32, 58]], 0.06, 0.04, INK);
  } else if (worn.outfit === 'pajamas') {
    cloth(0x95dbf2);
    for (const x of [19, 26, 38, 45]) cord([[x, 48.5], [x, 52], [x, 56]], 0.06, 0.05, WHITE);
    cord([[19, 48], [26, 52], [32, 48], [38, 52], [45, 48]], 0.08, 0.065, WHITE);
    onBody(add(still, new THREE.SphereGeometry(0.09, 10, 8), 0xf2b631), 32, 54, 0.08);
  } else if (worn.outfit === 'apron') {
    cloth(0xfc5656);
    const egg = onBody(new THREE.Group(), 32, 52.5, 0.06);
    still.add(egg);
    add(egg, new THREE.SphereGeometry(0.2, 14, 10), WHITE).scale.set(1.6, 1, 0.35);
    add(egg, new THREE.SphereGeometry(0.11, 10, 8), 0xffb326, 0, 0, 0.07);
  } else if (worn.outfit === 'island') {
    cloth(0x1fb7b2);
    cord([[26, 48], [32, 54], [38, 48]], 0.06, 0.04, 0x12666f);
    for (const x of [21, 43]) {
      const flower = onBody(new THREE.Group(), x, 51, 0.06);
      still.add(flower);
      for (const turn of [0, Math.PI / 2]) {
        const petals = add(flower, new THREE.SphereGeometry(0.07, 10, 8), WHITE);
        petals.scale.set(3, 1, 0.5);
        petals.rotation.z = turn;
      }
      add(flower, new THREE.SphereGeometry(0.075, 10, 8), 0xf2b631, 0, 0, 0.04);
    }
  } else if (worn.outfit === 'hoodie') {
    cloth(0x7d6bff);
    collar(CLOTHES_TOP_ANGLE, 0.1, 0x9485ff);
    // The hood, hanging down the back.
    add(still, new THREE.SphereGeometry(0.72, 18, 12), 0x7d6bff, 0, 1.15, -1.2).scale.set(1.2, 0.55, 0.6);
    const pocket = onBody(new THREE.Group(), 32, 58, 0.02);
    still.add(pocket);
    add(pocket, new THREE.SphereGeometry(0.5, 16, 10), 0x6a58ea).scale.set(1, 0.42, 0.18);
    for (const x of [29, 35]) {
      cord([[x, 48.5], [x, 51], [x, 53.5]], 0.11, 0.03, WHITE);
      onBody(add(still, new THREE.SphereGeometry(0.055, 8, 6), WHITE), x, 53.8, 0.11);
    }
  } else if (worn.outfit === 'suit') {
    cloth(0x3b3f6b);
    // The shirt shows between the lapels, with the tie down its middle.
    const shirt = add(still, new THREE.SphereGeometry(BODY_RADIUS * 1.05, 8, 8, Math.PI / 2 - 0.2, 0.4, CLOTHES_TOP_ANGLE, 0.75), WHITE, 0, BODY_CENTER_Y, 0);
    shirt.scale.set(1, BODY_SCALE_Y, BODY_SCALE_Z);
    collar(CLOTHES_TOP_ANGLE, 0.07, WHITE);
    lapels(0x2e3157, 4.6);
    onBody(add(still, new THREE.SphereGeometry(0.095, 10, 8), 0xe5383b), 32, 49, 0.11);
    const tie = onBody(new THREE.Group(), 32, 53.6, 0.1);
    still.add(tie);
    const blade = add(tie, new THREE.CylinderGeometry(0.06, 0.12, 0.46, 4), 0xe5383b);
    blade.rotation.y = Math.PI / 4;
    tie.scale.z = 0.4;
  } else if (worn.outfit === 'aodai') {
    cloth(0xff9cc2);
    // A mandarin collar with white trim, a seam down the front, gold buttons and white blossoms.
    collar(CLOTHES_TOP_ANGLE, 0.1, 0xff7fb0, 1.3);
    collar(CLOTHES_TOP_ANGLE - 0.08, 0.035, WHITE);
    cord([[32, 49.5], [32, 53], [32, 57], [32, 60]], 0.06, 0.022, WHITE);
    for (const y of [51, 54.5]) onBody(add(still, new THREE.SphereGeometry(0.06, 10, 8), 0xf2b631), 34.2, y, 0.07);
    for (const [x, y] of [[21, 53], [43, 55], [15, 50]] as const) {
      const flower = onBody(new THREE.Group(), x, y, 0.06);
      still.add(flower);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        add(flower, new THREE.SphereGeometry(0.055, 8, 6), WHITE, Math.cos(angle) * 0.075, Math.sin(angle) * 0.075).scale.z = 0.4;
      }
      add(flower, new THREE.SphereGeometry(0.04, 8, 6), 0xf2b631, 0, 0, 0.02);
    }
  } else if (worn.outfit === 'scarf') {
    collar(CLOTHES_TOP_ANGLE, 0.15, 0xe5383b, 0.85);
    // The loose end hangs from the knot and sways.
    const tail = new THREE.Group();
    add(tail, new THREE.SphereGeometry(0.19, 12, 10), 0xe5383b);
    add(tail, new THREE.BoxGeometry(0.34, 0.66, 0.1), 0xe5383b, 0, -0.36, 0);
    for (const y of [-0.5, -0.61]) add(tail, new THREE.BoxGeometry(0.35, 0.05, 0.11), WHITE, 0, y, 0);
    const hang = new THREE.Group();
    hang.add(...joined(tail, mesh));
    hang.position.set(0.55, 0.8, 1.24);
    inner.add(hang);
    effects.push({
      object: hang,
      step: (time) => hang.rotation.set(0.42 + Math.sin(time * 2.3) * 0.06, 0, Math.sin(time * 1.9) * 0.14),
      dispose() {},
    });
  }
  if (worn.fundBowtie) bowtie(INK, 0x4a4590);
  else if (worn.outfit === 'bowtie') bowtie(0xff5d9e, INK);

  // ---- On the face ------------------------------------------------------

  /** Where an eye's lens sits: the middle of the eye, clear of the body, turned out a little. */
  const lensAt = (side: number, tilt = 0.25) => {
    const holder = new THREE.Group();
    holder.position.set(side * 0.47, 1.46, 1.3);
    holder.rotation.set(-0.12, side * tilt, 0);
    still.add(holder);
    return holder;
  };
  const monocle = (color: number, chainEnd: [number, number]) => {
    add(lensAt(1), new THREE.TorusGeometry(0.35, 0.045, 8, 28), color);
    cord([[47.2, 41.5], [48.6, 45], chainEnd], 0.1, 0.022, color);
  };
  if (worn.fundMonocle) monocle(0xf2b631, [49, 47]);
  else if (worn.glasses === 'monocle') monocle(0xd9a514, [48, 53]);
  if (worn.glasses === 'glasses' || worn.glasses === 'shades') {
    const dark = worn.glasses === 'shades';
    const thick = dark ? 0.05 : 0.038;
    for (const side of [-1, 1]) {
      const lens = lensAt(side);
      if (dark) lens.scale.y = 0.8;
      add(lens, new THREE.TorusGeometry(0.34, thick, 8, 28), INK);
      if (dark) {
        add(lens, new THREE.CircleGeometry(0.34, 24), 0x1d1a40);
        add(lens, new THREE.CapsuleGeometry(0.025, 0.16, 3, 6), WHITE, -0.1, 0.13, 0.01).rotation.z = 1.1;
      }
      // The arm, back to where an ear would be.
      rod(new THREE.Vector3(side * 0.79, 1.5, 1.22), new THREE.Vector3(side * 1.31, 1.42, 0.28), thick * 0.9, INK);
    }
    rod(new THREE.Vector3(-0.15, 1.5, 1.38), new THREE.Vector3(0.15, 1.5, 1.38), thick * 0.9, INK);
  }
  if (worn.whiskers === 'mustache') {
    for (const side of [-1, 1]) {
      const curl = onBody(new THREE.Group(), 32 + side * 3.6, 42.6, 0.04);
      still.add(curl);
      const half = add(curl, new THREE.SphereGeometry(0.2, 14, 10), INK);
      half.scale.set(1.15, 0.5, 0.5);
      half.rotation.z = -side * 0.3;
      const tip = add(curl, new THREE.ConeGeometry(0.075, 0.24, 10), INK, side * 0.24, -0.02);
      tip.rotation.z = -side * 1.0;
    }
  } else if (worn.whiskers === 'cat') {
    for (const side of [-1, 1]) {
      for (const [y, rise] of [[1.23, 0.1], [1.1, -0.05]] as const) {
        rod(new THREE.Vector3(side * 0.95, y, 0.96), new THREE.Vector3(side * 1.6, y + rise, 1.15), 0.022, INK);
      }
    }
  }
  if (worn.nose === 'clown') {
    onBody(add(still, new THREE.SphereGeometry(0.19, 16, 12), 0xe5383b), 32, 38, 0.12);
    add(still, new THREE.SphereGeometry(0.045, 8, 6), WHITE, -0.07, 1.42, 1.56);
  }

  if (worn.back) addBackPiece(still, worn.back, mesh);
  for (const part of joined(still, mesh)) inner.add(part);
  return effects;
}

// ---- On the back --------------------------------------------------------

// These stay fixed to the body, so their meshes can be joined with the clothes.
function addBackPiece(inner: THREE.Group, back: string, mesh: CharacterTools['mesh']) {
  if (back === 'shinai') {
    const sword = shopParts(inner, mesh).group(0, 1.43, -1.24);
    sword.rotation.z = -1;
    const { cylinder } = shopParts(sword, mesh);
    cylinder(0xefb868, 0, -0.34, 0, 0.13, 0.11, 3.32);
    cylinder(0xfff8ed, 0, 1.73, 0, 0.135, 0.135, 0.86);
    for (const y of [1.54, 1.78, 2.02]) cylinder(0x9f9cb4, 0, y, 0, 0.14, 0.14, 0.055);
    cylinder(0xb3673c, 0, 1.38, 0, 0.4, 0.4, 0.1);
  } else if (back === 'boba') {
    const { cylinder, box, ball } = shopParts(inner, mesh);
    box(0x189783, 0, 1, -1.22, 3.48, 1.23, 0.88);
    box(0xaaffaf, 0, 0.83, -1.22, 3.5, 0.12, 0.9);
    for (const side of [-1, 1]) {
      const x = side * 1.41;
      cylinder(0xfcc47b, x, 1.86, -1.2, 0.34, 0.28, 0.55);
      cylinder(0xfffefa, x, 2.15, -1.2, 0.37, 0.37, 0.08);
      cylinder(0xf84e8a, x, 2.4, -1.2, 0.065, 0.065, 0.56).rotation.z = 0.3;
      for (const dx of [-0.1, 0.1]) ball(INK, x + dx, 1.74, -0.94, 0.075);
    }
  } else if (back === 'fish') {
    const { ball, cylinder } = shopParts(inner, mesh);
    ball(0xffac62, -0.17, 1.1, -1.14, 1.87, 0.64, 0.52);
    ball(INK, -1.72, 1.22, -0.87, 0.09);
    cylinder(0xff9447, 1.62, 1.1, -1.14, 0.68, 0.06, 0.79).rotation.z = -Math.PI / 2;
  } else if (back === 'pan') {
    const pan = shopParts(inner, mesh).group(0, 1.22, -1);
    pan.rotation.z = -0.45;
    const { cylinder, box } = shopParts(pan, mesh);
    box(0xce784d, 0.91, 0, 0, 2.35, 0.25, 0.2);
    cylinder(0x768299, -1.21, 0, 0, 0.89, 0.75, 0.26).rotation.x = Math.PI / 2;
    cylinder(0x49546e, -1.21, 0, 0.13, 0.72, 0.72, 0.03).rotation.x = Math.PI / 2;
  } else if (back === 'duck') {
    const { add, ball } = shopParts(inner, mesh);
    const ring = add(new THREE.TorusGeometry(1.5, 0.36, 8, 24), 0xffd444, 0, 0.96, -1.2);
    ring.rotation.x = Math.PI / 2;
    ring.scale.y = 0.57;
    ball(0xffdc51, -1.57, 1.57, -1.07, 0.48, 0.54, 0.46);
    ball(INK, -1.78, 1.68, -0.67, 0.08);
    ball(0xff9040, -2, 1.49, -0.91, 0.31, 0.13, 0.28);
    ball(0xffd444, 1.71, 1.19, -1.18, 0.21, 0.43, 0.26).rotation.z = -0.57;
  }
}

const CAPE_COLUMNS = 12;
const CAPE_ROWS = 8;

// A cape hung round the back of the neck. Its cloth is bent every frame: still at the shoulders,
// and waving more towards the hem.
function createCape({ mesh, ramp }: CharacterTools): Effect3D {
  const geometry = new THREE.PlaneGeometry(1, 1, CAPE_COLUMNS, CAPE_ROWS);
  const material = new THREE.MeshToonMaterial({ color: 0xe5383b, gradientMap: ramp, side: THREE.DoubleSide });
  const cape = mesh(geometry, material);
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  at.setUsage(THREE.DynamicDrawUsage);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, -1.2), 2.4);
  return {
    object: cape,
    step(time) {
      for (let row = 0; row <= CAPE_ROWS; row++) {
        const down = row / CAPE_ROWS;
        for (let column = 0; column <= CAPE_COLUMNS; column++) {
          const across = (column / CAPE_COLUMNS) * 2 - 1;
          // An arc behind the body that opens out towards the hem.
          const angle = across * (1.05 + down * 0.12);
          const wave = Math.sin(time * 3 - down * 4 + across * 2.5) * 0.09 * down + Math.sin(across * 9) * 0.05 * down;
          const reach = 1.22 + Math.sin(Math.min(1, down * 1.6) * Math.PI * 0.5) * 0.4 + down * 0.35 + wave;
          at.setXYZ(row * (CAPE_COLUMNS + 1) + column, Math.sin(angle) * reach, 1.95 - down * 1.85, -Math.cos(angle) * reach * 0.98);
        }
      }
      at.needsUpdate = true;
      geometry.computeVertexNormals();
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// Wings on hinges at the back, which beat at their own speed.
function createWings(kind: 'wings' | 'butterfly', { mat, mesh }: CharacterTools): Effect3D {
  const object = new THREE.Group();
  const hinges: [THREE.Group, number][] = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    const flat = (radius: number, sx: number, sy: number, color: number, x: number, y: number, z = 0, turn = 0, thick = 0.16) => {
      const part = mesh(new THREE.SphereGeometry(radius, 16, 10), mat(color), { x: side * x, y, z });
      part.scale.set(sx, sy, thick / radius);
      part.rotation.z = side * turn;
      wing.add(part);
    };
    if (kind === 'butterfly') {
      // A dark rim, with the wing a little smaller and thicker, so it shows on both sides.
      for (const [thick, grow, color] of [[0.1, 1.1, INK], [0.16, 1, 0xff7fd0]] as const) {
        flat(0.85 * grow, 1, 0.8, color, 1.0, 0.45, 0, 0.35, thick);
        flat(0.6 * grow, 1, 0.75, color, 0.85, -0.5, 0, -0.4, thick);
      }
      flat(0.24, 1, 1, 0xffe27a, 1.2, 0.6, 0, 0, 0.19);
      flat(0.16, 1, 1, 0x8fc9ff, 0.95, -0.55, 0, 0, 0.19);
    } else {
      // Three rows of feathers, the longest at the top.
      for (const [row, [length, y, turn]] of ([[0.95, 0.5, 0.55], [0.78, 0.12, 0.2], [0.58, -0.2, -0.15]] as const).entries()) {
        flat(length, 1, 0.34, row % 2 ? 0xe9efff : WHITE, 0.25 + length * 0.75, y, row * 0.06, turn);
      }
    }
    const hinge = new THREE.Group();
    hinge.position.set(side * 0.5, 1.4, -0.95);
    hinge.add(...joined(wing, mesh));
    object.add(hinge);
    hinges.push([hinge, side]);
  }
  return {
    object,
    step(time) {
      const beat = kind === 'butterfly' ? 0.15 + 0.55 * (0.5 + 0.5 * Math.sin(time * 9)) : 0.3 + 0.18 * Math.sin(time * 2.6);
      for (const [hinge, side] of hinges) hinge.rotation.y = side * beat;
    },
    dispose() {},
  };
}

/** Moving back pieces need their own geometry and animation. */
export function createBack(back: string | null, tools: CharacterTools): Effect3D | null {
  if (back === 'cape') return createCape(tools);
  if (back === 'wings' || back === 'butterfly') return createWings(back, tools);
  return null;
}
