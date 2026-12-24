// Where the Christmas presents (shared/present.ts) lie on both maps, how they look, and who to
// shower with confetti. The server only names the boxes. Each box picks its own spot from its
// name, so every screen puts it in the same place, clear of people and things.
import type { PresentView } from '../../shared/present.ts';
import type { Place } from '../../shared/types.ts';
import { parkActivities, petSpot, type MapLayout, type Rect, type ZoneKind } from './layout.ts';
import { parkTrees } from './parkTrees.ts';
import { christmasTreeReach, christmasTreeSpot, santaSpot } from './season.ts';
import { REACTION_MS, type Reaction } from './voteReactions.ts';

/** How wide a box is, bow aside, in layout units. */
export const PRESENT_SIZE = 3;
/** Space kept round a box, so its bow and its Open tag clear what is next to it. */
const MARGIN = 0.5;
const COLS = 14;
const ROWS = 7;
/** A room's name tab in its top left corner, in layout units (it has a fixed size on screen, so this is generous). */
const NAME_TAB = { w: 30, h: 5 };

/** Paper and ribbon, the same in both maps. */
export const PRESENT_COLOURS = [
  { paper: '#e5283b', ribbon: '#ffd23f' },
  { paper: '#2fa84f', ribbon: '#ffffff' },
  { paper: '#ffd23f', ribbon: '#e5283b' },
] as const;

/** A box on the map: `x` is its middle and `y` its foot, in layout units. */
export interface PresentSpot {
  id: string;
  x: number;
  y: number;
}

/** A stable number from a text (FNV-1a, mixed so that similar texts end up far apart). */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function presentColours(id: string): (typeof PRESENT_COLOURS)[number] {
  return PRESENT_COLOURS[hash(id) % PRESENT_COLOURS.length]!;
}

// The big furniture of the Christmas look (FESTIVE_DECOR in map/decor.tsx), as shares of the room.
const FURNITURE: Partial<Record<ZoneKind, Rect[]>> = {
  office: [{ x: 0, y: 0.5, w: 0.3, h: 0.5 }, { x: 0.8, y: 0, w: 0.2, h: 0.4 }],
  wfh: [{ x: 0.7, y: 0, w: 0.3, h: 0.45 }, { x: 0, y: 0.65, w: 0.15, h: 0.35 }],
  off: [{ x: 0.05, y: 0.2, w: 0.2, h: 0.5 }, { x: 0.32, y: 0.5, w: 0.16, h: 0.5 }],
};

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** What a box standing at (x, y) covers. */
const footprint = (x: number, y: number): Rect => ({
  x: x - PRESENT_SIZE / 2 - MARGIN,
  y: y - PRESENT_SIZE - MARGIN,
  w: PRESENT_SIZE + MARGIN * 2,
  h: PRESENT_SIZE + MARGIN * 2,
});

/**
 * Where each box lies. Never on people, their names or
 * things to click. A box moves only when somebody needs its spot. When the map is too full for
 * that, boxes go where they are least in people's way, so there is always one to open.
 */
