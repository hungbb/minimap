// The New Year look's shared rules (lib/season.ts), for both maps: its colours, where the ball
// tower stands, the screen's party clock with its `?newyear=` preview, and where the presents fall.
import { newYearAt, partyYear, PRESENTS_MS } from '../../shared/newYear.ts';
import { christmasTreeSpot, type TreeSpot } from './season.ts';
import type { MapLayout } from './layout.ts';

export const NEW_YEAR_COLOURS = {
  gold: '#ffd45e',
  silver: '#e9ecff',
  pink: '#ff9cc2',
  sky: '#9fe7ff',
  tower: '#7d76c9',
  towerShade: '#5f58ab',
  ball: '#8fa6e8',
  sign: '#2a2657',
  signText: '#ffe27a',
} as const;

/** The fairy lights, in the order bulbs go along a string: warm gold, white and a little pink. */
export const NEW_YEAR_LIGHTS = ['#ffc83d', '#ffffff', '#ff8fbd', '#ffc83d', '#fff3c4'] as const;

/** A bunch of balloons, left to right; the middle one flies highest. */
export const BALLOONS = [NEW_YEAR_COLOURS.gold, NEW_YEAR_COLOURS.pink, NEW_YEAR_COLOURS.silver] as const;

/** The ball tower stands in the park's gap, where the big Christmas tree stood. */
export function towerSpot(layout: Pick<MapLayout, 'park'>): TreeSpot | null {
  return christmasTreeSpot(layout);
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

/** A new box starts to fall this often... */
export const BOX_EVERY_MS = 1700;
/** ...floats down for this long under its parachute... */
export const BOX_FALL_MS = 6500;
/** ...and stays on the ground this long, so it never covers anything for long. */
export const BOX_REST_MS = 8000;
const BOX_LIFE_MS = BOX_FALL_MS + BOX_REST_MS;

/** Wrapping paper and ribbon. */
export const BOX_COLOURS = [
  ['#ff5d8f', '#ffe27a'],
  ['#4fc3f7', '#ffffff'],
  ['#8dd96a', '#ff5d8f'],
  ['#b28cff', '#ffe27a'],
  ['#ffb03a', '#e2335f'],
] as const;

export interface FallingBox {
  id: number;
  /** Where it lands, as shares of the map: 0 is the left or the top edge. */
  x: number;
  y: number;
  colours: (typeof BOX_COLOURS)[number];
  /** How long ago it started to fall, in milliseconds. */
  age: number;
}

/** A fixed random share for a box, so every screen sees the same rain. */
function hash(id: number, salt: number): number {
  const x = Math.sin(id * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * The boxes in the air and on the ground at `now`. They land on the street or along the front of
 * the park, clear of the games' buttons. None fall once their 15 minutes are up.
 */
export function fallingBoxes(now: Date): FallingBox[] {
  const since = now.getTime() - newYearAt(partyYear(now));
  if (since < 0 || since >= PRESENTS_MS) return [];
  const newest = Math.floor(since / BOX_EVERY_MS);
  const oldest = Math.max(0, Math.floor((since - BOX_LIFE_MS) / BOX_EVERY_MS) + 1);
  return Array.from({ length: newest - oldest + 1 }, (_, i) => {
    const id = oldest + i;
    return {
      id,
      // Neighbours in time land far apart: steps of the golden ratio, with a little scatter.
      x: 0.07 + 0.86 * ((id * 0.618034 + hash(id, 1) * 0.12) % 1),
      y: hash(id, 2) < 0.5 ? 0.62 + hash(id, 3) * 0.07 : 0.965 + hash(id, 3) * 0.03,
      colours: BOX_COLOURS[Math.floor(hash(id, 4) * BOX_COLOURS.length)]!,
      age: since - id * BOX_EVERY_MS,
    };
  });
}

/** Time left, such as 59:07 or 0:09. */
export function countdownText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
