// Tests the premium wings' star dust and pollen: they stay near the character, repeat the same way
// for everyone, never jump while in sight, and show something in a still frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DUST_COUNT, wingDust, type PremiumWings } from './premiumWings.ts';
import type { Particle } from './wearFx.ts';

const blank = (): Particle => ({ x: 0, y: 0, z: 0, size: 0, alpha: 0, tone: 0 });
const kinds = Object.keys(DUST_COUNT) as PremiumWings[];
const all = (kind: PremiumWings, time: number) => Array.from({ length: DUST_COUNT[kind] }, (_, i) => wingDust(kind, i, time, blank()));

test('particles stay near the character, above the floor, at sensible sizes', () => {
  for (const kind of kinds) {
    for (let time = 0; time < 30; time += 0.37) {
      for (const { x, y, z, size, alpha, tone } of all(kind, time)) {
        assert.ok(Math.hypot(x, z) < 3.6 && y > 0 && y < 4.2, `${kind} ${x} ${y} ${z}`);
        assert.ok(size > 0 && size < 1, `size ${size}`);
        assert.ok(alpha >= 0 && alpha <= 1 && tone >= 0 && tone <= 1);
      }
    }
  }
});

test('particles look the same for everyone, and only jump while unseen', () => {
  for (const kind of kinds) {
    assert.deepEqual(all(kind, 5), all(kind, 5));
    assert.notDeepEqual(all(kind, 5), all(kind, 5.2));
    for (let time = 0; time < 12; time += 1 / 60) {
      const next = all(kind, time + 1 / 60);
      for (const [i, now] of all(kind, time).entries()) {
        const { x, y, z, alpha } = next[i]!;
        if (Math.hypot(x - now.x, y - now.y, z - now.z) > 0.3) assert.ok(Math.min(alpha, now.alpha) < 0.1, `${kind} ${i} at ${time}`);
      }
    }
  }
});

test('a still frame shows some dust', () => {
  for (const kind of kinds) assert.ok(all(kind, 0).filter((p) => p.alpha > 0.4).length >= 8, kind);
});
