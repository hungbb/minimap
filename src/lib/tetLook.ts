// The Tết look's shared rules (lib/season.ts), for both maps: its colours, where the mai tree
// stands in Main Office, and the tree's design (branches, blossoms, lanterns, envelopes, lights
// and wish-card spots) as one 100 by 100 drawing, which the 2D art draws as it is and the 3D
// model (tet3d.ts) builds from.
import type { Place } from '../../shared/types.ts';
import type { MapLayout } from './layout.ts';

/** One set of Tết colours, used by both maps. */
export const TET_COLOURS = {
  blossom: '#ffd83a',
  blossomEdge: '#e8a300',
  blossomDeep: '#ffab1a',
  blossomEye: '#e2620f',
  bud: '#86cf5c',
  branch: '#8a5534',
  branchDark: '#6b3f25',
  lantern: '#e5283b',
  lanternDeep: '#b0182b',
  lanternShine: '#ff8f98',
  gold: '#f5b700',
  goldLight: '#ffe27a',
  glow: '#ffb547',
  lampCore: '#ff9f45',
  pot: '#2f62c0',
  potDeep: '#24489a',
  potPattern: '#d9e6ff',
  /** Moss on the soil: from above, bare brown soil read as a plate and hid the trunk. */
  moss: '#5f9e45',
} as const;

/**
 * Fairy lights: red, warm white and amber. Gold bulbs vanished against the yellow petals, so the
 * pale ones are warm white. Five of them, like LIGHT_COLOURS, so twinkle() spreads them the same way.
 */
export const TET_LIGHT_COLOURS = ['#ff2e43', '#fff3cf', '#ff2e43', '#ff8a1f', '#fff3cf'] as const;

/** A point of the tree's drawing. */
export type Point = [number, number];

// ---- The tree's design ---------------------------------------------------------------------
// A 100 by 100 drawing, y down, the pot's foot at (50, 98) and the crown spreading to both edges.
// The 3D model maps x to x and y to height, so every part sits in the same place in both maps.

const f = (n: number) => +n.toFixed(2);

/** Thick to thin: trunk, main limbs, upper limbs, twigs. [width, points]. */
export const MAI_BRANCHES: readonly [number, Point[]][] = [
  [6.4, [[50, 80], [47, 70], [53, 61], [49, 50]]],
  [3.8, [[51, 62], [40, 54], [28, 47], [16, 43], [6, 36]]],
  [3.8, [[49, 52], [61, 46], [74, 40], [86, 36], [95, 29]]],
  [3.4, [[49, 51], [45, 40], [51, 28], [48, 14]]],
  [2.6, [[46, 38], [36, 30], [26, 24], [17, 15]]],
  [2.6, [[51, 29], [61, 22], [72, 16], [83, 11]]],
  [2, [[28, 47], [20, 52], [10, 54]]],
  [2, [[74, 40], [80, 46], [90, 49]]],
  [1.6, [[48, 14], [42, 7]]],
  [1.6, [[48, 14], [55, 5]]],
  [1.6, [[36, 30], [32, 20]]],
  [1.6, [[61, 22], [64, 12]]],
  [1.6, [[16, 43], [12, 34]]],
  [1.6, [[86, 36], [88, 26]]],
  [1.6, [[61, 46], [67, 54]]],
  [1.6, [[40, 54], [33, 61]]],
  [1.6, [[72, 16], [76, 24]]],
  [1.6, [[26, 24], [22, 31]]],
];

/** A little random number generator with a fixed seed, so the tree is the same on every screen. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Blossoms as [x, y, size]: along every branch past the trunk, on alternate sides, crowding
 * into a cluster at each tip, so the crown reads as yellow even when the tree is small.
 */
function blossoms(): [number, number, number][] {
  const random = seeded(7);
  const out: [number, number, number][] = [];
  for (const [width, points] of MAI_BRANCHES.slice(1)) {
    let side = 1;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      const length = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(1, Math.round(length / 4.2));
      for (let s = 1; s <= steps; s++) {
        // Main limbs stay bare where they leave the trunk.
        if (width > 3 && i === 1 && s < steps) continue;
        const t = s / steps;
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        const off = 1.2 + random() * 2.2;
        side = -side;
        out.push([f(x + (-(by - ay) / length) * off * side), f(y + ((bx - ax) / length) * off * side), f(3.3 + random() * 1.3)]);
      }
    }
    // A cluster at the tip.
    const [tx, ty] = points[points.length - 1]!;
    for (let k = 0; k < 3; k++) {
      const a = random() * Math.PI * 2;
      out.push([f(tx + Math.cos(a) * 3), f(ty + Math.sin(a) * 3), f(3.8 + random() * 1.2)]);
    }
  }
  return out;
}

