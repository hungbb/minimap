// The Tết look's shared rules (lib/season.ts), for both maps: its colours, where the mai tree
// stands in Main Office, and the tree's design (branches, blossoms, lanterns, envelopes, lights
// and wish-card spots) as one 100 by 100 drawing, which the 2D art draws as it is and the 3D
// model (tet3d.ts) builds from, and where the wish bubble goes (wishBubbleSpot).
import type { Place } from '../../shared/types.ts';
import { assemblyMarkBox } from './assembly.ts';
import { petSpot, type MapLayout, type Rect } from './layout.ts';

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
  /** Fireworks' gold: deeper than goldLight, which reads as white in a night sky. */
  fireworkGold: '#ffc93c',
  /** The câu đối's paper: a deeper red than the lanterns, so the gold words stand out. */
  scroll: '#c8102e',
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
 * Where the wish cards hang, in the order they fill (newest wish first), as the point
 * where each card's string meets the branch. A card hangs below its spot: about 7 units wide
 * and 5 tall, its top 1.5 units under the spot. None of them covers a lantern or an envelope.
 */
export const MAI_CARD_SPOTS: readonly Point[] = [
  [51, 27], [12, 40.5], [90, 33], [21, 19], [78, 13.5], [59.5, 47],
  [52.5, 8], [35, 59], [45.5, 39], [22.5, 30], [75.5, 23], [48.5, 16],
  [51, 62], [67, 43], [70.5, 17], [27, 24.5], [48.5, 33], [88, 27],
  [45, 10.5], [46.5, 44.5], [49.5, 21.5], [12.5, 35], [35, 51], [66, 52.5],
];

/** A card's lean in degrees, from -6 to 6, fixed by its spot, so it looks hung by hand but never moves between screens. */
export function wishCardTilt(spot: number): number {
  return (((spot * 7) % 5) - 2) * 3;
}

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

// ---- Where the wish bubble goes ----------------------------------------------------------------

/** A bubble size on screen in pixels: its height without the tail, and the narrowest and widest it may be. */
export interface BubbleSize {
  h: number;
  minW: number;
  maxW: number;
  /** Lines of wish text before the ellipsis. */
  lines: 1 | 2 | 3;
}

/**
 * The bubble's sizes, in the order to try them: big on a wall TV, full on a laptop, narrow (three
 * short lines) over the tree in a small quiet office, slim (two lines, the name inline) for the
 * strip above the first row, and one line where there is little room (a phone). The map leaves
 * out `big` when the plan is under 1300 px wide.
 */
export const WISH_BUBBLE_SIZES = {
  big: { h: 86, minW: 300, maxW: 440, lines: 2 },
  full: { h: 72, minW: 240, maxW: 360, lines: 2 },
  narrow: { h: 88, minW: 168, maxW: 240, lines: 3 },
  slim: { h: 52, minW: 200, maxW: 360, lines: 2 },
  compact: { h: 34, minW: 150, maxW: 280, lines: 1 },
} as const satisfies Record<string, BubbleSize>;
export type WishBubbleSize = keyof typeof WISH_BUBBLE_SIZES;

/** The tail under the bubble when it stands over the tree, in pixels. */
export const WISH_BUBBLE_TAIL = 12;

/**
 * A person's badge on the 2D map (status, Mochi and name) around their seat, in layout units.
 * Badge.tsx draws it at most 124 by 98 px, scaled like Person in Map2D (--s).
 */
export function personBox(seat: { x: number; y: number; cell: number }, pxPerUnit: number): Rect {
  const s = Math.max(0.5, Math.min((seat.cell * pxPerUnit) / 100, 1.15));
  const w = (124 * s) / pxPerUnit;
  const h = (98 * s) / pxPerUnit;
  return { x: seat.x - w / 2, y: seat.y - h / 2, w, h };
}

/** Where the bubble goes, in layout units: its box (tail included), its size and which way it points. */
export interface WishBubbleSpot {
  zoneId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  size: WishBubbleSize;
  /** `tree`: just over the tree, its tail pointing down at the crown. `corner`: Main Office's top-right corner. */
  mode: 'tree' | 'corner';
  /** Tree mode: where the tail's tip is, in pixels from the bubble's left edge. */
  tailX: number;
}

interface BubbleOptions {
  /** Pixels per layout unit: the 2D map's scale (3D asks what 2D would do at the same size). */
  pxPerUnit: number;
  /** The sizes to try, in order (see WISH_BUBBLE_SIZES). */
  sizes: readonly WishBubbleSize[];
  /** Whether Main Office wears the office assembly's decorations, whose ✦ mark must stay in sight. */
  assembled?: boolean;
  /** What else must stay in sight, in layout units: the room's name tab, the câu đối beside it, and the office board while it shows. */
  keepOut?: readonly Rect[];
}

const grown = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });

