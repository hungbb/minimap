// The Tết town's shared rules (lib/season.ts), for both maps: the câu đối's words, the fireworks
// colours, the show they play over the town after dark (when each burst goes up, where, how high,
// in which colours) and how strongly they show for the light and the weather. The 2D art
// (TetTown2D.tsx) and the 3D models (tetTown3d.ts) both read these, so the maps agree.
import type { Ambience } from './ambience.ts';
import { TET_COLOURS, TET_LIGHT_COLOURS } from './tetLook.ts';

// ---- Câu đối -----------------------------------------------------------------------------------

/**
 * The parallel sentences on Main Office's back wall, one word under another, as calligraphers
 * hang them in chữ Quốc ngữ: the first line on the left, read first. "Peace, health and
 * prosperity" and "May everything go as you wish".
 */
export const CAU_DOI = {
  left: ['An', 'Khang', 'Thịnh', 'Vượng'],
  right: ['Vạn', 'Sự', 'Như', 'Ý'],
} as const;

/** The câu đối as one line of text, for anyone who can't see the art. */
export const CAU_DOI_TEXT = `${CAU_DOI.left.join(' ')}, ${CAU_DOI.right.join(' ')}`;

// ---- Fireworks ---------------------------------------------------------------------------------

/** Tết colours for the night sky: gold, the lanterns' red, and the lights' warm white. */
export const FIREWORK_COLOURS = {
  gold: TET_COLOURS.fireworkGold,
  red: TET_LIGHT_COLOURS[0],
  white: TET_LIGHT_COLOURS[1],
} as const;

export type FireworkColour = keyof typeof FIREWORK_COLOURS;

/**
 * `peony`: a round burst that fades where it opened. `willow`: a gold burst whose sparks droop
 * and linger, the slow one that closes each wave.
 */
export type FireworkKind = 'peony' | 'willow';

export interface Firework {
  /** Seconds into the show when it is launched. */
  at: number;
  /** Where it bursts across the town, 0 at the left edge, 1 at the right. Both maps use it. */
  x: number;
  /** How high it bursts, 0 low to 1 high, in each map's own sky. */
  height: number;
  /** Its size, about 1. */
  size: number;
  colour: FireworkColour;
  /** The colour its sparks turn as they fade, if any. */
  tips?: FireworkColour;
  kind: FireworkKind;
}

/** Seconds from launch to burst: a short trail up. */
export const FIREWORK_RISE_SECONDS = 1.1;

/** Seconds a burst takes to open and fade. */
export const FIREWORK_BURST_SECONDS: Record<FireworkKind, number> = { peony: 2.2, willow: 3.4 };

/** The show repeats every this many seconds. */
export const FIREWORK_LOOP_SECONDS = 40;

/**
 * The show: two gentle waves of five, then a quiet spell, so a screen that is always on never
 * gets busy. At most three bursts are in the sky at once. Lower bursts are the smaller ones,
 * further away. The x shares stay clear of the edges, so no burst is cut in half, and each
 * wave opens and ends right of Main Office, where the 3D sky has no labels in front.
 */
export const FIREWORK_SHOW: readonly Firework[] = [
  { at: 0, x: 0.64, height: 0.7, size: 1, colour: 'gold', kind: 'peony' },
  { at: 1.8, x: 0.36, height: 0.5, size: 0.85, colour: 'red', tips: 'gold', kind: 'peony' },
  { at: 3.2, x: 0.5, height: 0.95, size: 0.75, colour: 'white', kind: 'peony' },
  { at: 5.4, x: 0.8, height: 0.6, size: 1, colour: 'gold', kind: 'willow' },
  { at: 6.6, x: 0.24, height: 0.4, size: 0.8, colour: 'red', kind: 'peony' },
  { at: 15, x: 0.56, height: 0.85, size: 1.1, colour: 'red', tips: 'gold', kind: 'peony' },
  { at: 16.8, x: 0.3, height: 0.55, size: 0.85, colour: 'gold', kind: 'peony' },
  { at: 18.3, x: 0.44, height: 0.75, size: 0.9, colour: 'white', tips: 'red', kind: 'peony' },
  { at: 20.8, x: 0.72, height: 0.6, size: 1.15, colour: 'gold', kind: 'willow' },
  { at: 21.2, x: 0.86, height: 0.9, size: 0.7, colour: 'red', kind: 'peony' },
];

/** How long a firework is in the sky, from launch to its last spark. */
export function fireworkLife(firework: Firework): number {
  return FIREWORK_RISE_SECONDS + FIREWORK_BURST_SECONDS[firework.kind];
}

/**
 * Where a firework is at `time` seconds (any clock; the show loops): from 0 to 1 while it rises,
 * from 1 to 2 while it bursts and fades, or −1 while it is not in the sky. Allocates nothing, so
 * the 3D map can call it every frame.
 */
export function fireworkPhase(firework: Firework, time: number): number {
  const loop = FIREWORK_LOOP_SECONDS;
  const t = (((time - firework.at) % loop) + loop) % loop;
  if (t < FIREWORK_RISE_SECONDS) return t / FIREWORK_RISE_SECONDS;
  const burst = FIREWORK_BURST_SECONDS[firework.kind];
  if (t < FIREWORK_RISE_SECONDS + burst) return 1 + (t - FIREWORK_RISE_SECONDS) / burst;
  return -1;
}

/** 0 below `from`, 1 above `to`, smooth between. */
function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * How strongly the fireworks show, from 0 (not at all) to 1: only once it is properly dark, about
 * 10 to 15 minutes after sunset (so none at `?time=dusk`, which is sunset itself), and back off
 * the same way before dawn. Not in a thunderstorm; dimmer through rain, snow and fog. It goes by
 * daylight, not the lamps, because storm clouds turn the lamps on by day.
 */
export function fireworksLevel(look: Pick<Ambience, 'daylight' | 'weather'>): number {
  const { weather } = look;
  if (weather.storm) return 0;
  const dark = smoothstep(0.6, 0.85, 1 - look.daylight);
  const wet = weather.precipitation === 'none' ? 1 : 1 - 0.5 * weather.intensity;
  return dark * wet * (1 - 0.6 * weather.fog);
}