/** 126 blossoms, the same on every screen and in both maps. */
export const MAI_BLOSSOMS: readonly [number, number, number][] = blossoms();

/** Buds: green cups with a yellow tip, on the twigs between the flowers. */
export const MAI_BUDS: readonly Point[] = [[27, 13], [58, 15], [77, 21], [21, 30], [92, 37], [3, 40], [14, 57], [86, 54], [46, 3], [69, 8]];

/** Where each red lantern hangs from its branch, and how big it is (1 = 10.8 wide, 24.5 tall with its tassel). */
export const MAI_LANTERNS: readonly { x: number; y: number; size: number }[] = [
  { x: 22, y: 45, size: 1 },
  { x: 80, y: 38, size: 1 },
  { x: 62, y: 21, size: 0.75 },
];

/** Lì xì envelopes: [x, y, tilt in degrees], hung by a thread from a branch. */
export const MAI_ENVELOPES: readonly [number, number, number][] = [[35, 29, -8], [43, 55, 6], [9, 54, 10], [91, 49, -10]];

/** Fairy lights draped over the crown: the wires' points, and the bulbs along them. */
export const MAI_LIGHT_WIRES: readonly Point[][] = [
  [[6, 37], [18, 47], [32, 49], [46, 44], [58, 49], [72, 45], [86, 38], [95, 30]],
  [[18, 16], [30, 25], [44, 27], [56, 24], [68, 19], [82, 12]],
];
export const MAI_BULBS: readonly Point[] = [
  [11, 42], [20, 47.5], [30, 49], [40, 46.5], [51, 45.5], [61, 48.5], [71, 45.5], [81, 41], [90, 35],
  [24, 21.5], [37, 26.5], [50, 26], [62, 21.5], [75, 15.5],
];

/**
 * Where milestone 2's wish cards hang, in the order they fill (newest wish first), as the point
 * where each card's string meets the branch. A card hangs below its spot: about 7 units wide
 * and 5 tall, its top 1.5 units under the spot. None of them covers a lantern or an envelope.
 */
export const MAI_CARD_SPOTS: readonly Point[] = [
  [51, 27], [12, 40.5], [90, 33], [21, 19], [78, 13.5], [59.5, 47],
  [52.5, 8], [35, 59], [45.5, 39], [22.5, 30], [75.5, 23], [48.5, 16],
  [51, 62], [67, 43], [70.5, 17], [27, 24.5], [48.5, 33], [88, 27],
  [45, 10.5], [46.5, 44.5], [49.5, 21.5], [12.5, 35], [35, 51], [66, 52.5],
];

// ---- Where it stands -------------------------------------------------------------------------

/** The mai tree's largest side, in layout units: as wide as the biggest seat a room gives. */
export const MAI_MAX_SIZE = 15;

/** The mai tree's square box: `x` and `y` are its bottom-left corner, `size` its side, in layout units. */
export interface MaiTreeSpot {
  zoneId: string;
  x: number;
  y: number;
  size: number;
}

/**
 * Where the mai tree stands in both maps: in Main Office's bottom-left corner, filling the seat
 * the layout keeps free there (computeLayout's `keepCorner`), from just inside the walls out to
 * the far side of that seat. Null when there is no office, or no seat was kept.
 */
export function maiTreeSpot(layout: Pick<MapLayout, 'zones' | 'freeCorner'>, places: Place[]): MaiTreeSpot | null {
  const main = places[0];
  const corner = layout.freeCorner;
  const z = main && corner?.zoneId === main.id ? layout.zones.find((zone) => zone.id === main.id) : undefined;
  if (!z || !corner) return null;
  const x = z.x + 1;
  const y = z.y + z.h - 1;
  // No bigger than the biggest seat, so a nearly empty room doesn't get a giant.
  return { zoneId: z.id, x, y, size: Math.min(corner.x + corner.w - x, y - corner.y, MAI_MAX_SIZE) };
}
