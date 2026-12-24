// Builds the 3D Mochi characters, so the office map and the picker's claw machine look the same.
// Shop items on the body are the same lines as in 2D, wrapped around it; headwear, wings, auras
// and skins are built here to match the 2D art in components/WearArt.tsx.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CelebrationKind } from '../../shared/celebrate.ts';
import type { Accessory } from '../../shared/look.ts';
import type { TeamUser } from '../../shared/types.ts';
import {
  BODY_CENTER_Y,
  BODY_RADIUS,
  BODY_SCALE_Y,
  BODY_SCALE_Z,
  DRAWING_SCALE,
  pointPairs,
  surfacePoint,
} from '../lib/drawing.ts';
import { BALLOON, PARTY_DOTS, PARTY_HAT } from '../lib/celebrateLook.ts';
import { CLOUD, fundArt, GOLD, GOLD_DARK, RAIN, type FundArt } from '../lib/fundLook.ts';
import { userLook } from '../lib/look.ts';
import { SKINS, wearArt, type ArtStroke } from '../lib/shopArt.ts';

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
  kind: 'float' | 'flap' | 'twinkle' | 'rise' | 'flicker' | 'spin' | 'steam';
  base: number;
  offset: number;
}

/** Moves the worn items that move (halo, wings, sparkles, bubbles, flames, and a desk's fan and steam). Call it every frame. */
export function animateWear(inner: THREE.Object3D, time: number): void {
  const moves = inner.userData.wearMoves as WearMove[] | undefined;
  if (!moves) return;
  for (const { part, kind, base, offset } of moves) {
    const t = time + offset;
    if (kind === 'float') part.position.y = base + Math.sin(t * 2) * 0.08;
    else if (kind === 'flap') part.rotation.y = base * (0.15 + 0.55 * (0.5 + 0.5 * Math.sin(t * 9)));
    else if (kind === 'twinkle') part.scale.setScalar(0.55 + 0.6 * (0.5 + 0.5 * Math.sin(t * 5)));
    else if (kind === 'rise') {
      const cycle = (t * 0.45) % 1;
      part.position.y = base + cycle * 2.2;
      part.scale.setScalar(cycle < 0.85 ? 1 : (1 - cycle) / 0.15);
    } else if (kind === 'spin') part.rotation.z = -t * 9;
    else if (kind === 'steam') {
      const cycle = (t * 0.45) % 1;
      part.position.y = base + cycle * 0.6;
      part.scale.setScalar(Math.sin(cycle * Math.PI));
    } else part.scale.set(1 + 0.05 * Math.sin(t * 13), 1 + 0.12 * Math.sin(t * 17), 1);
  }
}

// A special skin is a small picture wrapped around the body: two colors from top to bottom,
// with stars for the galaxy and a bright streak for gold.
function skinTexture(skin: { top: string; bottom: string; stars: boolean; shine: boolean }): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const fade = ctx.createLinearGradient(0, 0, 0, 64);
    fade.addColorStop(0, skin.top);
    fade.addColorStop(1, skin.bottom);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#ffffff';
    if (skin.stars) for (let i = 0; i < 26; i++) ctx.fillRect((i * 37) % 64, (i * 23 + 7) % 60, 1.5, 1.5);
    if (skin.shine) {
      ctx.globalAlpha = 0.4;
      for (const x of [14, 46]) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 5, 0);
        ctx.lineTo(x - 3, 64);
        ctx.lineTo(x - 8, 64);
        ctx.fill();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Returns a function that adds a person's decorated character to `inner`, standing on
 * y = 0 and facing +z, and returns the body's own material (which the caller disposes).
 */
