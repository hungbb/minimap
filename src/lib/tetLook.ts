// The Tết look's shared rules (lib/season.ts): one set of colours for both maps, where the mai
// tree stands in Main Office, and where milestone 2's wish cards will hang on it.
import type { Place } from '../../shared/types.ts';
import type { MapLayout } from './layout.ts';

/** Mai yellow, lantern red and gold, with a blue-and-white glazed pot. Outlines use the map's ink. */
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
  pot: '#2f62c0',
  potDeep: '#24489a',
  potPattern: '#d9e6ff',
} as const;

/**
 * The fairy lights, red and gold. Five of them, like LIGHT_COLOURS in season.ts, so twinkle()
 * spreads their phases the same way.
 */
export const TET_LIGHT_COLOURS = ['#ff2e43', '#ffe066', '#ff2e43', '#ff9a1f', '#ffe066'] as const;

type Point = readonly [number, number];

/**
 * Where wish cards will hang (milestone 2), in the order they fill, newest wish first: the point
 * where each card's string meets a branch, in the tree art's 100 by 100 box. A card is about 7
 * units wide and 5 tall, its top 1.5 units under the spot. None covers a lantern or an envelope,
 * and the first few spread over the whole crown.
 */
export const MAI_CARD_SPOTS: readonly Point[] = [
  [51, 27], [12, 40.5], [90, 33], [21, 19], [78, 13.5], [59.5, 47],
  [52.5, 8], [35, 59], [45.5, 39], [22.5, 30], [75.5, 23], [48.5, 16],
  [51, 62], [67, 43], [70.5, 17], [27, 24.5], [48.5, 33], [88, 27],
  [45, 10.5], [46.5, 44.5], [49.5, 21.5], [12.5, 35], [35, 51], [66, 52.5],
];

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
  return { zoneId: z.id, x, y, size: Math.min(corner.x + corner.w - x, y - corner.y) };
}
