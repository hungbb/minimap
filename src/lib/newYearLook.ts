// The New Year look's shared rules (lib/season.ts), for both maps: its colours, where the clock
// tower stands and what it shows, the screen's party clock with its `?newyear=` preview, and where the presents fall.
import { newYearAt, partyYear, PRESENTS_MS } from '../../shared/newYear.ts';
import { christmasTreeSpot, type TreeSpot } from './season.ts';
import { parkActivities, petSpot, type MapLayout, type Rect, type Zone } from './layout.ts';
import { parkTrees } from './parkTrees.ts';
import { personBox } from './tetLook.ts';
import type { Place } from '../../shared/types.ts';

export const NEW_YEAR_COLOURS = {
  gold: '#ffd45e',
  silver: '#e9ecff',
  pink: '#ff9cc2',
  sky: '#9fe7ff',
  tower: '#7d76c9',
  towerShade: '#5f58ab',
  roof: '#ff8fb3',
  face: '#fff8dc',
  sign: '#2a2657',
  signText: '#ffe27a',
} as const;

/** The fairy lights, in the order bulbs go along a string: warm gold, white and a little pink. */
export const NEW_YEAR_LIGHTS = ['#ffc83d', '#ffffff', '#ff8fbd', '#ffc83d', '#fff3c4'] as const;

/** A bunch of balloons, left to right; the middle one flies highest. */
export const BALLOONS = [NEW_YEAR_COLOURS.gold, NEW_YEAR_COLOURS.pink, NEW_YEAR_COLOURS.silver] as const;

/** The clock tower stands in the park's gap, where the big Christmas tree stood. */
export function towerSpot(layout: Pick<MapLayout, 'park'>): TreeSpot | null {
  return christmasTreeSpot(layout);
}

/** Where the tower's hands point, in degrees from 12: the time in Vietnam, whatever the screen's own clock says. */
export function clockHands(at: Date): { hour: number; minute: number; second: number } {
  // Vietnam is seven hours ahead all year. The dial shows half a day.
  const seconds = Math.floor(at.getTime() / 1000 + 7 * 3600) % 43_200;
  return { hour: seconds / 120, minute: (seconds % 3600) / 10, second: (seconds % 60) * 6 };
}

// ---- The party's clock -------------------------------------------------------------------------

let offset = 0;
let previewing = false;

/** The time the party goes by: the server's clock, or a `?newyear=` preview's. */
export function partyNow(): Date {
  return new Date(Date.now() + offset);
}

/** Whether this screen only previews the party, so its presents give no points. */
export function isPartyPreview(): boolean {
  return previewing;
}

/** Takes the server's time, unless a preview is on. Small differences are only the trip here. */
export function setServerTime(server: string): void {
  const difference = Date.parse(server) - Date.now();
  if (!previewing && Number.isFinite(difference)) offset = Math.abs(difference) > 1500 ? difference : 0;
}

/**
 * The moment a `?newyear=` preview starts from, in milliseconds: a time on Vietnam's clock, HH:MM
 * or HH:MM:SS. From 23:00 it is New Year's Eve, before that the first of January. Null for
 * anything else.
 */
export function previewStart(value: string | null, now: Date): number | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value ?? '');
  if (!match) return null;
  const [hours, minutes, seconds] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  const since = ((hours * 60 + minutes) * 60 + seconds) * 1000;
  return newYearAt(partyYear(now)) + since - (hours === 23 ? 86_400_000 : 0);
}

/** Starts a preview from the page's address, if it asks for one. Called once, when the page loads. */
export function startPartyPreview(search: string): void {
  const now = new Date();
  const start = previewStart(new URLSearchParams(search).get('newyear'), now);
  if (start === null) return;
  previewing = true;
  offset = start - now.getTime();
}

// ---- The presents ------------------------------------------------------------------------------

/** A box floats down for this long under its parachute, bounce included. */
export const BOX_FALL_MS = 6500;
/** It fades away over this long, just before another box starts to fall on its spot. */
export const BOX_LEAVE_MS = 600;
/** How often a new box starts to fall. Slower when there are few spots, so each still lies a while. */
const BOX_EVERY_MS = 2000;
const SHORTEST_LIFE_MS = 20_000;
/** Enough for everyone to spot one, without filling the rooms. */
const MAX_SPOTS = 16;

/** Wrapping paper and ribbon. */
export const BOX_COLOURS = [
  ['#ff5d8f', '#ffe27a'],
  ['#4fc3f7', '#ffffff'],
  ['#8dd96a', '#ff5d8f'],
  ['#b28cff', '#ffe27a'],
  ['#ffb03a', '#e2335f'],
] as const;

