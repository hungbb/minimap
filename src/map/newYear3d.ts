// The 3D map's New Year look (lib/season.ts), matching NewYear2D.tsx: the ball tower in the park,
// gold and silver lights along the rooms, and bunches of balloons. scene3d.ts places them, makes
// the lights twinkle and slides the ball down.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { BALLOONS, NEW_YEAR_COLOURS as C, NEW_YEAR_LIGHTS } from '../lib/newYearLook.ts';
import { bulbSpots } from '../lib/season.ts';
import { bulbMaterials } from './bulbs3d.ts';
import type { FestiveTools } from './christmas3d.ts';

const INK = 0x2a2657;
const hex = (colour: string) => new THREE.Color(colour).getHex();

/** What the scene lends these builders. */
export interface NewYearTools extends Pick<FestiveTools, 'mat' | 'mesh'> {
  bulbs: readonly THREE.MeshBasicMaterial[];
  /** The ball, which glows after dark. */
  ball: THREE.MeshToonMaterial;
}

/** The glowing materials. The scene owns and disposes them. */
export function newYearMaterials(ramp: THREE.Texture) {
  return {
    bulbs: bulbMaterials(NEW_YEAR_LIGHTS),
    ball: new THREE.MeshToonMaterial({ color: C.ball, emissive: C.sky, emissiveIntensity: 0.25, gradientMap: ramp }),
  };
}

/** How far out the tower's foot reaches, before scaling. */
export const TOWER_REACH = 2.9;
const BALL_TOP = 12.2;
const BALL_BOTTOM = 7.4;

export interface BallTower3D {
  group: THREE.Group;
  /** Where its song button goes. */
  slot: HTMLElement;
  /** Slides the ball: 0 is the top of the pole, 1 is landed. Then the year on the sign changes. */
  setDrop(share: number, year: number): void;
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

export function createBallTower(tools: NewYearTools, glowMaterial: THREE.SpriteMaterial): BallTower3D {
  const group = new THREE.Group();
  group.name = 'ball-tower';
  const { mesh } = tools;
  group.add(mesh(new THREE.BoxGeometry(5.4, 2.6, 4), hex(C.towerShade), { y: 1.3 }));
  group.add(mesh(new THREE.BoxGeometry(3.8, 6, 3), hex(C.tower), { y: 3 }));
  for (let i = 0; i < 6; i++) {
    group.add(mesh(new THREE.BoxGeometry(0.42, 0.5, 0.1), tools.bulbs[i % 3]!, { x: -2.1 + i * 0.84, y: 2.05, z: 2.02, shadow: false }));
  }
  const { sign, draw } = createSign(tools);
  sign.position.set(0, 4.4, 1.7);
  group.add(sign);
  group.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.4, 8), hex(C.silver), { y: 9.4 }));
  group.add(mesh(new THREE.SphereGeometry(0.3, 10, 8), hex(C.gold), { y: 13.2 }));

  const ball = new THREE.Group();
  ball.add(mesh(new THREE.IcosahedronGeometry(1.35, 1), tools.ball));
  // Lights all over it, evenly spread: steps of the golden angle.
  for (let i = 0; i < 26; i++) {
    const y = 1 - (2 * (i + 0.5)) / 26;
    const out = Math.sqrt(1 - y * y);
    const angle = i * 2.39996;
    ball.add(mesh(new THREE.SphereGeometry(0.16, 6, 5), tools.bulbs[i % tools.bulbs.length]!, { x: Math.cos(angle) * out * 1.38, y: y * 1.38, z: Math.sin(angle) * out * 1.38, shadow: false }));
  }
  const glow = new THREE.Sprite(glowMaterial);
  glow.scale.setScalar(7);
  ball.add(glow);
  group.add(ball);

  // Not the glow, which reaches far beyond the ball.
  group.traverse((node) => { if (node instanceof THREE.Mesh) node.userData.ballTower = true; });
  const slot = document.createElement('div');
  const label = new CSS2DObject(slot);
  label.position.set(0, 1.1, 2.3);
  group.add(label);

  return {
    group,
    slot,
    setDrop(share, year) {
      ball.position.y = BALL_TOP + (BALL_BOTTOM - BALL_TOP) * share;
      draw(String(share < 1 ? year - 1 : year), share >= 1);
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
