// Builds the 3D Mochi characters, so the office map and the picker's claw machine look the same.
// What is part of the skin (the face, a tattoo, the fund's patches) is painted on the front of the
// body from the same lines as in 2D (lib/facePaint.ts). What someone puts on is built as real
// parts: headwear here, and glasses, clothes and wings in wear3d.ts. Auras and special skins move
// (wearFx3d.ts).
import * as THREE from 'three';
import type { CelebrationKind } from '../../shared/celebrate.ts';
import type { Accessory } from '../../shared/look.ts';
import type { TeamUser } from '../../shared/types.ts';
import { BODY_CENTER_Y, BODY_RADIUS, BODY_SCALE_Y, BODY_SCALE_Z, pointPairs } from '../lib/drawing.ts';
import { DRAWING_SIZE, facePatch, faceStrokes, isBlinking, type PaintStroke, type PatchLayer } from '../lib/facePaint.ts';
import { BALLOON, PARTY_DOTS, PARTY_HAT } from '../lib/celebrateLook.ts';
import { CLOUD, fundArt, GOLD, GOLD_DARK, RAIN, type FundArt } from '../lib/fundLook.ts';
import { userLook } from '../lib/look.ts';
import { SKINS, wearArt } from '../lib/shopArt.ts';
import { isAura, isGlint, SKIN_DRIFT } from '../lib/wearFx.ts';
import { addWorn, createBack, marksLayer, type Worn } from './wear3d.ts';
import { createAura, createGlints, createSkinTexture, type Effect3D } from './wearFx3d.ts';
import { shopParts } from './shopParts3d.ts';

const INK = 0x2a2657;

interface MeshOptions {
  x?: number;
  y?: number;
  z?: number;
  shadow?: boolean;
}

export interface CharacterTools {
  /** The toon shading ramp that body materials use. */
  ramp: THREE.Texture;
  /** A shared material for a color. */
  mat: (color: number) => THREE.Material;
  mesh: (geometry: THREE.BufferGeometry, color: number | THREE.Material, options?: MeshOptions) => THREE.Mesh;
}

/** A part of a worn item that moves: how, where it started, and its own offset in time. */
export interface WearMove {
  part: THREE.Object3D;
  kind: 'float' | 'twinkle' | 'rain' | 'orbit' | 'sway' | 'spin' | 'steam' | 'blink' | 'wiggle' | 'drop' | 'wave' | 'bob' | 'sound';
  base: number;
  offset: number;
}

// A brief movement once per cycle, returning to rest between turns.
function pulse(time: number, period: number, center: number, width: number) {
  const distance = Math.abs((time % period) / period - center);
  return Math.max(0, 1 - distance / width);
}

/** Move the character's accessories and the things on the desk. Time is in seconds. */
export function animateWear(inner: THREE.Object3D, time: number): void {
  inner.userData.wearTime = time;
  stepEffects(inner);
  const moves = inner.userData.wearMoves as WearMove[] | undefined;
  if (!moves) return;
  for (const { part, kind, base, offset } of moves) {
    const t = time + offset;
    if (kind === 'float') part.position.y = base + Math.sin(t * 2) * 0.08;
    else if (kind === 'twinkle') part.scale.setScalar(0.55 + 0.6 * (0.5 + 0.5 * Math.sin(t * 5)));
    else if (kind === 'rain') {
      const cycle = (t * 1.1) % 1;
      part.position.y = base - cycle * 0.75;
      part.scale.setScalar(Math.min(1, cycle * 6, (1 - cycle) * 4));
    } else if (kind === 'orbit') part.position.set(Math.cos(t * 1.9) * 1.55, base + Math.sin(t * 4.3) * 0.25, Math.sin(t * 1.9) * 1.55);
    else if (kind === 'sway') part.rotation.z = Math.sin(t * 1.4) * 0.07;
    else if (kind === 'spin') part.rotation.z = -t * 9;
    else if (kind === 'steam') {
      const cycle = (t * 0.45) % 1;
      part.position.y = base + cycle * 0.6;
      part.scale.setScalar(Math.sin(cycle * Math.PI));
    } else if (kind === 'drop') {
      const cycle = (t % 3.2) / 3.2;
      part.visible = cycle > 0.45 && cycle < 0.78;
      part.position.y = base - Math.max(0, cycle - 0.6) * 0.65;
    } else if (kind === 'blink') part.scale.y = base * (1 - 0.94 * pulse(t, 4, 0.7, 0.026));
    else if (kind === 'wiggle') part.rotation.z = base * (1 + 0.72 * pulse(t, 4, 0.77, 0.06));
    else if (kind === 'bob') part.scale.y = base - 0.38 * pulse(t, 3.8, 0.77, 0.08);
    else if (kind === 'wave') part.rotation.z = 0.37 * (pulse(t, 3.2, 0.6, 0.1) + pulse(t, 3.2, 0.8, 0.1));
    else if (kind === 'sound') part.visible = pulse(t, 2.8, 0.5, 0.09) + pulse(t, 2.8, 0.78, 0.09) < 0.5;
  }
}