export function createCharacterBuilder({ ramp, mat, mesh }: CharacterTools): (inner: THREE.Group, user: TeamUser) => THREE.Material {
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

  // Drawn lines become thin tubes wrapped around the body, merged by color to keep draw calls low.
  function addDrawing(inner: THREE.Group, strokes: ArtStroke[]) {
    const partsByColor = new Map<string, THREE.BufferGeometry[]>();
    for (const stroke of strokes) {
      const radius = (stroke.width * DRAWING_SCALE) / 2;
      const points: THREE.Vector3[] = [];
      for (const [x, y] of pointPairs(stroke)) {
        // A line with a lift sits on top of the lines under it.
        const point = new THREE.Vector3(...surfacePoint(x, y, radius * 0.4 + (stroke.lift ?? 0) * DRAWING_SCALE));
        const last = points[points.length - 1];
        if (!last || last.distanceTo(point) > 0.001) points.push(point);
      }
      const first = points[0];
      const last = points[points.length - 1];
      if (!first || !last) continue;

      const parts = partsByColor.get(stroke.color) ?? [];
      partsByColor.set(stroke.color, parts);
      // Round caps, which are also all that a single tap draws.
      parts.push(new THREE.SphereGeometry(radius, 8, 6).translate(first.x, first.y, first.z));
      if (points.length > 1) {
        parts.push(new THREE.SphereGeometry(radius, 8, 6).translate(last.x, last.y, last.z));
        const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
        parts.push(new THREE.TubeGeometry(curve, Math.min(points.length * 2, 80), radius, 6, false));
      }
    }

    for (const [color, parts] of partsByColor) {
      const merged = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      if (merged) inner.add(mesh(merged, parseInt(color.slice(1), 16), { shadow: false }));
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
    if (head === 'hat') addHat(inner);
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

  // Things on the back and auras, which sit off the body.
  function addBackAndAura(inner: THREE.Group, back: string | null, aura: string | null, moves: WearMove[]) {
    const flat = (radius: number, sx: number, sy: number, color: number, x: number, y: number, z: number) => {
      const part = mesh(new THREE.SphereGeometry(radius, 14, 10), color, { x, y, z });
      part.scale.set(sx, sy, 0.16);
      return part;
    };
    if (back === 'cape') inner.add(flat(1.55, 1.08, 0.95, 0xe5383b, 0, 1.1, -1.0));
    else if (back === 'wings') {
      for (const side of [-1, 1]) {
        const wing = flat(0.75, 1, 0.62, 0xffffff, side * 1.55, 1.55, -0.55);
        wing.rotation.z = side * 0.5;
        inner.add(wing);
      }
    } else if (back === 'butterfly') {
      for (const side of [-1, 1]) {
        // Each pair of wings turns about a hinge on the back.
        const hinge = new THREE.Group();
        hinge.position.set(side * 0.5, 1.4, -0.75);
        hinge.add(flat(0.85, 1, 0.8, 0xff7fd0, side * 1.0, 0.45, 0), flat(0.6, 1, 0.75, 0xff7fd0, side * 0.85, -0.5, 0));
        hinge.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), 0xffe27a, { x: side * 1.15, y: 0.55, z: 0.14, shadow: false }));
        inner.add(hinge);
        moves.push({ part: hinge, kind: 'flap', base: side, offset: 0 });
      }
    }
    if (aura === 'sparkle') {
      ([[1.75, 2.5, 0.3], [-1.8, 2.2, 0.4], [1.9, 0.8, 0.5], [-1.75, 0.6, 0.6], [1.1, 3.2, 0.2]] as const).forEach(([x, y, z], i) => {
        const sparkle = mesh(new THREE.OctahedronGeometry(0.2), 0xffd23f, { x, y, z, shadow: false });
        inner.add(sparkle);
        moves.push({ part: sparkle, kind: 'twinkle', base: 0, offset: i * 0.37 });
      });
    } else if (aura === 'bubbles') {
      ([[-1.7, 0.2, 0.5, 0.2], [1.75, 0.2, 0.3, 0.26], [-1.2, 0.2, 0.9, 0.15], [1.9, 0.2, 0.7, 0.17]] as const).forEach(([x, y, z, radius], i) => {
        const bubble = mesh(new THREE.SphereGeometry(radius, 10, 8), 0xbfe8ff, { x, y, z, shadow: false });
        inner.add(bubble);
        moves.push({ part: bubble, kind: 'rise', base: y, offset: i * 0.6 });
      });
    } else if (aura === 'flame') {
      const flame = new THREE.Group();
      for (const [x, height] of [[-0.85, 2.3], [0, 3.6], [0.85, 2.7]] as const) {
        flame.add(mesh(new THREE.ConeGeometry(0.75, height, 10), 0xff8c42, { x, y: height / 2, shadow: false }));
        flame.add(mesh(new THREE.ConeGeometry(0.42, height * 0.6, 10), 0xffd23f, { x, y: height * 0.3, z: 0.25, shadow: false }));
      }
      flame.position.z = -0.95;
      inner.add(flame);
      moves.push({ part: flame, kind: 'flicker', base: 0, offset: 0 });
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
  function addParty(inner: THREE.Group, kind: CelebrationKind) {
    const hex = (color: string) => parseInt(color.slice(1), 16);
    // The cone's base sits on the head at y = 2.35, and its tip is at 3.95.
    inner.add(mesh(new THREE.ConeGeometry(0.72, 1.6, 16), hex(PARTY_HAT), { y: 3.15 }));
    inner.add(mesh(new THREE.SphereGeometry(0.22, 10, 8), hex(PARTY_DOTS), { y: 3.98, shadow: false }));
    // Dots on the front of the cone's surface.
    for (const [x, y, z] of [[-0.25, 2.65, 0.53], [0.18, 3.05, 0.36], [0.12, 2.5, 0.64]] as const) {
      inner.add(mesh(new THREE.SphereGeometry(0.09, 6, 4), hex(PARTY_DOTS), { x, y, z, shadow: false }));
    }
    const { fill, shade } = BALLOON[kind];
    const balloon = mesh(new THREE.SphereGeometry(0.58, 16, 12), hex(fill), { x: 1.85, y: 3.9, z: 0.2 });
    balloon.scale.y = 1.2;
    inner.add(balloon);
    inner.add(mesh(new THREE.ConeGeometry(0.11, 0.18, 6), hex(shade), { x: 1.85, y: 3.15, z: 0.2, shadow: false }));
    // The string runs from the knot (1.85, 3.1) down to the side of the body (1.35, 1.0).
    const string = mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.16, 4), INK, { x: 1.6, y: 2.05, z: 0.2, shadow: false });
    string.rotation.z = -Math.atan2(0.5, 2.1);
    inner.add(string);
  }

  // Things that float around people's heads: a rain cloud with a fly for those far behind,
  // sparkles for the rich.
  function addFundProps(inner: THREE.Group, fund: FundArt) {
    if (fund.cloud) {
      const cloud = mat(parseInt(CLOUD.slice(1), 16));
      for (const [x, y, r] of [[-0.45, 3.55, 0.38], [0.05, 3.7, 0.48], [0.55, 3.55, 0.36]] as const) {
        inner.add(mesh(new THREE.SphereGeometry(r, 12, 8), cloud, { x, y, shadow: false }));
      }
      const drop = new THREE.CylinderGeometry(0.03, 0.03, 0.28, 5);
      for (const x of [-0.4, 0.05, 0.5]) inner.add(mesh(drop, parseInt(RAIN.slice(1), 16), { x, y: 3.0, shadow: false }));
    }
    if (fund.fly) inner.add(mesh(new THREE.SphereGeometry(0.08, 6, 4), INK, { x: 1.25, y: 2.25, z: 0.6, shadow: false }));
    if (fund.sparkles) {
      const sparkle = new THREE.OctahedronGeometry(0.13);
      for (const [x, y, z] of [[1.35, 2.3, 0.4], [-1.4, 1.9, 0.5], [1.1, 0.9, 1.0]] as const) {
        inner.add(mesh(sparkle, parseInt(GOLD_DARK.slice(1), 16), { x, y, z, shadow: false }));
      }
    }
  }

  function buildBody(inner: THREE.Group, user: TeamUser): THREE.Material {
    const look = userLook(user);
    const fund = fundArt(look.fund);
    const wear = wearArt(look.wear);
    const skin = wear.skin ? SKINS[wear.skin] : undefined;
    const bodyMaterial = new THREE.MeshToonMaterial({ color: skin ? 0xffffff : look.color, gradientMap: ramp });
    if (skin) {
      const texture = skinTexture(skin);
      bodyMaterial.map = texture;
      // The caller disposes the material, which takes its picture with it.
      bodyMaterial.addEventListener('dispose', () => texture.dispose());
    }
    const body = mesh(new THREE.SphereGeometry(BODY_RADIUS, 24, 18), bodyMaterial, { y: BODY_CENTER_Y });
    body.scale.set(1, BODY_SCALE_Y, BODY_SCALE_Z);
    inner.add(body);

    if (!wear.eyes) {
      const eye = new THREE.SphereGeometry(0.13, 10, 8);
      inner.add(mesh(eye, INK, { x: -0.46, y: 1.42, z: 1.21, shadow: false }));
      inner.add(mesh(eye, INK, { x: 0.46, y: 1.42, z: 1.21, shadow: false }));
    }

    if (!wear.cheeks) {
      const blush = new THREE.SphereGeometry(0.2, 10, 6);
      const left = mesh(blush, 0xff9ab5, { x: -0.76, y: 1.12, z: 1.06, shadow: false });
      const right = mesh(blush, 0xff9ab5, { x: 0.76, y: 1.12, z: 1.06, shadow: false });
      left.scale.z = right.scale.z = 0.3;
      left.scale.y = right.scale.y = 0.65;
      inner.add(left, right);
    }

    // A smile, a frown for people far behind on the fund, or a flat line for those one month
    // behind. The fund's mouth wins over a bought one, so nobody can smile a debt away.
    const ownMouth = wear.mouth && fund.mouth === 'smile';
    if (!ownMouth) {
      const smile =
        fund.mouth === 'flat'
          ? mesh(new THREE.CapsuleGeometry(0.04, 0.26, 3, 6), INK, { y: 1.12, z: 1.28, shadow: false })
          : mesh(new THREE.TorusGeometry(0.17, 0.045, 6, 12, Math.PI), INK, { y: fund.mouth === 'frown' ? 1.02 : 1.16, z: 1.27, shadow: false });
      smile.rotation.z = fund.mouth === 'smile' ? Math.PI : fund.mouth === 'flat' ? Math.PI / 2 : 0;
      if (wear.mouthDrop) {
        const [, y, z] = surfacePoint(32, 42 + wear.mouthDrop, 0.02);
        smile.position.set(0, y, z);
      }
      inner.add(smile);
    }

    // A party hat wins on the day. Otherwise the fund's headwear wins over what the person
    // wears, and any of them takes the place of the automatic accessory.
    const moves: WearMove[] = [];
    if (look.party) addParty(inner, look.party);
    else if (fund.headwear === 'tophat') addTopHat(inner);
    else if (fund.headwear === 'crown') addCrown(inner);
    else if (wear.head) addHeadwear(inner, wear.head, bodyMaterial, moves);
    else addAccessory(inner, look.accessory, bodyMaterial);
    const worn = ownMouth ? wear.strokes : wear.strokes.filter((stroke) => !wear.mouthStrokes.includes(stroke));
    addDrawing(inner, [...wear.clipped, ...worn, ...fund.strokes]);
    addBackAndAura(inner, wear.back, wear.aura, moves);
    addFundProps(inner, fund);
    inner.userData.wearMoves = moves.length ? moves : undefined;

    inner.traverse((node) => {
      if (node instanceof THREE.Mesh) node.userData.username = user.username;
    });
    return bodyMaterial;
  }

  return buildBody;
}
