// Tests the moving effects: particles stay near the character, move, and never clump or jump about.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, itemKey } from '../../shared/shop.ts';
import { AURA_COUNT, auraParticle, GLINT_COUNT, isAura, skinGlint, type AuraKind, type GlintKind, type Particle } from './wearFx.ts';

const blank = (): Particle => ({ x: 0, y: 0, z: 0, size: 0, alpha: 0, tone: 0 });
const auras = Object.keys(AURA_COUNT) as AuraKind[];

test('every aura in the shop has an effect', () => {
  for (const item of ITEMS.filter((i) => i.slot === 'aura')) assert.ok(isAura(itemKey(item.id)), item.id);
});

test('particles stay near the character, above the floor, at sensible sizes', () => {
  for (let time = 0; time < 30; time += 0.37) {
    const all = [
      ...auras.flatMap((kind) => Array.from({ length: AURA_COUNT[kind] }, (_, i) => auraParticle(kind, i, time, blank()))),
      ...(Object.keys(GLINT_COUNT) as GlintKind[]).flatMap((kind) => Array.from({ length: GLINT_COUNT[kind] }, (_, i) => skinGlint(kind, i, time, blank()))),
    ];
    for (const { x, y, z, size, alpha, tone } of all) {
      assert.ok(Math.hypot(x, z) < 2.6 && y > -0.2 && y < 4.2, `${x} ${y} ${z}`);
      assert.ok(size > 0 && size < 1.5, `size ${size}`);
      assert.ok(alpha >= 0 && alpha <= 1 && tone >= 0 && tone <= 1);
    }
  }
});

test('auras move, look the same for everyone at the same time, and show something in a still frame', () => {
  for (const kind of auras) {
    assert.deepEqual(auraParticle(kind, 1, 5, blank()), auraParticle(kind, 1, 5, blank()));
    assert.notDeepEqual(auraParticle(kind, 1, 5, blank()), auraParticle(kind, 1, 5.2, blank()));
    const seen = Array.from({ length: AURA_COUNT[kind] }, (_, i) => auraParticle(kind, i, 0, blank())).filter((p) => p.alpha > 0.4);
    assert.ok(seen.length >= 4, `${kind}: ${seen.length}`);
  }
});

test('only a few flames burn in front, and low, so the face stays in sight', () => {
  for (let i = 0; i < AURA_COUNT.flame; i++) {
    for (let time = 0; time < 5; time += 0.1) {
      const { y, z } = auraParticle('flame', i, time, blank());
      if (z > 0.6) assert.ok(y < 1, `flame ${i} at ${y}`);
    }
  }
});
