import test from 'node:test';
import assert from 'node:assert/strict';
import type { Stroke } from '../../shared/look.ts';
import { pointPairs, strokePath, surfacePoint } from './drawing.ts';

const stroke = (points: number[]): Stroke => ({ color: '#000000', width: 3, points });

test('strokes become SVG paths, and a tap becomes a dot', () => {
  assert.equal(strokePath(stroke([1, 2, 3, 4, 5, 6])), 'M1 2L3 4 5 6');
  assert.equal(strokePath(stroke([1, 2])), 'M1 2h.01');
  assert.equal(strokePath(stroke([])), '');
});

test('points are paired', () => {
  assert.deepEqual(pointPairs(stroke([1, 2, 3, 4])), [[1, 2], [3, 4]]);
});

test('the drawn face lines up with the 3D face', () => {
  const [leftX, leftY, leftZ] = surfacePoint(23, 36);
  const [rightX] = surfacePoint(41, 36);
  assert.ok(Math.abs(leftX + 0.46) < 0.01, 'left eye x');
  assert.ok(Math.abs(rightX - 0.46) < 0.01, 'right eye x');
  assert.ok(Math.abs(leftY - 1.42) < 0.01, 'eye height');
  assert.ok(Math.abs(leftZ - 1.21) < 0.03, 'eye sits on the front of the body');
});

test('drawings wrap around the 3D body', () => {
  const [, , centerZ] = surfacePoint(32, 39);
  const [, , cheekZ] = surfacePoint(12, 39);
  assert.ok(centerZ > cheekZ, 'the middle of the face is nearest the viewer');
  assert.equal(surfacePoint(32, -200, 0.1)[2], 0.1, 'lift moves a point forward');
});