/**
 * Where the wish bubble goes in both maps. It never covers a person's badge, the tree, the cat,
 * the office assembly's ✦ mark or anything in `keepOut`, and stays inside Main Office. It tries
 * just over the tree first (free in a quiet office), in each size in turn, then the room's
 * top-right corner (above the seats, where the office board stands until the room fills), and
 * takes as much width as is free there, up to the size's widest. Null when nothing fits: the map
 * shows no bubble, and the tree still opens the dialog.
 */
export function wishBubbleSpot(
  layout: Pick<MapLayout, 'zones' | 'freeCorner' | 'seats'>,
  places: Place[],
  { pxPerUnit, sizes, assembled = false, keepOut = [] }: BubbleOptions,
): WishBubbleSpot | null {
  const tree = maiTreeSpot(layout, places);
  const zone = tree && layout.zones.find((z) => z.id === tree.zoneId);
  if (!tree || !zone || pxPerUnit <= 0) return null;
  const inner: Rect = { x: zone.x + 1, y: zone.y + 1, w: zone.w - 2, h: zone.h - 2 };
  const right = inner.x + inner.w;
  const treeBox: Rect = { x: tree.x, y: tree.y - tree.size, w: tree.size, h: tree.size };
  const gap = 4 / pxPerUnit;
  // The tree counts only for the corner: over the tree, the tail's tip touches its crown.
  const blocked: Rect[] = keepOut.map((r) => grown(r, gap));
  const mark = assembled ? grown(assemblyMarkBox(zone, pxPerUnit), gap) : null;
  if (mark) blocked.push(mark);
  for (const seat of layout.seats.values()) if (seat.zone.id === zone.id) blocked.push(grown(personBox(seat, pxPerUnit), gap));
  const cat = petSpot(layout, places);
  if (cat) blocked.push(grown({ x: cat.x - cat.size / 2, y: cat.y - cat.size, w: cat.size, h: cat.size }, gap));

  // How wide a box of this height can be, from `x` rightwards (or from `x` leftwards), before it
  // meets something it must not cover. 0 when something is in the way at `x` itself.
  const across = (x: number, y: number, h: number, rightwards: boolean, also: Rect[] = []): number => {
    if (y < inner.y - 1e-9 || y + h > inner.y + inner.h + 1e-9) return 0;
    let room = rightwards ? right - x : x - inner.x;
    for (const b of [...blocked, ...also]) {
      if (!(b.y < y + h && y < b.y + b.h)) continue;
      if (b.x < x && x < b.x + b.w) return 0;
      if (rightwards && b.x >= x) room = Math.min(room, b.x - x);
      if (!rightwards && b.x + b.w <= x) room = Math.min(room, x - (b.x + b.w));
    }
    return room;
  };

  // Over the tree first, in any size, its tail's tip at the top of the crown.
  for (const size of sizes) {
    const px = WISH_BUBBLE_SIZES[size];
    const h = (px.h + WISH_BUBBLE_TAIL) / pxPerUnit;
    const x = Math.max(treeBox.x, inner.x);
    const w = Math.min(px.maxW / pxPerUnit, across(x, treeBox.y - h, h, true));
    if (w >= px.minW / pxPerUnit - 1e-9) {
      const tailX = Math.min(Math.max((treeBox.x + treeBox.w / 2 - x) * pxPerUnit, 22), w * pxPerUnit - 22);
      return { zoneId: zone.id, x, y: treeBox.y - h, w, h, size, mode: 'tree', tailX };
    }
  }
  // Then the top-right corner, with no tail. In an assembled office it may also end just left
  // of the ✦ mark, so a bubble that would cover the mark moves aside rather than shrinking to one line.
  for (const size of sizes) {
    const px = WISH_BUBBLE_SIZES[size];
    const h = px.h / pxPerUnit;
    for (const end of mark ? [right, mark.x] : [right]) {
      const w = Math.min(px.maxW / pxPerUnit, across(end, inner.y, h, false, [grown(treeBox, gap)]));
      if (w >= px.minW / pxPerUnit - 1e-9) return { zoneId: zone.id, x: end - w, y: inner.y, w, h, size, mode: 'corner', tailX: 0 };
    }
  }
  return null;
}

/** A box on the 3D map's screen, in pixels from its top-left. */
export interface ScreenBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The sizes the 2D plan tries when the 3D map asks wishBubbleSpot whether the bubble goes over the
 * tree or in the corner, on a screen this wide: `big` only on a wide one.
 */
export function wishBubblePlanSizes(screenWidth: number): WishBubbleSize[] {
  return screenWidth >= 1300 ? ['big', 'full', 'narrow', 'slim', 'compact'] : ['full', 'narrow', 'slim', 'compact'];
}

