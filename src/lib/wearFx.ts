// How the moving effects around a 3D character behave: where each particle of an aura (flames,
// sparkles, bubbles) is at a moment, and where a special skin glints. Every particle follows a
// fixed path that repeats, worked out from its number and the time alone, so nothing is stored
// between frames and a still frame (for reduced motion) is just one moment. Nothing here touches
// three.js, so it can be tested on its own.
import { BODY_CENTER_Y, BODY_RADIUS, BODY_SCALE_Y, BODY_SCALE_Z } from './drawing.ts';

export type AuraKind = 'sparkle' | 'bubbles' | 'flame';
export type GlintKind = 'galaxy' | 'gold';

/** One particle at one moment, in the character's own space (standing on y = 0, facing +z). */
export interface Particle {
  x: number;
  y: number;
  z: number;
  /** How wide it is drawn, in the map's units. */
  size: number;
  /** 0 (unseen) to 1. */
  alpha: number;
  /** 0 to 1 along the effect's colors: a flame's hot core to its red tip, or gold to pale for sparkles. */
  tone: number;
}

export const AURA_COUNT: Record<AuraKind, number> = { sparkle: 16, bubbles: 12, flame: 72 };
export const GLINT_COUNT: Record<GlintKind, number> = { galaxy: 22, gold: 8 };

export function isAura(kind: string | null): kind is AuraKind {
  return kind === 'sparkle' || kind === 'bubbles' || kind === 'flame';
}

export function isGlint(kind: string | null): kind is GlintKind {
  return kind === 'galaxy' || kind === 'gold';
}

/** A fixed number from 0 to 1 for particle `i`: the same every time, and different for each `n`. */
function fixed(i: number, n: number): number {
  const value = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

const TURN = Math.PI * 2;

/** Writes where particle `i` of an aura is at `time` (seconds) into `out`. */
export function auraParticle(kind: AuraKind, i: number, time: number, out: Particle): Particle {
  if (kind === 'sparkle') {
    // Stars that circle the character, drift up and twinkle.
    const angle = fixed(i, 1) * TURN + time * (0.25 + fixed(i, 2) * 0.35);
    const reach = 1.65 + fixed(i, 3) * 0.55;
    const life = (fixed(i, 4) + time * 0.07) % 1;
    const twinkle = Math.max(0, Math.sin(time * 3.2 + fixed(i, 5) * TURN)) ** 2;
    out.x = Math.cos(angle) * reach;
    out.y = 0.3 + life * 3.2;
    out.z = Math.sin(angle) * reach;
    out.size = (0.35 + fixed(i, 6) * 0.4) * (0.35 + twinkle * 0.9);
    out.alpha = (0.25 + 0.75 * twinkle) * Math.sqrt(Math.sin(life * Math.PI));
    out.tone = i % 3 ? 0 : 1;
  } else if (kind === 'bubbles') {
    // Bubbles that rise with a wobble, swell and pop near the top.
    const angle = fixed(i, 1) * TURN;
    const reach = 1.5 + fixed(i, 2) * 0.6;
    const wobble = fixed(i, 3) * TURN;
    const life = (time / (3 + fixed(i, 4) * 2.5) + fixed(i, 5)) % 1;
    const pop = life > 0.92 ? (life - 0.92) / 0.08 : 0;
    out.x = Math.cos(angle) * reach + Math.sin(time * 1.7 + wobble) * 0.14;
    out.y = 0.15 + life * 3.5;
    out.z = Math.sin(angle) * reach + Math.cos(time * 1.3 + wobble) * 0.1;
    out.size = (0.22 + fixed(i, 6) * 0.3) * (0.6 + life * 0.5) * (1 + pop * 0.7);
    out.alpha = Math.min(1, life * 8) * (1 - pop);
    out.tone = 0;
  } else {
    // Flames born in a ring round the feet, which rise, lean in, shrink and cool. Most are behind
    // the character and tall; every seventh is a low one in front, so the face stays in sight.
    const front = i % 7 === 0;
    const angle = front ? Math.PI + 0.5 + fixed(i, 1) * 2.1 : -0.2 + fixed(i, 1) * 3.54;
    const life = (time / (0.9 + fixed(i, 2) * 0.8) + fixed(i, 3)) % 1;
    const reach = (front ? 1.5 + fixed(i, 4) * 0.2 : 1.2 + fixed(i, 4) * 0.4) * (1 - life * 0.5);
    const height = front ? 0.45 + fixed(i, 5) * 0.3 : 2.2 + fixed(i, 5) * 1.6;
    out.x = Math.cos(angle) * reach + Math.sin(time * 5 + fixed(i, 6) * TURN) * 0.1 * life;
    out.y = 0.1 + life * height;
    out.z = -Math.sin(angle) * reach;
    out.size = (front ? 0.55 : 1.45) * (1 - life * 0.7) * Math.min(1, 0.35 + life * 4);
    out.alpha = Math.sin(Math.min(1, life * 1.1) * Math.PI) ** 0.8;
    out.tone = life;
  }
  return out;
}

/** Writes where glint `i` on a special skin is at `time` into `out`: a fixed spot on the body that lights up now and then. */
export function skinGlint(kind: GlintKind, i: number, time: number, out: Particle): Particle {
  const gold = kind === 'gold';
  const up = fixed(i, 7) * 2 - 1;
  const angle = fixed(i, 8) * TURN;
  const flat = Math.sqrt(1 - up * up);
  // Galaxy stars twinkle gently; gold flashes brightly but rarely.
  const glow = Math.max(0, Math.sin(time * (gold ? 1.1 + fixed(i, 9) : 1.5 + fixed(i, 9) * 2.5) + fixed(i, 10) * TURN)) ** (gold ? 14 : 3);
  out.x = Math.cos(angle) * flat * BODY_RADIUS * 1.04;
  out.y = BODY_CENTER_Y + up * BODY_RADIUS * BODY_SCALE_Y * 1.04;
  out.z = Math.sin(angle) * flat * BODY_RADIUS * BODY_SCALE_Z * 1.04;
  out.size = (gold ? 0.5 : 0.14 + fixed(i, 11) * 0.16) * (0.4 + glow);
  out.alpha = glow;
  out.tone = gold ? 1 : 0;
  return out;
}

/** How fast a special skin's picture slides round the body, in turns a second. */
export const SKIN_DRIFT: Record<string, number> = { galaxy: 0.018, gold: 0.16 };