/** A free place on the ground, in layout units: `x` is the box's middle and `y` its foot. */
export interface PresentSpot {
  x: number;
  y: number;
  /** The width of the box's drawing; the box itself is about two thirds of it. */
  size: number;
  /** On the park's grass, which is lower than a room's floor in 3D. */
  inPark: boolean;
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** What stands in a room at New Year, so a box doesn't land on it (NEW_YEAR_DECOR in decor.tsx, and the 3D rooms). */
function furniture(z: Zone): Rect[] {
  const part = (x: number, y: number, w: number, h: number): Rect => ({ x: z.x + z.w * x, y: z.y + z.h * y, w: z.w * w, h: z.h * h });
  if (z.kind === 'office') {
    const w = Math.max(5, z.w * 0.13);
    return [{ x: z.x, y: z.y + z.h - w * 1.3, w, h: w * 1.3 }, part(0.78, 0, 0.22, 0.24), { x: z.x + z.w - w, y: z.y + z.h - w, w, h: w }];
  }
  if (z.kind === 'wfh') return [{ x: z.x + z.w - Math.max(13, z.w * 0.3), y: z.y, w: Math.max(13, z.w * 0.3), h: Math.max(11, z.h * 0.35) }, part(0, 0.72, 0.16, 0.28)];
  // The sea, and the parasol: on the left in 2D, by the water in 3D.
  if (z.kind === 'off') return [part(0.5, 0, 0.5, 1), part(0, 0, 0.26, 0.62)];
  return [];
}

/**
 * Where the presents can land: open ground in the rooms and the park, clear of people, room names,
 * furniture and the games. Never the street, where the cars are. Neighbours in the list are far
 * apart. `pxPerUnit` is the 2D map's scale (3D asks what 2D would do at the same size).
 */
export function presentSpots(layout: MapLayout, places: Place[], pxPerUnit: number): PresentSpot[] {
  if (!(pxPerUnit > 0)) return [];
  const size = Math.max(5.2, 40 / pxPerUnit);
  const activities = parkActivities(layout);
  const tower = towerSpot(layout);
  const cat = petSpot(layout, places);
  const people = [...layout.seats.values()].map((seat) => personBox(seat, pxPerUnit));
  const taken: Rect[] = [
    ...people,
    ...layout.zones.flatMap(furniture),
    ...(activities ? Object.values(activities) : []),
    ...(tower ? [{ x: tower.x - tower.w / 2, y: tower.y - tower.h, w: tower.w, h: tower.h }] : []),
    ...(layout.park ? parkTrees(layout.park, { tower: true }).map((t) => ({ x: t.x - t.size / 2, y: t.y - t.size * 1.3, w: t.size, h: t.size * 1.3 })) : []),
    ...(cat ? [{ x: cat.x - cat.size / 2, y: cat.y - cat.size, w: cat.size, h: cat.size }] : []),
  ];
  // The box and its bow, with a little air round them.
  const w = size * 0.72;
  const h = size * 0.68;
  const grounds = [
    // Below the room's name, which is about 40 pixels tall.
    ...layout.zones.filter((z) => z.kind !== 'street').map((z) => ({ x: z.x + 1, y: z.y + 42 / pxPerUnit, w: z.w - 2, h: z.h - 42 / pxPerUnit - 1, inPark: false })),
    ...(layout.park ? [{ x: layout.park.x + 1, y: layout.park.y + 1, w: layout.park.w - 2, h: layout.park.h - 1.6, inPark: true }] : []),
  ];
  const free: PresentSpot[] = [];
  for (const ground of grounds) {
    // From the front edge back, where a box is easiest to see.
    for (let y = ground.y + ground.h; y - h >= ground.y; y -= 0.5) {
      for (let x = ground.x + w / 2; x + w / 2 <= ground.x + ground.w; x += 0.5) {
        const box = { x: x - w / 2, y: y - h, w, h };
        if (!taken.some((other) => overlaps(box, other))) free.push({ x, y, size, inPark: ground.inPark });
      }
    }
  }
  // Each next spot is the free one farthest from those already chosen.
  const chosen: PresentSpot[] = [];
  const room = free.map(() => Infinity);
  for (let next = 0; chosen.length < MAX_SPOTS && free.length && room[next]! >= size * 1.3;) {
    const spot = free[next]!;
    chosen.push(spot);
    free.forEach((other, i) => { room[i] = Math.min(room[i]!, Math.hypot(other.x - spot.x, other.y - spot.y)); });
    next = room.reduce((best, distance, i) => (distance > room[best]! ? i : best), 0);
  }
  return chosen;
}

export interface FallingBox {
  id: number;
  spot: PresentSpot;
  colours: (typeof BOX_COLOURS)[number];
  /** How long ago it started to fall, and how long after that it is gone, in milliseconds. */
  age: number;
  life: number;
}

/**
 * The boxes in the air and on the ground at `now`. Each spot gets a new box as the one before is
 * gone. None are left once their 15 minutes are up.
 */
export function fallingBoxes(now: Date, spots: readonly PresentSpot[]): FallingBox[] {
  const since = now.getTime() - newYearAt(partyYear(now));
  if (since < 0 || since >= PRESENTS_MS || !spots.length) return [];
  const every = Math.max(BOX_EVERY_MS, SHORTEST_LIFE_MS / spots.length);
  const life = every * spots.length;
  const newest = Math.floor(since / every);
  const oldest = Math.max(0, newest - spots.length + 1);
  return Array.from({ length: newest - oldest + 1 }, (_, i) => {
    const id = oldest + i;
    return { id, spot: spots[id % spots.length]!, colours: BOX_COLOURS[(id * 7 + Math.floor(id / 5)) % BOX_COLOURS.length]!, age: since - id * every, life };
  });
}

/** Time left, such as 59:07 or 0:09. */
export function countdownText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
