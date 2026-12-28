// The 3D cat's coat: colours in the right places, short fur on its face and chest at every age,
// and fur that comes and goes with its size on screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAT_SHAPE, coatAt, furLayersFor } from './catCoat.ts';

const isCream = ([r, g, b]: readonly number[]) => r! > 0.9 && g! > 0.85 && b! > 0.75;

test('the muzzle, tummy and paws are cream, and the back and crown are orange with stripes', () => {
  assert.ok(isCream(coatAt('head', 0, -0.35, 0.6).color));
  assert.ok(isCream(coatAt('body', 0, 0, 0.6).color));
  assert.ok(isCream(coatAt('leg', 0, -0.5, 0.1).color));
  const crown = coatAt('head', 0, 0.6, 0.2).color;
  const between = coatAt('head', 0.11, 0.6, 0.2).color;
  assert.ok(!isCream(crown) && !isCream(between));
  assert.ok(crown[1] < between[1], 'the middle stripe is darker');
});

test('the fur is short on the face, under the chin and on the chest, so nothing hangs like a beard', () => {
  assert.ok(coatAt('head', 0.3, 0, 0.6).length < 0.03);
  assert.ok(coatAt('head', 0, -0.48, 0.5).length < 0.03);
  for (let y = -0.4; y <= 0.4; y += 0.05) {
    for (let x = -0.3; x <= 0.3; x += 0.05) {
      const chest = coatAt('ruff', x, y, 0.2);
      assert.ok(chest.length <= 0.08 && chest.length > 0 && chest.thick === 1);
    }
  }
  // Growing up never makes it longer.
  assert.ok(CAT_SHAPE.bigcat.fluff <= CAT_SHAPE.cat.fluff);
});

test('fur is drawn close up, not from far away, and does not flicker at the edge', () => {
  assert.equal(furLayersFor(20, 0), 0);
  assert.equal(furLayersFor(44, 0), 0);
  assert.equal(furLayersFor(44, 8), 8);
  assert.equal(furLayersFor(100, 0), 8);
  assert.equal(furLayersFor(140, 8), 8);
  assert.equal(furLayersFor(140, 14), 14);
  assert.equal(furLayersFor(400, 8), 14);
});
