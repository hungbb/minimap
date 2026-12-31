// The New Year fireworks as plain numbers: rockets, bursts, and how fast they come. It knows
// nothing of the canvas, so it can be tested; NewYearShow.tsx draws it over either map. Unlike
// Tết's quiet looping show (tetTown.ts), this one is random and as big as the night deserves.
// Positions are in a frame 1000 wide and as tall as the map needs.

const TURN = Math.PI * 2;

export const FRAME_WIDTH = 1000;
/** The most sparks in the sky at once, so a slow computer keeps up. */
export const MAX_SPARKS = 2600;

const GOLD = ['#ffd45e', '#fff1c4', '#ffb52e', '#e9ecff'] as const;
const NEON = ['#ff3d81', '#28e0ff', '#ffe14a', '#8dff5a', '#b06bff', '#ff7a2f'] as const;
/** Deep colours that show up on a bright sky. */
const DAYTIME = ['#e3175f', '#0a7be0', '#f08a00', '#7a2fd6', '#0a9f5b'] as const;

/** `dot`: a glowing spark. `paper`: a tumbling piece of confetti. `smoke` and `flash`: soft clouds. */
export type SparkKind = 'dot' | 'paper' | 'smoke' | 'flash';

export interface Spark {
  kind: SparkKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Pulled down this much each second. */
  fall: number;
  age: number;
  life: number;
  size: number;
  colour: string;
  /** For pictures drawn in sparks: where this one holds, relative to where the burst opened. */
  hold?: { fromX: number; fromY: number; x: number; y: number };
}

export interface Rocket {
  fromX: number;
  x: number;
  /** Where it bursts. */
  y: number;
  age: number;
  size: number;
  /** The burst writes the year. */
  year: boolean;
}

export type ShowSound = 'launch' | 'boom' | 'big-boom' | 'crackle';

export interface Fireworks {
  sparks: Spark[];
  rockets: Rocket[];
  /** Seconds the show has run. */
  time: number;
  nextLaunch: number;
  nextYear: number;
  /** What to play for the last step. */
  sounds: ShowSound[];
}

/** Seconds from launch to burst. */
export const RISE_SECONDS = 0.95;

export function createFireworksShow(): Fireworks {
  return { sparks: [], rockets: [], time: 0, nextLaunch: 0, nextYear: 2.5, sounds: [] };
}

export interface ShowOptions {
  /** `full` or `waves` (shared/newYear.ts). Null launches nothing new, and what is up burns out. */
  power: 'full' | 'waves' | null;
  /** A bright sky: smoke and confetti in deep colours in place of glowing sparks. */
  daytime: boolean;
  /** The frame's height, for a map of any shape. */
  height: number;
  /** The dots that spell the year, from the middle of the word. */
  yearDots: readonly (readonly [number, number])[];
  random?: () => number;
}

/** Launches a second now: a steady barrage at full power, else 14 calm seconds and a 10-second rest. */
export function launchRate(power: ShowOptions['power'], time: number): number {
  if (!power) return 0;
  if (power === 'full') return 3.4;
  return time % 24 < 14 ? 0.8 : 0;
}

/** A heart, as dots round its middle. */
export function heartDots(): [number, number][] {
  return Array.from({ length: 64 }, (_, i) => {
    const t = (i / 64) * TURN;
    return [16 * Math.sin(t) ** 3 * 5.5, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 5.5];
  });
}

/** The office cat's face, as dots: a head, ears, eyes, a nose, a smile and whiskers. */
export function catDots(): [number, number][] {
  const dots: [number, number][] = [];
  for (let i = 0; i < 44; i++) dots.push([Math.cos((i / 44) * TURN) * 74, Math.sin((i / 44) * TURN) * 60 + 12]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) dots.push([side * (66 - i * 1.4), -22 - i * 7], [side * (55 - i * 3.6), -78 + i * 3.7]);
    for (let i = 0; i < 8; i++) dots.push([side * 29 + Math.cos((i / 8) * TURN) * 7, Math.sin((i / 8) * TURN) * 9 - 2]);
    for (let i = 0; i < 7; i++) dots.push([side * (4 + i * 2.5), 33 + Math.sin((i / 6) * Math.PI) * 8]);
    for (let i = 0; i < 5; i++) dots.push([side * (46 + i * 10), 20 + i], [side * (46 + i * 10), 32 + i * 4]);
  }
  dots.push([0, 23], [-3, 20], [3, 20]);
  return dots;
}

function pick<T>(list: readonly T[], random: () => number): T {
  return list[Math.floor(random() * list.length)]!;
}