/** The sizes the 3D bubble tries on a screen this wide: big on a wall TV, one line on a phone. */
export function wishBubbleSizes3d(screenWidth: number): WishBubbleSize[] {
  return screenWidth >= 1300 ? ['big', 'full', 'slim', 'compact'] : screenWidth >= 600 ? ['full', 'slim', 'compact'] : ['compact'];
}

/** Where things are on the 3D map's screen, in pixels from its top-left, for screenWishBubble. */
export interface WishBubbleScreen {
  /** Over the tree, or in Main Office's back-right corner (from wishBubbleSpot). */
  mode: WishBubbleSpot['mode'];
  /** Main Office's width on screen, across its middle. */
  room: number;
  /** What the bubble hangs from: the top of the crown, or the room's back-right corner just above the wall. Null when it is off screen. */
  home: { x: number; y: number } | null;
  /** In the corner: the room left between the room's name tab and the corner. Infinity when unknown. */
  free: number;
  /** The bottom of the camera buttons, which it never covers. */
  barBottom: number;
  /** The office assembly's ring over the wall, while it shows. */
  ring?: ScreenBox | null;
  /** The tree's name tag's height: over the tree, the tail's tip stops just above it. */
  tagPx: number;
}

/**
 * The 3D bubble's size and width on this screen, or null when no size fits (then the raised
 * corner, or the side panel). No wider than 45% of Main Office on screen (55% for one line, which
 * is short), never up under the camera buttons (in the corner it may sit up to 24 px lower, over
 * the back wall: a negative `raise`), and never over the assembly's ring: it stops short of it on
 * whichever side it grows (leftwards from the corner; rightwards over the tree, from at most 60 px
 * left of the crown).
 */
export function screenWishBubble(screen: WishBubbleScreen, sizes: readonly WishBubbleSize[]): { size: WishBubbleSize; width: number; tailX: number; raise: number } | null {
  const { mode, room, home, free, barBottom, ring, tagPx } = screen;
  const tree = mode === 'tree';
  for (const size of sizes) {
    const { h, minW, maxW } = WISH_BUBBLE_SIZES[size];
    let width = Math.min(maxW, room * (size === 'compact' ? 0.55 : 0.45), free);
    let raise = 0;
    if (home) {
      const short = barBottom + 6 - (tree ? home.y - h - WISH_BUBBLE_TAIL - tagPx : home.y - h);
      if (short > 0 && (tree || short > 24)) width = 0;
      else if (short > 0) raise = -Math.ceil(short);
    }
    if (ring && home) {
      const top = tree ? home.y - h - WISH_BUBBLE_TAIL - tagPx : home.y - h - raise;
      const bottom = tree ? home.y - tagPx : home.y - raise;
      if (ring.top < bottom + 8 && top - 8 < ring.bottom) {
        const start = tree ? home.x - Math.min(60, width / 2) : home.x;
        if (ring.left - 8 < start && start < ring.right + 8) width = 0;
        else if (!tree && ring.right < start) width = Math.min(width, start - ring.right - 8);
        else if (tree && ring.left > start) width = Math.min(width, ring.left - start - 8);
      }
    }
    if (width >= minW) return { size, width: Math.round(width), tailX: Math.min(60, width / 2), raise };
  }
  return null;
}

/** Where things are on the 3D map's screen, in pixels from its top-left, for raisedCornerBubble. */
export interface RaisedCornerScreen {
  /** Main Office's back-right corner, just above the wall, where a corner bubble's bottom-right goes. */
  corner: { x: number; y: number };
  /** Its back-left corner's x, at the same height. */
  backLeftX: number;
  /** The top of Main Office's name tab. */
  tabTop: number;
  /** The bottom of the camera buttons, which it never covers. */
  barBottom: number;
  /** The office assembly's ring over the wall, while it shows. */
  ring?: ScreenBox | null;
}

/**
 * The 3D bubble's second corner spot: when there is no room beside Main Office's name tab, over
 * the tab instead, right-aligned to the room's back-right corner and as wide as the room's back
 * wall, in the sky above it, clear of the camera buttons and the assembly ring. The first size
 * that fits, with how far above the corner its bottom is, or null (then the side panel shows the wish).
 */
export function raisedCornerBubble(screen: RaisedCornerScreen, sizes: readonly WishBubbleSize[]): { size: WishBubbleSize; width: number; raise: number } | null {
  const { corner, backLeftX, tabTop, barBottom, ring } = screen;
  const bottom = tabTop - 6;
  for (const size of sizes) {
    const { h, minW, maxW } = WISH_BUBBLE_SIZES[size];
    const width = Math.min(maxW, corner.x - backLeftX);
    const top = bottom - h;
    const hitsRing = ring && ring.bottom > top - 8 && ring.top < bottom + 8 && ring.right > corner.x - width - 8 && ring.left < corner.x + 8;
    if (width >= minW && top >= barBottom + 6 && !hitsRing) return { size, width: Math.round(width), raise: Math.round(corner.y - bottom) };
  }
  return null;
}
