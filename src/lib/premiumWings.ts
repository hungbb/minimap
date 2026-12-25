// How the premium wings beat, and where the star dust and pollen they shed is at a moment. Like
// lib/wearFx.ts: each particle follows a fixed path that repeats, so nothing is stored.
import type { Particle } from './wearFx.ts';

export type PremiumWings = 'angelpremium' | 'butterflypremium';

export function isPremiumWings(kind: string | null): kind is PremiumWings {
  return kind === 'angelpremium' || kind === 'butterflypremium';
}

export const DUST_COUNT: Record<PremiumWings, number> = { angelpremium: 84, butterflypremium: 90 };
/** Star dust particles from this number on stay on the feathers and glint there. */
const SHED = 58;
/** Where the wings join the back. */
export const HINGE = { x: 0.42, y: 1.45, z: -0.95 };

const TURN = Math.PI * 2;

function fixed(i: number, n: number): number {
  const value = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** How far the wings are swung back (`swing`) and lifted (`lift`) at `time`, in radians. */
export function wingBeat(kind: PremiumWings, time: number): { swing: number; lift: number } {
  if (kind === 'angelpremium') return { swing: 0.32 + 0.2 * Math.sin(time * 2.2), lift: 0.07 * Math.sin(time * 2.2 + 0.9) };
  // Flutters, then holds the wings open for a moment.
  const busy = 0.45 + 0.55 * Math.sin(time * 1.1) ** 2;
  return { swing: 0.18 + 0.62 * busy * (0.5 + 0.5 * Math.sin(time * 7)), lift: 0.04 * Math.sin(time * 7 + 0.6) };
}

/** A point on a wing, moved with the wing's beat. */
function onWing(kind: PremiumWings, side: number, x: number, y: number, z: number, time: number, out: Particle) {
  const { swing, lift } = wingBeat(kind, time);
  const px = x * Math.cos(lift) - y * Math.sin(lift);
  const py = x * Math.sin(lift) + y * Math.cos(lift);
  out.x = side * (HINGE.x + px * Math.cos(swing) + z * Math.sin(swing));
  out.y = HINGE.y + py;
  out.z = HINGE.z - px * Math.sin(swing) + z * Math.cos(swing);
}

/** Writes where particle `i` shed by the wings is at `time` (seconds) into `out`. */
export function wingDust(kind: PremiumWings, i: number, time: number, out: Particle): Particle {
  const side = i % 2 ? 1 : -1;
  if (kind === 'angelpremium') {
    const along = fixed(i, 1);
    if (i >= SHED) {
      // Glints that light up on the feathers, on both faces of the wing.
      const angle = -1.1 + along * 1.7;
      const reach = 0.5 + fixed(i, 2) * 1.1;
      onWing(kind, side, 0.3 + Math.cos(angle) * reach, 0.45 + Math.sin(angle) * reach, i % 4 < 2 ? 0.2 : -0.2, time, out);
      const glow = Math.max(0, Math.sin(time * (1.6 + fixed(i, 3) * 1.6) + fixed(i, 4) * TURN)) ** 5;
      out.size = 0.2 + glow * 0.5;
      out.alpha = glow;
      out.tone = 0.35;
      return out;
    }
    // Dust that leaves the feather tips where they were at its birth, and twinkles as it falls.
    const lasts = 2.6 + fixed(i, 5) * 2;
    const life = (time / lasts + fixed(i, 6)) % 1;
    const angle = -1.2 + along * 1.8;
    const reach = 0.9 + fixed(i, 2) * 0.75;
    onWing(kind, side, 0.35 + Math.cos(angle) * reach, 0.5 + Math.sin(angle) * reach, 0, time - life * lasts, out);
    const twinkle = 0.5 + 0.5 * Math.sin(time * (5 + fixed(i, 7) * 4) + fixed(i, 8) * TURN);
    out.x += side * life * 0.35 + Math.sin(time * 1.3 + fixed(i, 9) * TURN) * 0.12 * life;
    out.y = Math.max(0.06, out.y - (0.5 * life + 1.5 * life * life));
    out.z += (fixed(i, 10) - 0.45) * 1.1 * life;
    const big = i % 6 < 2;
    out.size = (big ? 0.5 : 0.22) * (0.55 + twinkle * 0.6) * (1 - life * 0.4);
    out.alpha = Math.min(1, life * 7) * (1 - life) ** 0.6 * (0.45 + 0.55 * twinkle);
    out.tone = fixed(i, 11);
    return out;
  }
  // Pollen: shaken loose, it puffs up, then hangs in the air and drifts round the character.
  const lasts = 4.2 + fixed(i, 5) * 2.6;
  const life = (time / lasts + fixed(i, 6)) % 1;
  const angle = -0.9 + fixed(i, 1) * 1.7;
  const reach = 0.7 + fixed(i, 2) * 0.8;
  onWing(kind, side, Math.cos(angle) * reach, Math.sin(angle) * reach, 0, time - life * lasts, out);
  const drift = side * life * (0.5 + fixed(i, 3) * 0.9);
  const [x, z] = [out.x * (1 + life * 0.22), out.z * (1 + life * 0.3)];
  out.x = x * Math.cos(drift) - z * Math.sin(drift) + Math.sin(time * 1.1 + fixed(i, 9) * TURN) * 0.16 * life;
  out.z = x * Math.sin(drift) + z * Math.cos(drift);
  out.y = Math.max(0.08, out.y + Math.sin(life * Math.PI) * 0.45 - life * life * 1.3 + Math.sin(time * 1.6 + fixed(i, 8) * TURN) * 0.07);
  out.size = (i % 7 === 0 ? 0.4 : 0.15 + fixed(i, 4) * 0.13) * (1 - life * 0.25);
  out.alpha = Math.min(1, life * 8) * Math.min(1, (1 - life) * 2.5) * (0.8 + 0.2 * Math.sin(time * 3 + i));
  out.tone = fixed(i, 11);
  return out;
}