export function presentSpots(layout: MapLayout, places: Place[], boxes: readonly string[]): PresentSpot[] {
  if (!boxes.length) return [];
  const things: Rect[] = [];
  const floors: { id: string; area: Rect }[] = [];
  for (const zone of layout.zones) {
    // Cars drive on the street, and the Recent updates card floats over the lobby.
    if (zone.kind === 'street' || zone.kind === 'lobby') continue;
    // Up to the back wall: beside the name tab there is often room when people fill the floor.
    floors.push({ id: zone.id, area: { x: zone.x + 0.5, y: zone.y + 0.5, w: zone.w - 1, h: zone.h - 1 } });
    things.push({ x: zone.x, y: zone.y, w: Math.min(NAME_TAB.w, zone.w * 0.75), h: NAME_TAB.h });
    for (const f of FURNITURE[zone.kind] ?? []) things.push({ x: zone.x + f.x * zone.w, y: zone.y + f.y * zone.h, w: f.w * zone.w, h: f.h * zone.h });
  }
  const cat = petSpot(layout, places);
  if (cat) things.push({ x: cat.x - cat.size / 2, y: cat.y - cat.size, w: cat.size, h: cat.size });
  const activities = parkActivities(layout);
  if (layout.park && activities) {
    floors.push({ id: 'park', area: layout.park });
    // Nor behind them, where the 3D map's camera couldn't see a box.
    const inFrontOnly = (x: number, w: number, bottom: number) => things.push({ x, y: layout.park!.y, w, h: bottom - layout.park!.y });
    for (const a of Object.values(activities)) inFrontOnly(a.x, a.w, a.y + a.h);
    for (const pine of parkTrees(layout.park, { festive: true })) inFrontOnly(pine.x - pine.size / 2, pine.size, pine.y + pine.size / 4);
    const tree = christmasTreeSpot(layout);
    if (tree) {
      const santa = santaSpot(tree);
      inFrontOnly(tree.x - christmasTreeReach(tree), christmasTreeReach(tree) * 2, tree.y);
      things.push({ x: santa.x - santa.size / 2, y: santa.y - santa.size * 1.4, w: santa.size, h: santa.size * 1.4 });
    }
  }
  // A person with their name is a little wider than their seat.
  const people = [...layout.seats.values()].map((s): Rect => ({ x: s.x - s.cell * 0.62, y: s.y - s.cell / 2, w: s.cell * 1.24, h: s.cell }));

  // Every spot a box could stand on, by a name that stays the same when its room changes size.
  const spots = floors.flatMap(({ id, area }) => Array.from({ length: COLS * ROWS }, (_, i) => {
    const inset = PRESENT_SIZE / 2 + MARGIN;
    const x = area.x + inset + ((i % COLS) / (COLS - 1)) * Math.max(0, area.w - inset * 2);
    const top = PRESENT_SIZE + MARGIN;
    const y = area.y + top + (Math.floor(i / COLS) / (ROWS - 1)) * Math.max(0, area.h - top - MARGIN);
    return { name: `${id}:${i}`, x, y, box: footprint(x, y) };
  })).filter((spot) => !things.some((thing) => overlaps(thing, spot.box)));
  const free = spots.filter((spot) => !people.some((person) => overlaps(person, spot.box)));
  const crowding = (spot: { x: number; y: number }) =>
    Math.max(0, ...[...layout.seats.values()].map((s) => s.cell / Math.max(0.1, Math.hypot(s.x - spot.x, s.y - PRESENT_SIZE / 2 - spot.y))));

  const taken: PresentSpot[] = [];
  const clear = (spot: { box: Rect }) => !taken.some((t) => overlaps(footprint(t.x, t.y), spot.box));
  // Oldest first, so a box that has just dropped never pushes one that is already there.
  for (const id of boxes) {
    // Each box ranks every spot its own way and takes its favourite that is free.
    let best: (typeof spots)[number] | null = null;
    let bestRank = -1;
    for (const spot of free) {
      const rank = hash(`${id} ${spot.name}`);
      if (rank > bestRank && clear(spot)) [best, bestRank] = [spot, rank];
    }
    best ??= spots.filter(clear).sort((a, b) => crowding(a) - crowding(b))[0] ?? null;
    if (best) taken.push({ id, x: best.x, y: best.y });
  }
  return taken;
}

/** Confetti over each person who opened a present between two looks at the presents. */
export function presentReactions(prev: PresentView | null, next: PresentView): Reaction[] {
  // A map that has just opened, or a Christmas that has just started, has no news.
  if (!prev?.open) return [];
  return next.opened.filter((name) => !prev.opened.includes(name)).map((username) => ({ username, kind: 'confetti', ms: REACTION_MS.confetti }));
}
