// The 3D map's Tết town (lib/season.ts), beside the mai tree (tet3d.ts): red lanterns on the
// street lamps and under the Work-from-home house's eaves, a flag on its roof and a red "Xuân" on
// its door, the câu đối on Main Office's back wall, and fireworks in the sky behind the town after
// dark on the fireworks days. The same parts as the 2D map (TetTown2D.tsx), from the same rules
// (lib/tetTown.ts). Built once with the town; only a few material values and one particle buffer
// change per frame, and nothing is made per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TET_COLOURS } from '../lib/tetLook.ts';
import {
  CAU_DOI, FIREWORK_COLOURS, FIREWORK_SHOW, fireworkPhase, type Firework,
} from '../lib/tetTown.ts';
import type { MaiLook } from './tet3d.ts';

const INK = 0x2a2657;
const C = Object.fromEntries(Object.entries(TET_COLOURS).map(([k, v]) => [k, new THREE.Color(v).getHex()])) as Record<keyof typeof TET_COLOURS, number>;

interface MeshOptions {
  x?: number;
  y?: number;
  z?: number;
  shadow?: boolean;
}

/**
 * What the scene lends the builders: its toon materials and mesh helper (as MaiTools), the mai
 * tree's materials, whose lantern glows with the lamps (animateMaiTree) and whose halo sprite
 * lights up after dark, and the town's own materials (tetTownMaterials).
 */
export interface TownTools {
  mat: (color: number) => THREE.Material;
  mesh: (geometry: THREE.BufferGeometry, color: number | THREE.Material, options?: MeshOptions) => THREE.Mesh;
  mai: MaiLook;
  town: TownLook;
}

// ---- Paper and cloth: one texture for every flat part ---------------------------------------
// The two scrolls, the door's diamond and the flag share one canvas, so they are one material and
// one draw call. Each part's place on it, in pixels of a 512 by 512 canvas.

const ATLAS = 512;
const REGIONS = {
  left: { x: 0, y: 0, w: 112, h: 348 },
  right: { x: 128, y: 0, w: 112, h: 348 },
  diamond: { x: 256, y: 0, w: 128, h: 128 },
  flag: { x: 256, y: 160, w: 150, h: 100 },
} as const;

type Region = keyof typeof REGIONS;

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

function drawScroll(ctx: CanvasRenderingContext2D, region: Region, words: readonly string[]) {
  const { x, y, w, h } = REGIONS[region];
  ctx.fillStyle = css(C.scroll);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = css(C.gold);
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 9, y + 9, w - 18, h - 18);
  ctx.fillStyle = css(C.goldLight);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cell = (h - 24) / words.length;
  ctx.font = `800 44px 'Baloo 2', system-ui, sans-serif`;
  words.forEach((word, i) => {
    // Every word the same height; a long one is written narrower to fit the paper, as on the 2D scrolls.
    const squeeze = Math.min(1, (w - 30) / ctx.measureText(word).width);
    ctx.save();
    ctx.translate(x + w / 2, y + 12 + cell * (i + 0.5) + 3);
    ctx.scale(squeeze, 1);
    ctx.fillText(word, 0, 0);
    ctx.restore();
  });
}

