// The 3D map's New Year look (lib/season.ts), matching NewYear2D.tsx: the clock tower in the park,
// gold and silver lights along the rooms, and bunches of balloons. scene3d.ts places them, makes
// the lights twinkle and the clock go.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { BALLOONS, clockHands, NEW_YEAR_COLOURS as C, NEW_YEAR_LIGHTS } from '../lib/newYearLook.ts';
import { bulbSpots } from '../lib/season.ts';
import { bulbMaterials } from './bulbs3d.ts';
import type { FestiveTools } from './christmas3d.ts';

const INK = 0x2a2657;
const hex = (colour: string) => new THREE.Color(colour).getHex();

/** What the scene lends these builders. */
export interface NewYearTools extends Pick<FestiveTools, 'mat' | 'mesh'> {
  bulbs: readonly THREE.MeshBasicMaterial[];
  /** The clock's face, which glows after dark. */
  face: THREE.MeshToonMaterial;
}

/** The glowing materials. The scene owns and disposes them. */
export function newYearMaterials(ramp: THREE.Texture) {
  return {
    bulbs: bulbMaterials(NEW_YEAR_LIGHTS),
    face: new THREE.MeshToonMaterial({ color: C.face, emissive: C.gold, emissiveIntensity: 0.25, gradientMap: ramp }),
  };
}

/** How far out the tower's foot reaches, before scaling. */
export const TOWER_REACH = 2.9;

export interface ClockTower3D {
  group: THREE.Group;
  /** Where its song button goes. */
  slot: HTMLElement;
  /** Turns the hands to the time in Vietnam, and writes the year on the sign. */
  setTime(now: Date, year: number, begun: boolean): void;
}

/** The sign with the year, drawn on a canvas. */
function createSign(tools: NewYearTools) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Group();
  sign.add(tools.mesh(new THREE.BoxGeometry(5.6, 2.2, 0.5), hex(C.sign)));
  sign.add(tools.mesh(new THREE.PlaneGeometry(5.4, 2), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), { z: 0.27, shadow: false }));
  let shown = '';
  return {
    sign,
    draw(text: string, bright: boolean) {
      if (shown === text + bright) return;
      shown = text + bright;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = C.gold;
      ctx.fillRect(0, 0, 256, 96);
      ctx.fillStyle = C.sign;
      ctx.fillRect(8, 8, 240, 80);
      ctx.font = '900 76px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = bright ? C.signText : '#fff';
      ctx.fillText(text, 128, 52);
      texture.needsUpdate = true;
    },
  };
}

/** A clock face with its hands, facing +z, about 2 in radius. */
function createDial(tools: NewYearTools) {
  const { mesh } = tools;
  const dial = new THREE.Group();
  const disc = (radius: number, color: number | THREE.Material, z: number) => {
    const m = mesh(new THREE.CylinderGeometry(radius, radius, 0.2, 32), color, { z, shadow: false });
    m.rotation.x = Math.PI / 2;
    dial.add(m);
  };
  disc(2.05, INK, 0);
  disc(1.92, hex(C.gold), 0.06);
  disc(1.6, tools.face, 0.12);
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const mark = mesh(new THREE.BoxGeometry(i % 3 ? 0.09 : 0.17, i % 3 ? 0.2 : 0.36, 0.06), INK, { x: Math.sin(angle) * 1.34, y: Math.cos(angle) * 1.34, z: 0.24, shadow: false });
    mark.rotation.z = -angle;
    dial.add(mark);
  }
  // Each hand turns around the middle of the dial.
  const hand = (width: number, length: number, color: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.add(mesh(new THREE.BoxGeometry(width, length, 0.06), color, { y: length / 2 - 0.15, z, shadow: false }));
    dial.add(pivot);
    return pivot;
  };
  return { dial, hour: hand(0.27, 1.05, INK, 0.28), minute: hand(0.17, 1.45, INK, 0.33), second: hand(0.07, 1.55, 0xff4f87, 0.38) };
}

