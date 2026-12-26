// Tests the painted face: which lines are on the skin, blinking, and the patch they are painted on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_CENTER_Y, BODY_RADIUS, BODY_SCALE_Y, BODY_SCALE_Z, surfacePoint } from './drawing.ts';
import { DRAWING_SIZE, facePatch, faceStrokes, isBlinking } from './facePaint.ts';
import { fundArt } from './fundLook.ts';
import { wearArt } from './shopArt.ts';

const nobody = fundArt(null);

test('a plain face has blush, two eyes and a smile, and shuts its eyes to blink', () => {
  const open = faceStrokes(wearArt({}), nobody);
  const closed = faceStrokes(wearArt({}), nobody, true);
  assert.equal(open.length, 5);
  assert.equal(closed.length, 5);
  assert.notDeepEqual(open, closed);
});

test('bought face items are painted in place of the plain ones, and what is put on is not painted', () => {
  const wear = wearArt({ eyes: 'eyes.star', cheeks: 'cheeks.hearts', mouth: 'mouth.cat' });
  assert.deepEqual(faceStrokes(wear, nobody), wear.painted);
  const shut = faceStrokes(wear, nobody, true);
  assert.ok(wear.eyeStrokes.every((stroke) => !shut.includes(stroke)));
  assert.ok(wear.mouthStrokes.every((stroke) => shut.includes(stroke)));
  const dressed = wearArt({ face: 'face.glasses', outfit: 'outfit.hoodie', nose: 'nose.clown', whiskers: 'whiskers.cat' });
  assert.deepEqual(faceStrokes(dressed, nobody), faceStrokes(wearArt({}), nobody));
  assert.deepEqual([dressed.glasses, dressed.outfit, dressed.nose, dressed.whiskers], ['glasses', 'hoodie', 'clown', 'cat']);
});

test('nobody can smile a debt away, and patches are painted on top', () => {
  const wear = wearArt({ mouth: 'mouth.grin' });
  const broke = fundArt('broke');
  const strokes = faceStrokes(wear, broke);
  assert.ok(wear.mouthStrokes.every((stroke) => !strokes.includes(stroke)));
  assert.deepEqual(strokes.slice(-broke.painted.length), broke.painted);
});

test('blinks are short, and people do not blink together', () => {
  const shut = (phase: number) => Array.from({ length: 4200 }, (_, i) => isBlinking(i / 1000, phase));
  const count = shut(0).filter(Boolean).length;
  assert.ok(count > 80 && count < 250, `${count} ms shut`);
  assert.ok(!shut(0).some((closed, i) => closed && isBlinking(i / 1000, 1)));
});

test('the patch sits just above the body, faces out, and lines up with the drawing', () => {
  for (const layer of ['skin', 'suit', 'outfit'] as const) {
    const { positions, normals, uvs, indices } = facePatch(layer);
    const count = positions.length / 3;
    assert.ok(indices.every((i) => i >= 0 && i < count));
    for (let i = 0; i < count; i++) {
      const [x = 0, y = 0, z = 0] = positions.slice(i * 3, i * 3 + 3);
      const reach = Math.hypot(x / BODY_RADIUS, (y - BODY_CENTER_Y) / (BODY_RADIUS * BODY_SCALE_Y), z / (BODY_RADIUS * BODY_SCALE_Z));
      assert.ok(reach > 1 && reach < (layer === 'outfit' ? 1.14 : 1.05), `${reach}`);
      assert.ok(Math.abs(Math.hypot(...normals.slice(i * 3, i * 3 + 3)) - 1) < 1e-9);
      const [u = 0, v = 0] = uvs.slice(i * 2, i * 2 + 2);
      const [sx, sy] = surfacePoint(u * DRAWING_SIZE, (1 - v) * DRAWING_SIZE);
      assert.ok(Math.hypot(sx - x, sy - y) < (layer === 'outfit' ? 0.18 : 0.06), `corner ${i}`);
    }
    // Every triangle is seen from outside.
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => positions.slice(indices[i + n]! * 3, indices[i + n]! * 3 + 2)) as [number[], number[], number[]];
      assert.ok((b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!) > 0, `triangle ${i / 3}`);
    }
  }
});