function drawAtlas(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, ATLAS, ATLAS);
  drawScroll(ctx, 'left', CAU_DOI.left);
  drawScroll(ctx, 'right', CAU_DOI.right);

  const d = REGIONS.diamond;
  ctx.fillStyle = css(C.scroll);
  ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.strokeStyle = css(C.gold);
  ctx.lineWidth = 6;
  ctx.strokeRect(d.x + 12, d.y + 12, d.w - 24, d.h - 24);
  ctx.save();
  // The plane is turned 45° to stand as a diamond, so the word is turned back.
  ctx.translate(d.x + d.w / 2, d.y + d.h / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = css(C.goldLight);
  ctx.font = `800 38px 'Baloo 2', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Xuân', 0, 3);
  ctx.restore();

  const f = REGIONS.flag;
  ctx.fillStyle = css(C.lantern);
  ctx.fillRect(f.x, f.y, f.w, f.h);
  ctx.fillStyle = css(C.goldLight);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 13 : 32;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(f.x + f.w / 2 + Math.cos(a) * r, f.y + f.h / 2 + 2 + Math.sin(a) * r);
  }
  ctx.fill();
}

/** A flat part `w` by `h` facing +z, centred on the origin, showing `region` of the atlas. */
function sheet(region: Region, w: number, h: number): THREE.PlaneGeometry {
  const r = REGIONS[region];
  const geometry = new THREE.PlaneGeometry(w, h);
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (r.x + uv.getX(i) * r.w) / ATLAS, 1 - (r.y + (1 - uv.getY(i)) * r.h) / ATLAS);
  }
  return geometry;
}

/** The town's own materials: its paper and cloth. The scene owns them and calls dispose(). */
export interface TownLook {
  paper: THREE.MeshToonMaterial;
  dispose(): void;
}

/**
 * Marks a mesh made with the town's paper, which TownLook keeps from one build to the next: the
 * scene must not free it (or its canvas texture) when it clears the town to build it again.
 */
function paperMesh(mesh: THREE.Mesh): THREE.Mesh {
  mesh.userData.sharedMaterial = true;
  return mesh;
}

export function tetTownMaterials(ramp: THREE.Texture): TownLook {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext('2d')!;
  drawAtlas(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // The words use the map's font: draw them again once it has loaded.
  void document.fonts?.ready.then(() => {
    drawAtlas(ctx);
    map.needsUpdate = true;
  });
  const paper = new THREE.MeshToonMaterial({ map, gradientMap: ramp, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12, side: THREE.DoubleSide });
  return {
    paper,
    dispose() {
      paper.dispose();
      map.dispose();
    },
  };
}

/** Lights the paper a little after dark, so the gold words still read in the dim office. */
export function animateTetTown(town: TownLook, lampLevel: number) {
  town.paper.emissiveIntensity = 0.12 + lampLevel * 0.3;
}

// ---- Lanterns ------------------------------------------------------------------------------------

const placed = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => {
  geometry.translate(x, y, z);
  return geometry.index ? geometry.toNonIndexed() : geometry;
};

/** A gold rod from `a` to `b`. */
function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number): THREE.BufferGeometry {
  const length = a.distanceTo(b);
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 6);
  geometry.translate(0, length / 2, 0);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  return placed(geometry, a.x, a.y, a.z);
}

/** Where a lantern hangs: its hook, its size (1 is the mai tree's), and the bracket's foot, if it has one. */
export interface LanternSpot {
  hook: THREE.Vector3;
  size: number;
  from?: THREE.Vector3;
}

/**
 * The lanterns on a street lamp whose post stands at `x`, `z` (from y 1 to 7, as addLampPost
 * builds it), as on the 2D lamp: one on a bracket each side, the right one lower.
 */
export function lampLanternSpots(x: number, z: number): LanternSpot[] {
  return [
    { hook: new THREE.Vector3(x - 0.9, 5.7, z + 0.05), from: new THREE.Vector3(x, 5.7, z + 0.05), size: 0.85 },
    { hook: new THREE.Vector3(x + 0.9, 4.5, z + 0.05), from: new THREE.Vector3(x, 4.5, z + 0.05), size: 0.85 },
  ];
}

/** The lanterns under the front corners of the house's eaves (centred on `hx`, `hz`, as addWfh builds it). */
export function houseLanternSpots(hx: number, hz: number): LanternSpot[] {
  return [-1, 1].map((side) => ({ hook: new THREE.Vector3(hx + side * 4.3, 5.5, hz + 4.3), size: 0.9 }));
}

/**
 * Every lantern in the town, merged: red bodies in the mai tree's glowing lantern material, deep
 * red ribs, and gold caps, strings, tassels and brackets. Three draw calls, plus a halo sprite
 * each (the mai tree's, lit after dark).
 */
export function createTownLanterns(tools: TownTools, spots: readonly LanternSpot[]): THREE.Group {
  const { mesh, mai } = tools;
  const group = new THREE.Group();
  const bodies: THREE.BufferGeometry[] = [];
  const ribs: THREE.BufferGeometry[] = [];
  const gold: THREE.BufferGeometry[] = [];
  for (const { hook, size: s, from } of spots) {
    const middle = hook.clone().add(new THREE.Vector3(0, -0.94 * s, 0));
    const body = new THREE.SphereGeometry(0.54 * s, 14, 10);
    body.scale(1, 1.04, 1);
    bodies.push(placed(body, middle.x, middle.y, middle.z));
    for (const turn of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      const rib = new THREE.TorusGeometry(0.55 * s, 0.03 * s, 4, 20);
      rib.scale(1, 1.04, 1);
      rib.rotateY(turn);
      ribs.push(placed(rib, middle.x, middle.y, middle.z));
    }
    if (from) gold.push(rod(from, hook, 0.06));
    gold.push(placed(new THREE.CylinderGeometry(0.03, 0.03, 0.34 * s, 4), hook.x, hook.y - 0.17 * s, hook.z));
    gold.push(placed(new THREE.CylinderGeometry(0.27 * s, 0.27 * s, 0.18 * s, 10), middle.x, middle.y + 0.55 * s, middle.z));
    gold.push(placed(new THREE.CylinderGeometry(0.27 * s, 0.27 * s, 0.18 * s, 10), middle.x, middle.y - 0.55 * s, middle.z));
    gold.push(placed(new THREE.CylinderGeometry(0.03, 0.03, 0.5 * s, 4), middle.x, middle.y - 0.88 * s, middle.z));
    gold.push(placed(new THREE.ConeGeometry(0.17 * s, 0.42 * s, 8), middle.x, middle.y - 1.25 * s, middle.z));
    const halo = new THREE.Sprite(mai.halo);
    halo.position.copy(middle);
    halo.scale.setScalar(3 * s);
    group.add(halo);
  }
  if (!bodies.length) return group;
  group.add(mesh(mergeGeometries(bodies)!, mai.lantern));
  group.add(mesh(mergeGeometries(ribs)!, C.lanternDeep, { shadow: false }));
  group.add(mesh(mergeGeometries(gold)!, C.gold));
  return group;
}

// ---- Câu đối and the house's trimmings -------------------------------------------------------------

/** A scroll's size in the scene: 1.1 wide, 3.4 tall, on rods 1.4 long. */
export const SCROLL = { w: 1.1, h: 3.4, rod: 1.4 } as const;

/**
 * Where the câu đối hang on Main Office's back wall: either side of its first window, under the
 * room's name sign, as on the 2D map they hang either side of its name tab. `left` is the room's
 * left edge and `width` its width (world units), `windows` how many windows addOffice puts on
 * the back wall. Returns the two scrolls' centres along x, first line first.
 */
export function cauDoiX(left: number, width: number, windows: number): [number, number] {
  const window = left + width / windows / 2;
  // A window is 5 wide; each scroll hangs just clear of it.
  const off = 2.5 + 0.2 + SCROLL.w / 2;
  return [window - off, window + off];
}

/**
 * The two scrolls, facing +z, their middles `y` high, on a wall whose face is at `z`, with gold
 * rods at top and bottom and a cord up to a nail. Two draw calls (paper, gold).
 */
export function createCauDoi(tools: TownTools, [leftX, rightX]: [number, number], y: number, z: number): THREE.Group {
  const { mesh, town } = tools;
  const group = new THREE.Group();
  const papers: THREE.BufferGeometry[] = [];
  const gold: THREE.BufferGeometry[] = [];
  for (const [x, region] of [[leftX, 'left'], [rightX, 'right']] as const) {
    papers.push(placed(sheet(region, SCROLL.w, SCROLL.h), x, y, z + 0.12));
    for (const end of [1, -1]) {
      const bar = new THREE.CylinderGeometry(0.09, 0.09, SCROLL.rod, 8);
      bar.rotateZ(Math.PI / 2);
      gold.push(placed(bar, x, y + end * (SCROLL.h / 2 + 0.03), z + 0.14));
    }
    const top = new THREE.Vector3(x, y + SCROLL.h / 2 + 0.05, z + 0.14);
    const nail = new THREE.Vector3(x, y + SCROLL.h / 2 + 0.5, z + 0.06);
    gold.push(rod(top.clone().setX(x - 0.5), nail, 0.025), rod(top.clone().setX(x + 0.5), nail, 0.025));
  }
  group.add(paperMesh(mesh(mergeGeometries(papers)!, town.paper, { shadow: false })));
  group.add(mesh(mergeGeometries(gold)!, C.gold, { shadow: false }));
  return group;
}

/**
 * The house's flag on its roof and the red "Xuân" diamond on its door (centred on `hx`, `hz`, as
 * addWfh builds it). Two draw calls (paper and cloth, the pole); its lanterns are among the
 * town's lanterns (houseLanternSpots).
 */
export function createHouseTrimmings(tools: TownTools, hx: number, hz: number): THREE.Group {
  const { mesh, mat, town } = tools;
  const group = new THREE.Group();
  const diamond = sheet('diamond', 1.15, 1.15);
  diamond.rotateZ(Math.PI / 4);
  // The pole rises from the roof's right slope, which is 8.6 high there.
  const pole = new THREE.Vector3(hx + 2, 8.5, hz);
  const flag = sheet('flag', 1.65, 1.1);
  group.add(paperMesh(mesh(mergeGeometries([placed(diamond, hx, 3.2, hz + 3.7), placed(flag, pole.x + 0.88, 10.4, pole.z)])!, town.paper, { shadow: false })));
  group.add(mesh(rod(pole, pole.clone().setY(11), 0.06), mat(INK)));
  return group;
}

// ---- Fireworks -------------------------------------------------------------------------------------
// Every spark of the show has its own place in one buffer, so the whole show is two draw calls
// (sparks, and the flashes that light the sky) and nothing is made while it plays. A firework
// that is not in the sky leaves its sparks dark.

const SPARKS = 40;
/** Each spark is drawn with three fainter copies where it just was: a short streak. */
const GHOSTS = 4;
const TRAIL = 6;
const PER_FIREWORK = SPARKS * GHOSTS + TRAIL;

/** Spark directions, spread evenly over a sphere, the same for every burst (each burst turns them). */
const DIRECTIONS: THREE.Vector3[] = Array.from({ length: SPARKS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / SPARKS;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.39996;
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

/** A soft white dot, so each spark takes its own colour. */
function sparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.25, 'rgba(255, 255, 255, 0.75)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Where the show goes off: across the town from `left` to `right`, `back` behind it, from `low` up
 * to `high`, with bursts `scale` times their usual size.
 */
export interface FireworkSky {
  left: number;
  right: number;
  back: number;
  low: number;
  high: number;
  scale: number;
}

/**
 * The sky behind the town for a layout `width` by `height` (world units, centred on 0): just
 * behind the island, low enough that the overview camera sees each burst above the back rooms'
 * walls, in the strip of night sky between them and the top of the view. The walls hide anything
 * lower, so a burst seems to go off behind the town. The same x shares as the 2D show.
 */
export function fireworkSky(width: number, height: number): FireworkSky {
  // A tall (portrait) town is seen from much further away and with more sky above it, so its
  // show is bigger and goes higher.
  const scale = Math.max(1, height / 68);
  const tall = height > width;
  return { left: -width * 0.46, right: width * 0.46, back: -height / 2 - 4, low: (tall ? 5.3 : 4) * scale, high: (tall ? 9 : 7) * scale, scale };
}

export interface Fireworks3D {
  /** Add to the scene once; it is the sky's, like the sleigh, and stays when the town is rebuilt. */
  group: THREE.Group;
  /** Moves the show to the town's sky, when the town is laid out again. */
  place(sky: FireworkSky): void;
  /**
   * Plays the show at `time` seconds. `level` is fireworksLevel (0 by day, or off the fireworks
   * days): nothing draws at 0. Nothing at all with reduced motion.
   */
  step(time: number, level: number, reducedMotion: boolean): void;
  dispose(): void;
}

const ease = (p: number) => 1 - (1 - p) ** 3;

/** Writes a point into a buffer from `at`, without making an array each frame. */
function write3(buffer: Float32Array, at: number, a: number, b: number, c: number) {
  buffer[at] = a;
  buffer[at + 1] = b;
  buffer[at + 2] = c;
}

/** Writes a colour and its alpha, likewise. */
function write4(buffer: Float32Array, at: number, r: number, g: number, b: number, a: number) {
  write3(buffer, at, r, g, b);
  buffer[at + 3] = a;
}

export function createFireworks(): Fireworks3D {
  const count = FIREWORK_SHOW.length * PER_FIREWORK;
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  const texture = sparkTexture();
  const glowing = { map: texture, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const;
  const sparkMaterial = new THREE.PointsMaterial({ ...glowing, size: 1.5 });
  const sparks = new THREE.Points(geometry, sparkMaterial);
  sparks.frustumCulled = false;

  const flashPositions = new Float32Array(FIREWORK_SHOW.length * 3);
  const flashColours = new Float32Array(FIREWORK_SHOW.length * 4);
  const flashGeometry = new THREE.BufferGeometry();
  flashGeometry.setAttribute('position', new THREE.BufferAttribute(flashPositions, 3));
  flashGeometry.setAttribute('color', new THREE.BufferAttribute(flashColours, 4));
  const flashMaterial = new THREE.PointsMaterial({ ...glowing, size: 16 });
  const flashes = new THREE.Points(flashGeometry, flashMaterial);
  flashes.frustumCulled = false;

  const group = new THREE.Group();
  group.add(flashes, sparks);
  group.visible = false;

  // Each firework's colours, worked out once.
  const colourOf = (f: Firework) => new THREE.Color(FIREWORK_COLOURS[f.colour]);
  const base = FIREWORK_SHOW.map(colourOf);
  const tips = FIREWORK_SHOW.map((f) => new THREE.Color(FIREWORK_COLOURS[f.tips ?? f.colour]));
  const trailColour = new THREE.Color(FIREWORK_COLOURS.white);
  const centres = FIREWORK_SHOW.map(() => new THREE.Vector3());
  const tint = new THREE.Color();
  let sky = fireworkSky(100, 68);

  function place(next: FireworkSky) {
    sky = next;
    sparkMaterial.size = 1.5 * sky.scale;
    flashMaterial.size = 16 * sky.scale;
    FIREWORK_SHOW.forEach((f, i) => centres[i]!.set(sky.left + f.x * (sky.right - sky.left), sky.low + f.height * (sky.high - sky.low), sky.back));
  }
  place(sky);

  function step(time: number, level: number, reducedMotion: boolean) {
    group.visible = level > 0.01 && !reducedMotion;
    if (!group.visible) return;
    // In the quiet spell nothing is drawn or sent to the GPU. Plain loops, so no closure is made
    // per frame.
    let any = false;
    for (const f of FIREWORK_SHOW) if (fireworkPhase(f, time) >= 0) any = true;
    group.visible = any;
    if (!any) return;
    colours.fill(0);
    flashColours.fill(0);
    for (let i = 0; i < FIREWORK_SHOW.length; i++) {
      const f = FIREWORK_SHOW[i]!;
      const phase = fireworkPhase(f, time);
      if (phase < 0) continue;
      const c = centres[i]!;
      const o = i * PER_FIREWORK;
      if (phase < 1) {
        // The trail: a bright head climbing from the rooftops, its tail fading behind it.
        for (let k = 0; k < TRAIL; k++) {
          const p = Math.max(0, phase - k * 0.045);
          const n = o + SPARKS * GHOSTS + k;
          write3(positions, n * 3, c.x, 4 + (c.y - 4) * ease(p), c.z);
          write4(colours, n * 4, trailColour.r, trailColour.g, trailColour.b, level * 0.85 * (1 - k / TRAIL));
        }
        continue;
      }
      const p = phase - 1;
      const willow = f.kind === 'willow';
      const radius = (willow ? 3 : 3.4) * f.size * sky.scale;
      const fall = radius * (willow ? 1.3 : 0.45);
      // Bright until it has opened, then fading; a willow lingers.
      const fadePower = willow ? 0.8 : 1.4;
      const turn = i * 0.37;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      for (let s = 0; s < SPARKS; s++) {
        const d = DIRECTIONS[s]!;
        const dx = d.x * cos - d.z * sin;
        const dz = d.x * sin + d.z * cos;
        for (let g = 0; g < GHOSTS; g++) {
          const q = Math.max(0, p - g * 0.05);
          const out = radius * ease(q);
          const n = o + s * GHOSTS + g;
          write3(positions, n * 3, c.x + dx * out, c.y + d.y * out - fall * q * q, c.z + dz * out * 0.6);
          // The tips turn to their own colour as the sparks slow, and flicker as they die.
          const turnTo = Math.min(1, Math.max(0, (q - 0.35) / 0.3));
          tint.copy(base[i]!).lerp(tips[i]!, turnTo);
          const flicker = q > 0.55 && (s + Math.floor(time * 14)) % 3 === 0 ? 0.35 : 1;
          write4(colours, n * 4, tint.r, tint.g, tint.b, level * (q < 0.1 ? 1 : (1 - (q - 0.1) / 0.9) ** fadePower) * flicker * (1 - g * 0.22));
        }
      }
      // The sky lights up for a moment round the burst.
      const flash = p < 0.4 ? (p < 0.05 ? p / 0.05 : 1 - (p - 0.05) / 0.35) : 0;
      write3(flashPositions, i * 3, c.x, c.y, c.z - 0.5);
      write4(flashColours, i * 4, base[i]!.r, base[i]!.g, base[i]!.b, level * 0.55 * flash);
    }
    geometry.attributes.position!.needsUpdate = true;
    geometry.attributes.color!.needsUpdate = true;
    flashGeometry.attributes.position!.needsUpdate = true;
    flashGeometry.attributes.color!.needsUpdate = true;
  }

  return {
    group,
    place,
    step,
    dispose() {
      geometry.dispose();
      flashGeometry.dispose();
      sparkMaterial.dispose();
      flashMaterial.dispose();
      texture.dispose();
    },
  };
}
