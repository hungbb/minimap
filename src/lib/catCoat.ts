// The 3D office cat's coat: which colour the fur is at each point of each part, how long it is
// there, how a kitten, a cat and a big cat differ, and how finely to draw the fur from far away.
import { CAT } from './petLook.ts';
import type { PetStage } from '../../shared/pet.ts';

export type RGB = [number, number, number];
export type CoatPart = 'head' | 'ear' | 'body' | 'ruff' | 'haunch' | 'leg' | 'tail';

const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const FUR = rgb(CAT.fur);
const STRIPE = rgb('#cf6a2c');
const CREAM = rgb('#fff3e2');
const BLUSH = rgb('#ff9f94');

export interface CatShape { head: number; eyes: number; body: number; legs: number; tail: number; plump: number; cheeks: number; fluff: number; smooth: number }
/** Kittens are mostly head and eyes; big cats are rounder with a sleek coat, never shaggier. */
export const CAT_SHAPE: Record<PetStage, CatShape> = {
  kitten: { head: 1.12, eyes: 1.16, body: 0.86, legs: 0.86, tail: 0.78, plump: 1, cheeks: 1, fluff: 0.9, smooth: 0 },
  cat: { head: 1, eyes: 1, body: 1, legs: 1, tail: 1, plump: 1, cheeks: 1, fluff: 1, smooth: 0 },
  bigcat: { head: 1.03, eyes: 1.02, body: 1.05, legs: 1, tail: 1.25, plump: 1.12, cheeks: 1.07, fluff: 1, smooth: 0.7 },
};

const step = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 1 on the middle of a line, 0 beyond its half width. */
const line = (distance: number, half: number) => 1 - step(half * 0.55, half, Math.abs(distance));

/**
 * How many layers of fur to draw for a cat this many pixels wide on screen. From far away there
 * are none, as strands would only shimmer. `now` is the last answer: the fur comes a little later
 * than it goes, so it doesn't flicker on and off at the edge.
 */
export function furLayersFor(pixels: number, now: number): number {
  if (pixels < (now ? 40 : 48)) return 0;
  return pixels < (now > 8 ? 130 : 150) ? 8 : 14;
}

/** The chest fur lies in short, staggered tufts, like soft scales. 0 where a tuft starts, 1 at its puffed lower edge. */
export function chestLayer(x: number, y: number): number {
  const wide = 0.2;
  const tall = 0.15;
  // Tufts hang lowest in their middle, and each row sits between the tufts of the row above.
  let best = 0;
  const row = Math.floor((0.4 - y) / tall);
  for (const r of [row - 1, row]) {
    const across = x / wide + (r % 2 ? 0.5 : 0);
    const middle = (across - Math.round(across)) * 2;
    const down = (0.4 - y) / tall - r;
    const length = 1.55 - 0.75 * middle * middle;
    if (down < 0 || down > length) continue;
    // The upper row lies on top of the one below it.
    best = step(0, length * 0.8, down) * (1 - step(length * 0.86, length, down));
    break;
  }
  return best;
}

/** Colour and fur length (in model units) at a point. Coordinates are the part's own. */
export function coatAt(part: CoatPart, x: number, y: number, z: number, index = 0): { color: RGB; length: number; thick?: number } {
  const side = Math.abs(x);
  if (part === 'head') {
    // The head is about 0.82 wide, 0.68 high and 0.66 deep, face towards +z.
    let color = FUR;
    const top = step(0.22, 0.34, y);
    // The tabby "M": a middle line and two that lean out, running over the crown.
    const m = Math.max(line(side, 0.06), line(side - 0.17 - (0.6 - y) * 0.12, 0.055), line(side - 0.36 - (0.6 - y) * 0.2, 0.05) * step(0.3, 0.4, y));
    color = mix(color, STRIPE, m * top * step(-0.5, -0.3, z));
    // Two whisker stripes on each cheek.
    const cheek = step(0.56, 0.66, side) * step(-0.35, -0.2, z);
    color = mix(color, STRIPE, cheek * Math.max(line(y - 0.03 - (side - 0.7) * 0.3, 0.05), line(y + 0.17, 0.05)));
    const muzzle = Math.hypot(x / 0.44, (y + 0.36) / 0.32);
    color = mix(color, CREAM, (1 - step(0.8, 1.12, muzzle)) * step(0.05, 0.25, z));
    color = mix(color, CREAM, (1 - step(0.035, 0.09, side)) * step(-0.2, 0, y) * (1 - step(0.05, 0.2, y)) * step(0.3, 0.5, z));
    const blush = Math.hypot((side - 0.52) / 0.15, (y + 0.2) / 0.09);
    color = mix(color, BLUSH, (1 - step(0.3, 1.1, blush)) * step(0.1, 0.3, z) * 0.75);
    // Very short round the eyes and mouth, so the face stays clear, and long on the cheeks.
    const face = 1 - step(0.75, 1.25, Math.hypot(x / 0.5, (y + 0.08) / 0.34));
    const long = 0.085 + 0.1 * step(0.5, 0.78, side) * step(0.3, -0.1, y);
    // Short under the chin too, so nothing hangs there like a beard.
    const chin = (1 - step(0.3, 0.5, side)) * step(-0.25, -0.35, y);
    const short = Math.max(face * step(0.1, 0.3, z), chin * step(0, 0.2, z));
    return { color, length: long + (0.018 - long) * short };
  }
  if (part === 'ear') return { color: mix(FUR, STRIPE, step(0.1, 0.42, y) * 0.8), length: 0.05 };
  if (part === 'ruff') {
    const layer = chestLayer(x, y);
    return { color: mix(rgb('#fbe6cf'), CREAM, step(0, 0.5, layer)), length: 0.05 + 0.025 * layer, thick: 1 };
  }
  if (part === 'haunch') {
    const band = Math.max(line(y - 0.16 + z * 0.3, 0.05), line(y + 0.03 + z * 0.3, 0.05));
    return { color: mix(FUR, STRIPE, band * step(0.12, 0.22, side)), length: 0.09 };
  }
  if (part === 'leg') {
    // From the hip at 0 down to the paw. White socks.
    const band = Math.max(line(y + 0.13, 0.04), line(y + 0.27, 0.04));
    return { color: mix(mix(FUR, STRIPE, band * 0.85), CREAM, step(-0.33, -0.41, y)), length: y < -0.42 ? 0.035 : 0.06 };
  }
  if (part === 'tail') {
    const color = index >= 6 ? STRIPE : mix(FUR, STRIPE, line(y - 0.13, 0.085));
    return { color, length: 0.12 };
  }
  // The body stands on its end: neck at the top, back towards -z.
  let color = FUR;
  const wave = Math.abs(((((y + side * 0.16) / 0.27) % 1) + 1.5) % 1 - 0.5) * 0.27;
  color = mix(color, STRIPE, line(wave, 0.065) * step(0.32, 0.12, z) * step(0.7, 0.55, y));
  color = mix(color, STRIPE, line(x, 0.09) * step(-0.1, -0.3, z));
  // The tummy is as short and thick as the chest.
  const tummy = step(0.46, 0.3, side) * step(0.2, 0.36, z);
  return { color: mix(color, CREAM, tummy), length: 0.11 - 0.045 * tummy, thick: tummy };
}
