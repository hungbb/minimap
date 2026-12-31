// Tests the party's clock preview, the falling presents, and the fireworks' rules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Place, TeamUser } from '../../shared/types.ts';
import { computeLayout, parkActivities, type Rect } from './layout.ts';
import { BOX_FALL_MS, clockHands, countdownText, fallingBoxes, presentSpots, previewStart } from './newYearLook.ts';
import { personBox } from './tetLook.ts';
import { createFireworksShow, launchRate, MAX_SPARKS, sparkAlpha, stepShow } from './partyFireworks.ts';

const at = (time: string) => new Date(`${time}+07:00`);
const now = at('2026-12-31T14:00:00');

test('a preview starts on New Year’s Eve from 23:00, else on the first of January', () => {
  assert.equal(previewStart('23:59:30', now), at('2026-12-31T23:59:30').getTime());
  assert.equal(previewStart('00:00', now), at('2027-01-01T00:00:00').getTime());
  assert.equal(previewStart('9:30', now), at('2027-01-01T09:30:00').getTime());
  for (const wrong of [null, '', 'midnight', '24:00', '12:60', '1:2']) assert.equal(previewStart(wrong, now), null);
});

const places: Place[] = [{ id: 'main', name: 'Main', kind: 'office' }, { id: 'wfh', name: 'Home', kind: 'wfh' }] as Place[];
const people = Array.from({ length: 14 }, (_, i) => ({ username: `p${i}`, place: ['main', 'wfh', 'out', 'off', null][i % 5] }) as TeamUser);

test('boxes land on open ground: in a room or the park, off the street, and clear of people and the games', () => {
  for (const portrait of [false, true]) {
    const layout = computeLayout(places, people, { portrait });
    const scale = (portrait ? 360 : 1100) / layout.width;
    const spots = presentSpots(layout, places, scale);
    assert.ok(spots.length >= 5 && spots.length <= 16, `${spots.length} spots`);
    const street = layout.zones.find((z) => z.kind === 'street')!;
    const blocked = [street, ...Object.values(parkActivities(layout)!), ...[...layout.seats.values()].map((seat) => personBox(seat, scale))];
    for (const spot of spots) {
      const box = { x: spot.x - spot.size * 0.33, y: spot.y - spot.size * 0.6, w: spot.size * 0.66, h: spot.size * 0.6 };
      const inside = (r: Rect) => box.x >= r.x && box.y >= r.y && box.x + box.w <= r.x + r.w && spot.y <= r.y + r.h;
      assert.ok(spot.inPark ? inside(layout.park!) : layout.zones.some(inside));
      for (const r of blocked) assert.ok(box.x + box.w <= r.x || r.x + r.w <= box.x || spot.y <= r.y || r.y + r.h <= box.y);
    }
  }
});

test('boxes fall only in the first 15 minutes, one at a time on each spot, and lie there a while', () => {
  const spots = [1, 2, 3, 4, 5].map((x) => ({ x, y: 1, size: 5, inPark: false }));
  assert.deepEqual(fallingBoxes(at('2026-12-31T23:59:59'), spots), []);
  assert.deepEqual(fallingBoxes(at('2027-01-01T00:15:00'), spots), []);
  assert.deepEqual(fallingBoxes(at('2027-01-01T00:05:00'), []), []);
  assert.equal(fallingBoxes(at('2027-01-01T00:00:00'), spots).length, 1);
  for (let second = 0; second < 900; second += 7) {
    const boxes = fallingBoxes(new Date(at('2027-01-01T00:00:00').getTime() + second * 1000), spots);
    assert.equal(new Set(boxes.map((box) => box.spot)).size, boxes.length);
    for (const box of boxes) {
      assert.ok(box.age >= 0 && box.age < box.life);
      assert.ok(box.life - BOX_FALL_MS > 10_000);
    }
  }
});

test('the clock tower shows the time in Vietnam', () => {
  assert.deepEqual(clockHands(at('2027-01-01T00:00:00')), { hour: 0, minute: 0, second: 0 });
  assert.deepEqual(clockHands(at('2026-12-31T23:59:30')), { hour: 359.75, minute: 357, second: 180 });
  assert.deepEqual(clockHands(at('2027-01-01T15:30:00')), { hour: 105, minute: 180, second: 0 });
});

test('the time left reads in minutes and seconds', () => {
  assert.equal(countdownText(3_599_100), '60:00');
  assert.equal(countdownText(61_000), '1:01');
  assert.equal(countdownText(8_200), '0:09');
  assert.equal(countdownText(-5), '0:00');
});

/** Runs the show for a while with a fixed kind of chance. */
function run(power: 'full' | 'waves' | null, seconds: number, daytime = false) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const show = createFireworksShow();
  let booms = 0;
  let most = 0;
  for (let i = 0; i < seconds * 30; i++) {
    stepShow(show, 1 / 30, { power, daytime, height: 600, yearDots: [[0, 0], [10, 0]], random });
    booms += show.sounds.filter((sound) => sound.endsWith('boom')).length;
    most = Math.max(most, show.sparks.length);
    assert.ok(show.sparks.every((spark) => Number.isFinite(spark.x + spark.y) && sparkAlpha(spark) >= 0 && sparkAlpha(spark) <= 1));
  }
  return { show, booms, most };
}

test('full power is much busier than the waves, which rest in between, and sparks stay capped', () => {
  const full = run('full', 60);
  const waves = run('waves', 60);
  assert.ok(full.booms > waves.booms * 3, `${full.booms} and ${waves.booms}`);
  assert.ok(waves.booms > 10);
  assert.ok(full.most <= MAX_SPARKS + 200);
  assert.equal(launchRate('waves', 20), 0);
  assert.equal(launchRate(null, 5), 0);
});

test('with no power the sky empties', () => {
  const { show } = run('full', 5);
  for (let i = 0; i < 200; i++) stepShow(show, 1 / 30, { power: null, daytime: false, height: 600, yearDots: [] });
  assert.deepEqual([show.sparks.length, show.rockets.length], [0, 0]);
});

test('by day there is smoke and confetti, at night neither', () => {
  const kinds = (daytime: boolean) => new Set(run('full', 4, daytime).show.sparks.map((spark) => spark.kind));
  assert.ok(kinds(true).has('smoke') && kinds(true).has('paper'));
  assert.ok(!kinds(false).has('smoke') && !kinds(false).has('paper'));
});