function stepEffects(inner: THREE.Object3D): void {
  const effects = inner.userData.wearEffects as Effect3D[] | undefined;
  if (!effects) return;
  const time = (inner.userData.wearTime as number | undefined) ?? 0;
  const fade = (inner.userData.wearFade as number | undefined) ?? 1;
  for (const effect of effects) effect.step(time, fade);
}

/** Fades the particles round a character (0 to 1). The caller fades the solid parts itself. */
export function fadeWear(inner: THREE.Object3D, fade: number): void {
  inner.userData.wearFade = fade;
  stepEffects(inner);
}

// ---- The painted face ---------------------------------------------------

/** Pixels along each side of a painted face: sharp in the closest view, small enough for a big team. */
const FACE_PIXELS = 512;

function paintedTexture(strokes: PaintStroke[]): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FACE_PIXELS;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(FACE_PIXELS / DRAWING_SIZE, FACE_PIXELS / DRAWING_SIZE);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const stroke of strokes) {
      const [first, ...rest] = pointPairs(stroke);
      if (!first) continue;
      ctx.globalAlpha = stroke.opacity ?? 1;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(...first);
      // A single tap still leaves a dot.
      if (!rest.length) ctx.lineTo(first[0] + 0.01, first[1]);
      for (const point of rest) ctx.lineTo(...point);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Keeps one picture for each different face, as most people share the plain one. */
function createFaceStore() {
  const faces = new Map<string, { texture: THREE.Texture; users: number }>();
  return {
    take(strokes: PaintStroke[]): { texture: THREE.Texture; release: () => void } {
      const key = JSON.stringify(strokes);
      const face = faces.get(key) ?? { texture: paintedTexture(strokes), users: 0 };
      faces.set(key, face);
      face.users++;
      return {
        texture: face.texture,
        release() {
          if (--face.users > 0) return;
          face.texture.dispose();
          faces.delete(key);
        },
      };
    },
  };
}

/**
 * Returns a function that adds a person's decorated character to `inner`, standing on
 * y = 0 and facing +z, and returns the body's own material (which the caller disposes).
 */
export function createCharacterBuilder({ ramp, mat, mesh }: CharacterTools): (inner: THREE.Group, user: TeamUser) => THREE.Material {
  const tools: CharacterTools = { ramp, mat, mesh };
  const faceStore = createFaceStore();

  // The face and anything else on the skin, on a patch that follows the front of the body. It
  // blinks by swapping to the same face with its eyes shut.
  function createFace(open: PaintStroke[], closed: PaintStroke[], phase: number, layer: PatchLayer): Effect3D {
    const faces = [faceStore.take(open), faceStore.take(closed)] as const;
    const patch = facePatch(layer);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(patch.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(patch.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(patch.uvs, 2));
    geometry.setIndex(patch.indices);
    const material = new THREE.MeshToonMaterial({ map: faces[0].texture, gradientMap: ramp, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const face = mesh(geometry, material, { shadow: false });
    face.renderOrder = 1;
    return {
      object: face,
      step(time) {
        // The scene may have swapped in a copy of the material, to fade it.
        (face.material as THREE.MeshToonMaterial).map = faces[isBlinking(time, phase) ? 1 : 0].texture;
      },
      dispose() {
        geometry.dispose();
        material.dispose();
        for (const { release } of faces) release();
      },
    };
  }

  function addAccessory(group: THREE.Group, accessory: Accessory, material: THREE.Material) {
    const ink = mat(INK);
    const add = (geometry: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const part = mesh(geometry, m, { x, y, z });
      group.add(part);
      return part;
    };
    if (accessory === 'sprout') {
      add(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6), ink, 0, 2.62, 0);
      add(new THREE.SphereGeometry(0.34, 8, 6), mat(0x7ad67f), -0.28, 2.92, 0).scale.set(1.2, 0.55, 0.8);
      add(new THREE.SphereGeometry(0.34, 8, 6), mat(0x7ad67f), 0.28, 2.92, 0).scale.set(1.2, 0.55, 0.8);
    } else if (accessory === 'ears') {
      add(new THREE.ConeGeometry(0.42, 0.85, 8), material, -0.72, 2.45, 0).rotation.z = 0.35;
      add(new THREE.ConeGeometry(0.42, 0.85, 8), material, 0.72, 2.45, 0).rotation.z = -0.35;
    } else if (accessory === 'antenna') {
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 6), ink, 0, 2.72, 0);
      add(new THREE.SphereGeometry(0.24, 10, 8), mat(0xff7b9c), 0, 3.15, 0);
    } else if (accessory === 'bow') {
      add(new THREE.ConeGeometry(0.34, 0.6, 4), mat(0xff6f9f), 0.72, 2.32, 0.1).rotation.z = Math.PI / 2;
      add(new THREE.ConeGeometry(0.34, 0.6, 4), mat(0xff6f9f), 0.2, 2.5, 0.1).rotation.z = -Math.PI / 2;
    } else if (accessory === 'party') {
      add(new THREE.ConeGeometry(0.52, 1.15, 12), mat(0xffe27a), 0, 2.88, 0);
    } else if (accessory === 'headphones') {
      const band = add(new THREE.TorusGeometry(1.32, 0.09, 8, 20, Math.PI), ink, 0, 1.28, 0);
      band.scale.y = 0.92;
      add(new THREE.CapsuleGeometry(0.2, 0.28, 4, 8), mat(0xff6f9f), -1.32, 1.28, 0);
      add(new THREE.CapsuleGeometry(0.2, 0.28, 4, 8), mat(0xff6f9f), 1.32, 1.28, 0);
    }
  }

  // Matches the 2D hat: the same width and height, sitting on top of the head.
  function addHat(inner: THREE.Group) {
    inner.add(mesh(new THREE.CylinderGeometry(1.07, 1.07, 0.12, 24), INK, { y: 2.48 }));
    inner.add(mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.72, 24), INK, { y: 2.9 }));
    inner.add(mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.2, 24), 0xff6f9f, { y: 2.67 }));
  }

  // Shop headwear, matching the 2D art. The head's top is at y = 2.57.
  function addHeadwear(inner: THREE.Group, head: string, body: THREE.Material, moves: WearMove[]) {
    const dome = (radius: number, squash: number, color: number) => {
      const part = mesh(new THREE.SphereGeometry(radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), color, { y: 2.0 });
      part.scale.y = squash;
      inner.add(part);
    };
    const { add, ball, box, cylinder } = shopParts(inner, mesh);
    if (head === 'kendo') {
      dome(1.28, 0.76, 0x394f7a);
      for (const side of [-1, 1]) {
        ball(0x394f7a, side * 1.18, 1.53, 0.22, 0.31, 0.84, 0.72).rotation.z = side * 0.19;
      }
      // Curve the grille out from the oval rim, leaving a gap at eye level.
      const rim = add(new THREE.TorusGeometry(1.04, 0.068, 6, 24), 0xac363f, 0, 1.57, 1.08);
      rim.scale.y = 0.68;
      for (const y of [1.03, 1.76, 1.95, 2.12]) {
        const x = 1.04 * Math.sqrt(1 - ((y - 1.57) / (1.04 * 0.68)) ** 2);
        const arc = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-x, y, 1.08), new THREE.Vector3(0, y, 1.84), new THREE.Vector3(x, y, 1.08),
        );
        add(new THREE.TubeGeometry(arc, 12, 0.035, 5), 0xbac6d9, 0, 0, 0);
      }
      for (const x of [-0.14, 0.14]) cylinder(0xbac6d9, x, 1.575, 1.45, 0.034, 0.034, 1.09);
    } else if (head === 'courier') {
      dome(1.21, 0.72, 0x32c9a4);
      const stripe = add(new THREE.TorusGeometry(1.21, 0.09, 6, 20, Math.PI), 0xffffff, 0, 2, 0);
      stripe.rotation.y = Math.PI / 2;
      stripe.scale.y = 0.72;
      ball(0xb5ebff, 0, 2.17, 0.93, 1.06, 0.28, 0.32);
      box(0xffffff, -0.52, 2.23, 1.2, 0.09, 0.25, 0.04).rotation.z = -0.5;
    } else if (head === 'sleepmask') {
      add(new THREE.TorusGeometry(1.05, 0.09, 6, 24), 0x895ac4, 0, 2, 0).rotation.x = Math.PI / 2;
      for (const side of [-1, 1]) {
        ball(0xbc9bfa, side * 0.45, 2.12, 0.92, 0.61, 0.42, 0.25);
        add(new THREE.TorusGeometry(0.19, 0.04, 6, 12, Math.PI), INK, side * 0.45, 2.2, 1.17).rotation.z = Math.PI;
      }
    } else if (head === 'chef') {
      cylinder(0xfffefa, 0, 2.64, 0, 0.86, 0.95, 0.72);
      cylinder(0xf65859, 0, 2.46, 0, 0.96, 0.98, 0.18);
      for (const x of [-0.64, 0, 0.64]) ball(0xfffefa, x, x ? 3 : 3.21, 0, 0.64, 0.52, 0.84);
    } else if (head === 'straw') {
      cylinder(0xffda82, 0, 2.2, 0, 1.55, 1.57, 0.12);
      cylinder(0xffce72, 0, 2.48, 0, 0.77, 0.98, 0.54);
      cylinder(0xce873a, 0, 2.36, 0, 0.97, 1, 0.12);
      for (const side of [-1, 1]) {
        cylinder(0xff695d, 0.66 + side * 0.17, 2.39, 0.82, 0.19, 0.035, 0.36).rotation.z = -side * Math.PI / 2;
      }
    } else if (head === 'hat') addHat(inner);
    else if (head === 'cap') {
      dome(1.13, 0.62, 0xff6f6f);
      const brim = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 16), 0xff6f6f, { y: 2.1, z: 1.2 });
      brim.scale.x = 1.25;
      inner.add(brim);
    } else if (head === 'beanie') {
      dome(1.13, 0.68, 0x7fe0d6);
      const cuff = mesh(new THREE.TorusGeometry(1.1, 0.15, 8, 24), 0xffffff, { y: 2.08 });
      cuff.rotation.x = Math.PI / 2;
      inner.add(cuff);
      inner.add(mesh(new THREE.SphereGeometry(0.24, 10, 8), 0xffffff, { y: 2.98 }));
    } else if (head === 'catears') {
      for (const side of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(0.42, 0.9, 8), body, { x: side * 0.72, y: 2.48 });
        ear.rotation.z = -side * 0.35;
        const inside = mesh(new THREE.ConeGeometry(0.22, 0.55, 8), 0xff9cc2, { x: side * 0.72, y: 2.44, z: 0.2, shadow: false });
        inside.rotation.z = -side * 0.35;
        inner.add(ear, inside);
      }
    } else if (head === 'flowers') {
      [0xff9cc2, 0xffffff, 0xffd23f, 0xffffff, 0xff9cc2].forEach((color, i) => {
        const angle = ((i - 2) / 2) * 1.05;
        inner.add(mesh(new THREE.SphereGeometry(0.24, 10, 8), color, { x: Math.sin(angle) * 0.9, y: 2.3, z: Math.cos(angle) * 0.82 }));
        inner.add(mesh(new THREE.SphereGeometry(0.09, 6, 4), 0xff8c42, { x: Math.sin(angle) * 1.08, y: 2.34, z: Math.cos(angle) * 1.0, shadow: false }));
      });
    } else if (head === 'horns') {
      for (const side of [-1, 1]) {
        const horn = mesh(new THREE.ConeGeometry(0.2, 0.7, 8), 0xe5383b, { x: side * 0.62, y: 2.62 });
        horn.rotation.z = -side * 0.3;
        inner.add(horn);
      }
    } else if (head === 'wizard') {
      inner.add(mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.1, 24), 0x6b4fd8, { y: 2.45 }));
      const cone = mesh(new THREE.ConeGeometry(0.74, 1.75, 16), 0x6b4fd8, { x: 0.08, y: 3.32 });
      cone.rotation.z = -0.1;
      inner.add(cone);
      inner.add(mesh(new THREE.OctahedronGeometry(0.17), 0xffd23f, { x: 0.05, y: 3.05, z: 0.6, shadow: false }));
    } else if (head === 'halo') {
      const halo = mesh(new THREE.TorusGeometry(0.62, 0.08, 8, 24), 0xffd23f, { y: 3.2, shadow: false });
      halo.rotation.x = Math.PI / 2;
      inner.add(halo);
      moves.push({ part: halo, kind: 'float', base: 3.2, offset: 0 });
    }
  }

  // The fund's top hat: taller than the everyday hat, with a gold band.
  function addTopHat(inner: THREE.Group) {
    inner.add(mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.12, 24), INK, { y: 2.48 }));
    inner.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 24), INK, { y: 3.0 }));
    inner.add(mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.18, 24), parseInt(GOLD.slice(1), 16), { y: 2.7 }));
  }

  function addCrown(inner: THREE.Group) {
    const gold = mat(parseInt(GOLD.slice(1), 16));
    inner.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.36, 20, 1, true), gold, { y: 2.58 }));
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      inner.add(mesh(new THREE.ConeGeometry(0.13, 0.36, 6), gold, { x: Math.sin(angle) * 0.62, y: 2.94, z: Math.cos(angle) * 0.62 }));
    }
    inner.add(mesh(new THREE.SphereGeometry(0.11, 8, 6), 0xe24b4a, { y: 2.6, z: 0.66, shadow: false }));
  }

  // A birthday or anniversary, matching the 2D art: a party hat with a pompom, and a balloon on a
  // string. Both are a little larger than in 2D, so they still read when the 3D map is zoomed out.
  function addParty(inner: THREE.Group, kind: CelebrationKind, moves: WearMove[]) {
    const hex = (color: string) => parseInt(color.slice(1), 16);
    // The cone's base sits on the head at y = 2.35, and its tip is at 3.95.
    inner.add(mesh(new THREE.ConeGeometry(0.72, 1.6, 16), hex(PARTY_HAT), { y: 3.15 }));
    inner.add(mesh(new THREE.SphereGeometry(0.22, 10, 8), hex(PARTY_DOTS), { y: 3.98, shadow: false }));
    // Dots on the front of the cone's surface.
    for (const [x, y, z] of [[-0.25, 2.65, 0.53], [0.18, 3.05, 0.36], [0.12, 2.5, 0.64]] as const) {
      inner.add(mesh(new THREE.SphereGeometry(0.09, 6, 4), hex(PARTY_DOTS), { x, y, z, shadow: false }));
    }
    const { fill, shade } = BALLOON[kind];
    // The balloon sways about the point where its string meets the body, at (1.35, 1.0).
    const held = new THREE.Group();
    held.position.set(1.35, 1.0, 0.2);
    const balloon = mesh(new THREE.SphereGeometry(0.58, 16, 12), hex(fill), { x: 0.5, y: 2.9 });
    balloon.scale.y = 1.2;
    const string = mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.16, 4), INK, { x: 0.25, y: 1.05, shadow: false });
    string.rotation.z = -Math.atan2(0.5, 2.1);
    held.add(balloon, mesh(new THREE.ConeGeometry(0.11, 0.18, 6), hex(shade), { x: 0.5, y: 2.15, shadow: false }), string);
    inner.add(held);
    moves.push({ part: held, kind: 'sway', base: 0, offset: 0 });
  }

  // Things that float around people's heads: a rain cloud with a fly for those far behind,
  // sparkles for the rich.
  function addFundProps(inner: THREE.Group, fund: FundArt, moves: WearMove[]) {
    if (fund.cloud) {
      const cloud = mat(parseInt(CLOUD.slice(1), 16));
      for (const [x, y, r] of [[-0.45, 3.55, 0.38], [0.05, 3.7, 0.48], [0.55, 3.55, 0.36]] as const) {
        inner.add(mesh(new THREE.SphereGeometry(r, 12, 8), cloud, { x, y, shadow: false }));
      }
      const drop = new THREE.CylinderGeometry(0.03, 0.03, 0.28, 5);
      for (const [i, x] of [-0.4, 0.05, 0.5].entries()) {
        const part = mesh(drop, parseInt(RAIN.slice(1), 16), { x, y: 3.0, shadow: false });
        inner.add(part);
        moves.push({ part, kind: 'rain', base: 3.25, offset: i * 0.31 });
      }
    }
    if (fund.fly) {
      const fly = mesh(new THREE.SphereGeometry(0.08, 6, 4), INK, { x: 1.25, y: 2.25, z: 0.6, shadow: false });
      inner.add(fly);
      moves.push({ part: fly, kind: 'orbit', base: 2.3, offset: 0 });
    }
    if (fund.sparkles) {
      const sparkle = new THREE.OctahedronGeometry(0.13);
      for (const [x, y, z] of [[1.35, 2.3, 0.4], [-1.4, 1.9, 0.5], [1.1, 0.9, 1.0]] as const) {
        const part = mesh(sparkle, parseInt(GOLD_DARK.slice(1), 16), { x, y, z, shadow: false });
        inner.add(part);
        moves.push({ part, kind: 'twinkle', base: 0, offset: x });
      }
    }
  }

  function buildBody(inner: THREE.Group, user: TeamUser): THREE.Material {
    const look = userLook(user);
    const fund = fundArt(look.fund);
    const wear = wearArt(look.wear);
    const skin = wear.skin && SKINS[wear.skin] ? wear.skin : null;
    const effects: Effect3D[] = [];
    const bodyMaterial = new THREE.MeshToonMaterial({ color: skin ? 0xffffff : look.color, gradientMap: ramp });
    if (skin) {
      const texture = createSkinTexture(skin);
      const drift = SKIN_DRIFT[skin];
      bodyMaterial.map = texture;
      effects.push({ object: new THREE.Group(), step: (time) => (texture.offset.x = drift ? (time * drift) % 1 : 0), dispose: () => texture.dispose() });
      if (isGlint(skin)) effects.push(createGlints(skin));
    }
    const body = mesh(new THREE.SphereGeometry(BODY_RADIUS, 32, 24), bodyMaterial, { y: BODY_CENTER_Y });
    body.scale.set(1, BODY_SCALE_Y, BODY_SCALE_Z);
    inner.add(body);

    const worn: Worn = {
      glasses: wear.glasses,
      whiskers: wear.whiskers,
      nose: wear.nose,
      outfit: wear.outfit,
      back: wear.back,
      fundSuit: fund.suit,
      fundBowtie: fund.bowtie,
      fundMonocle: fund.monocle,
    };
    // Over an outfit the fund's marks get a patch of their own, so the face stays on the skin.
    const layer = marksLayer(worn);
    const apart = layer === 'outfit' && fund.painted.length > 0;
    const painted = apart ? { ...fund, painted: [] } : fund;
    effects.push(createFace(faceStrokes(wear, painted), faceStrokes(wear, painted, true), look.phase, apart ? 'skin' : layer));
    if (apart) {
      const marks = createFace(fund.painted, fund.painted, look.phase, layer);
      marks.object.name = 'fund-marks';
      marks.object.renderOrder = 2;
      effects.push(marks);
    }

    // A party hat wins on the day. Otherwise the fund's headwear wins over what the person
    // wears, and any of them takes the place of the automatic accessory.
    const moves: WearMove[] = [];
    if (look.party) addParty(inner, look.party, moves);
    else if (fund.headwear === 'tophat') addTopHat(inner);
    else if (fund.headwear === 'crown') addCrown(inner);
    else if (wear.head) addHeadwear(inner, wear.head, bodyMaterial, moves);
    else addAccessory(inner, look.accessory, bodyMaterial);
    addFundProps(inner, fund, moves);
    const back = createBack(wear.back, tools);
    if (back) effects.push(back);
    if (isAura(wear.aura)) effects.push(createAura(wear.aura));
    for (const { object } of effects) inner.add(object);
    effects.push(...addWorn(inner, worn, tools));
    inner.userData.wearMoves = moves.length ? moves : undefined;
    inner.userData.wearEffects = effects;
    // A first pose, which is also what people who asked for less motion see.
    stepEffects(inner);
    // Everything made for this person alone goes when the caller disposes their body's material.
    bodyMaterial.addEventListener('dispose', () => {
      for (const effect of effects.splice(0)) effect.dispose();
    });

    inner.traverse((node) => {
      if (node instanceof THREE.Mesh) node.userData.username = user.username;
    });
    return bodyMaterial;
  }

  return buildBody;
}