export function createClockTower(tools: NewYearTools, glowMaterial: THREE.SpriteMaterial): ClockTower3D {
  const group = new THREE.Group();
  group.name = 'clock-tower';
  const { mesh } = tools;
  group.add(mesh(new THREE.BoxGeometry(5.4, 2.6, 4.8), hex(C.towerShade), { y: 1.3 }));
  group.add(mesh(new THREE.BoxGeometry(4.1, 10.6, 4.1), hex(C.tower), { y: 5.3 }));
  for (let i = 0; i < 6; i++) {
    group.add(mesh(new THREE.BoxGeometry(0.42, 0.5, 0.1), tools.bulbs[i % 3]!, { x: -2.1 + i * 0.84, y: 2.05, z: 2.42, shadow: false }));
  }
  const { sign, draw } = createSign(tools);
  sign.position.set(0, 4.2, 2.2);
  group.add(sign);
  // No wider than the walls, or it would hide the clock from the camera above.
  const roof = mesh(new THREE.ConeGeometry(2.95, 2.6, 4), hex(C.roof), { y: 11.9 });
  roof.rotation.y = Math.PI / 4;
  group.add(roof);
  group.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), INK, { y: 13.6 }));
  group.add(mesh(new THREE.SphereGeometry(0.34, 10, 8), hex(C.gold), { y: 14.2 }));

  // A face on every side, so the time shows however the camera is turned.
  const dials = [0, 1, 2, 3].map((side) => {
    const made = createDial(tools);
    const angle = (side * Math.PI) / 2;
    made.dial.position.set(Math.sin(angle) * 2.12, 8, Math.cos(angle) * 2.12);
    made.dial.rotation.y = angle;
    group.add(made.dial);
    return made;
  });
  // Not the glow, which reaches far beyond the tower.
  group.traverse((node) => { if (node instanceof THREE.Mesh) node.userData.clockTower = true; });
  const glow = new THREE.Sprite(glowMaterial);
  glow.scale.setScalar(8);
  glow.position.set(0, 8, 2.6);
  group.add(glow);

  const slot = document.createElement('div');
  const label = new CSS2DObject(slot);
  label.position.set(0, 1.1, 2.7);
  group.add(label);

  return {
    group,
    slot,
    setTime(now, year, begun) {
      const hands = clockHands(now);
      for (const dial of dials) {
        for (const name of ['hour', 'minute', 'second'] as const) dial[name].rotation.z = -THREE.MathUtils.degToRad(hands[name]);
      }
      draw(String(begun ? year : year - 1), begun);
    },
  };
}

/** Three balloons on strings that meet at the group's origin. About 5 tall. */
export function createBalloons(tools: NewYearTools): THREE.Group {
  const group = new THREE.Group();
  BALLOONS.forEach((colour, i) => {
    const to = new THREE.Vector3((i - 1) * 1.15, i === 1 ? 4.4 : 3.6, i === 1 ? -0.3 : 0.2);
    const balloon = tools.mesh(new THREE.SphereGeometry(0.85, 14, 10), hex(colour), { x: to.x, y: to.y, z: to.z });
    balloon.scale.y = 1.2;
    group.add(balloon);
    group.add(tools.mesh(new THREE.ConeGeometry(0.2, 0.26, 6), hex(colour), { x: to.x, y: to.y - 1.1, z: to.z, shadow: false }));
    const string = new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(to.x, to.y - 1.1, to.z));
    group.add(tools.mesh(new THREE.TubeGeometry(string, 1, 0.04, 4), INK, { shadow: false }));
  });
  return group;
}

/** A wire of warm lights from `from` to `to`, sagging between gold and silver stars. */
export function addNewYearLights(parent: THREE.Object3D, tools: NewYearTools, from: THREE.Vector3, to: THREE.Vector3, sag = 0.45) {
  const spots = bulbSpots(from.distanceTo(to), 2.4);
  const swags = Math.max(1, Math.round(spots.length / 3));
  const along = (share: number) => {
    const at = from.clone().lerp(to, share);
    const t = (share * swags) % 1;
    at.y -= sag * 4 * t * (1 - t);
    return at;
  };
  const points = Array.from({ length: swags * 6 + 1 }, (_, i) => along(i / (swags * 6)));
  parent.add(tools.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), swags * 8, 0.06, 4), INK, { shadow: false }));
  spots.forEach((share, i) => {
    const at = along(share);
    parent.add(tools.mesh(new THREE.SphereGeometry(0.3, 8, 6), tools.bulbs[i % tools.bulbs.length]!, { x: at.x, y: at.y - 0.25, z: at.z, shadow: false }));
  });
  for (let i = 0; i <= swags; i++) {
    const at = along(i / swags);
    parent.add(tools.mesh(new THREE.OctahedronGeometry(0.42), hex(i % 2 ? C.silver : C.gold), { x: at.x, y: at.y, z: at.z, shadow: false }));
  }
}
