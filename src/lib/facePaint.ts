// What the 3D map paints on a character's skin, and the patch of body it paints on. The face
// (eyes, mouth, cheeks, a forehead tattoo) and the fund's lines are the same lines the 2D Mochi
// draws, painted flat onto the front of the body, so both maps show the same face. Nothing here
// touches the browser or three.js, so it can be tested on its own.
import { BODY_CENTER_Y, BODY_RADIUS, BODY_SCALE_Y, BODY_SCALE_Z, DRAWING_SCALE } from './drawing.ts';
import type { Stroke } from '../../shared/look.ts';
import type { FundArt } from './fundLook.ts';
import type { WearArt } from './shopArt.ts';

const INK = '#2a2657';

/** A line to paint, which may be see-through (the blush). */
export interface PaintStroke extends Stroke {
  opacity?: number;
}

/** The drawing is 64 units wide and tall, like the 2D Mochi's. */
export const DRAWING_SIZE = 64;

// The same shapes as the 2D Mochi's own eyes, mouths and blush (components/Mochi.tsx). The frown
// sits a little higher than in 2D, to stay clear of a collar.
const EYE_XS = [23, 41];
/** The 2D mouth's curve from (28, y) to (36, y), bending `bend` down in the middle. In enough steps to look round close up. */
const mouth = (y: number, bend: number): number[] =>
  Array.from({ length: 13 }, (_, i) => i / 12).flatMap((t) => [28 + 8 * t, y + bend * 4 * t * (1 - t)]);
const MOUTHS: Record<FundArt['mouth'], number[]> = {
  smile: mouth(41, 2),
  frown: mouth(43.4, -2),
  flat: [29, 43, 35, 43],
};

/** A mustache is a real part in 3D and hangs a little higher, so the smile under it stays above the collar. */
const MAX_MOUTH_DROP = 5;

/**
 * Every line on someone's skin, in the order to paint them. With `closed`, the eyes are shut,
 * for a blink.
 */
export function faceStrokes(wear: WearArt, fund: FundArt, closed = false): PaintStroke[] {
  const strokes: PaintStroke[] = [];
  if (!wear.cheeks) for (const x of [16.5, 47.5]) strokes.push({ color: '#ff7b9c', width: 5.2, points: [x - 1.4, 43, x + 1.4, 43], opacity: 0.75 });
  if (closed) for (const x of EYE_XS) strokes.push({ color: INK, width: 2.5, points: [x - 3.5, 36, x - 2, 37.6, x, 38.2, x + 2, 37.6, x + 3.5, 36] });
  else if (!wear.eyes) for (const x of EYE_XS) strokes.push({ color: INK, width: 6.6, points: [x, 36] });
  // The fund's mouth wins over a bought one, so nobody can smile a debt away.
  const ownMouth = wear.mouth && fund.mouth === 'smile';
  if (!ownMouth) strokes.push({ color: INK, width: 2.5, points: MOUTHS[fund.mouth].map((n, i) => (i % 2 ? n + Math.min(wear.mouthDrop, MAX_MOUTH_DROP) : n)) });
  for (const stroke of wear.painted) {
    if (!ownMouth && wear.mouthStrokes.includes(stroke)) continue;
    if (closed && wear.eyeStrokes.includes(stroke)) continue;
    strokes.push(stroke);
  }
  strokes.push(...fund.painted);
  return strokes;
}

const BLINK_EVERY = 4.2;
const BLINK_SECONDS = 0.13;

/** Whether someone's eyes are shut at `time`, in seconds. `phase` keeps people from blinking together. */
export function isBlinking(time: number, phase: number): boolean {
  const t = (time + phase * 0.61) % BLINK_EVERY;
  return t >= BLINK_EVERY - BLINK_SECONDS;
}

/** Where an outfit's shell starts, as an angle down from the top of the body, and how much wider than the body it is. */
export const CLOTHES_TOP_ANGLE = 1.92;
export const CLOTHES_SCALE = 1.035;

const RINGS = 9;
const SECTORS = 32;
/** How far round the body the patch reaches, as an angle from straight ahead. */
const REACH = 1.4;
const SKIN_GAP = 1.005;
const CLOTHES_GAP = CLOTHES_SCALE + 0.006;
/** Clear of everything that sticks out of an outfit from the shop: collars, a scarf, buttons, a number. */
const MARKS_GAP = 1.13;
/** How far down the body (0 is its middle, -1 its foot) the marks lift off the skin, and where they are all the way out. */
const MARKS_LIFT = [0.1, -0.12] as const;

/** What the patch lies on: the skin, the fund's own suit, or over an outfit from the shop. */
export type PatchLayer = 'skin' | 'suit' | 'outfit';

function gapAt(layer: PatchLayer, ny: number): number {
  if (layer === 'suit' && ny < Math.cos(CLOTHES_TOP_ANGLE)) return CLOTHES_GAP;
  if (layer !== 'outfit') return SKIN_GAP;
  const [from, to] = MARKS_LIFT;
  return SKIN_GAP + (MARKS_GAP - SKIN_GAP) * Math.min(1, Math.max(0, (from - ny) / (from - to)));
}

export interface FacePatch {
  positions: number[];
  normals: number[];
  /** Where each corner is in the drawing: (0, 0) is its bottom left, as textures count. */
  uvs: number[];
  indices: number[];
}

/**
 * The front of the body as triangles, a hair above the skin, with the drawing laid flat over it
 * as seen from the front. On another layer than the skin, the lower part stands further out, so
 * the fund's marks show on top of what someone wears.
 */
export function facePatch(layer: PatchLayer = 'skin'): FacePatch {
  const patch: FacePatch = { positions: [], normals: [], uvs: [], indices: [] };
  const add = (nx: number, ny: number) => {
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const gap = gapAt(layer, ny);
    const y = BODY_CENTER_Y + ny * BODY_RADIUS * BODY_SCALE_Y;
    patch.positions.push(nx * BODY_RADIUS * gap, BODY_CENTER_Y + ny * BODY_RADIUS * BODY_SCALE_Y * gap, nz * BODY_RADIUS * BODY_SCALE_Z * gap);
    const normal = [nx, ny / BODY_SCALE_Y, nz / BODY_SCALE_Z];
    const length = Math.hypot(...normal);
    patch.normals.push(...normal.map((n) => n / length));
    // The other way round from surfacePoint() in drawing.ts.
    patch.uvs.push((32 + (nx * BODY_RADIUS) / DRAWING_SCALE) / DRAWING_SIZE, 1 - (36 + (1.42 - y) / DRAWING_SCALE) / DRAWING_SIZE);
  };
  add(0, 0);
  for (let ring = 1; ring <= RINGS; ring++) {
    const reach = Math.sin((ring / RINGS) * REACH);
    for (let sector = 0; sector < SECTORS; sector++) {
      const angle = (sector / SECTORS) * Math.PI * 2;
      add(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
  }
  const at = (ring: number, sector: number) => 1 + (ring - 1) * SECTORS + (sector % SECTORS);
  for (let sector = 0; sector < SECTORS; sector++) {
    patch.indices.push(0, at(1, sector), at(1, sector + 1));
    for (let ring = 1; ring < RINGS; ring++) {
      patch.indices.push(at(ring, sector), at(ring + 1, sector), at(ring + 1, sector + 1));
      patch.indices.push(at(ring, sector), at(ring + 1, sector + 1), at(ring, sector + 1));
    }
  }
  return patch;
}