/** Moves the show on by `dt` seconds. Changes `show` in place, as it runs every frame. */
export function stepShow(show: Fireworks, dt: number, options: ShowOptions): void {
  const { power, daytime, height, yearDots, random = Math.random } = options;
  const between = (from: number, to: number) => from + random() * (to - from);
  show.time += dt;
  show.sounds = [];

  const rate = launchRate(power, show.time);
  if (rate > 0 && show.time >= show.nextLaunch) {
    const volley = power === 'full' && random() < 0.3 ? 2 : 1;
    for (let i = 0; i < volley && show.sparks.length < MAX_SPARKS * 0.8; i++) {
      const x = between(80, FRAME_WIDTH - 80);
      show.rockets.push({ fromX: x + between(-40, 40), x, y: height * between(0.1, 0.48), age: 0, size: between(0.65, 1.15), year: false });
      show.sounds.push('launch');
    }
    show.nextLaunch = show.time + between(0.5, 1.5) / rate;
  }
  // The year, now and then at full power only, so it stays special.
  if (power === 'full' && show.time >= show.nextYear && yearDots.length) {
    show.rockets.push({ fromX: FRAME_WIDTH / 2, x: FRAME_WIDTH / 2, y: height * 0.32, age: 0, size: 1.2, year: true });
    show.nextYear = show.time + 16;
  }

  show.rockets = show.rockets.filter((rocket) => {
    rocket.age += dt;
    if (rocket.age < RISE_SECONDS) return true;
    burst(show, rocket, daytime, yearDots, random);
    return false;
  });

  const drag = 0.22 ** dt;
  show.sparks = show.sparks.filter((spark) => {
    spark.age += dt;
    const share = spark.age / spark.life;
    if (share >= 1) return false;
    if (spark.hold) {
      // Flies out to its place in the picture, holds, then sinks as it fades.
      const out = 1 - (1 - Math.min(1, spark.age / 0.6)) ** 3;
      spark.x = spark.hold.fromX + spark.hold.x * out;
      spark.y = spark.hold.fromY + spark.hold.y * out + share * share * 45;
      return true;
    }
    spark.vx *= drag;
    spark.vy = spark.vy * drag + spark.fall * dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    return true;
  });
  // Oldest first out, if a volley went over.
  if (show.sparks.length > MAX_SPARKS) show.sparks.splice(0, show.sparks.length - MAX_SPARKS);
}

function burst(show: Fireworks, rocket: Rocket, daytime: boolean, yearDots: ShowOptions['yearDots'], random: () => number): void {
  const between = (from: number, to: number) => from + random() * (to - from);
  const { x, y, size } = rocket;
  const roll = random();
  const picture = rocket.year ? yearDots : roll < 0.09 ? heartDots() : roll < 0.16 ? catDots() : null;
  if (picture) {
    const colour = rocket.year ? (daytime ? '#d3145a' : '#ffd84a') : roll < 0.09 ? (daytime ? '#e3175f' : '#ff4f95') : daytime ? '#f08a00' : '#ffa53d';
    for (const [dx, dy] of picture) {
      show.sparks.push({
        kind: 'dot', x, y, vx: 0, vy: 0, fall: 0, age: 0, life: (rocket.year ? 3.6 : 2.6) + between(-0.2, 0.3),
        size: daytime ? 4.2 : 3.2, colour, hold: { fromX: x, fromY: y, x: dx, y: dy },
      });
    }
    show.sounds.push(rocket.year ? 'big-boom' : 'boom');
  } else {
    const willow = roll < 0.45;
    const ring = !willow && roll < 0.56;
    const palette = daytime ? DAYTIME : random() < 0.45 ? GOLD : NEON;
    const main = pick(palette, random);
    const tips = pick(palette, random);
    const count = ring ? 52 : 110;
    for (let i = 0; i < count; i++) {
      const angle = random() * TURN;
      const reach = ring ? 1 : willow ? between(0.3, 1) : Math.sqrt(between(0.05, 1));
      const speed = 230 * size * reach * (willow ? 0.8 : 1);
      show.sparks.push({
        kind: daytime && i % 3 === 0 ? 'paper' : 'dot',
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * (ring ? 0.4 : 1) - 20,
        fall: willow ? 62 : 48,
        age: 0,
        life: willow ? between(2.4, 3.6) : between(1.2, 2.1),
        size: willow ? 2.3 : 3,
        colour: willow && !daytime ? '#ffcf55' : i % 3 ? main : tips,
      });
    }
    if (daytime) {
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * TURN;
        show.sparks.push({
          kind: 'smoke', x, y, vx: Math.cos(angle) * 110 * size, vy: Math.sin(angle) * 110 * size, fall: -6, age: 0,
          life: between(1.4, 2.2), size: between(26, 42) * size, colour: i % 2 ? main : tips,
        });
      }
    }
    show.sounds.push('boom');
    if (willow || random() < 0.3) show.sounds.push('crackle');
  }
  show.sparks.push({ kind: 'flash', x, y, vx: 0, vy: 0, fall: 0, age: 0, life: 0.35, size: 190 * size, colour: '#fff1c4' });
}

/** How strongly a spark shows, from 0 to 1. */
export function sparkAlpha(spark: Spark): number {
  const share = Math.min(1, spark.age / spark.life);
  if (spark.hold) return share < 0.55 ? 1 : (1 - share) / 0.45;
  return (1 - share) ** 1.1;
}
