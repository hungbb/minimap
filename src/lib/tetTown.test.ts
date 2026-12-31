// The Tết town's shared rules: the fireworks days and the `tet-eve` look, the show (a few
// bursts at a time, never at the edges, a quiet spell), when a firework is in the sky, and how
// strongly they show for the light and the weather.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fireworksOn, TET_SEASONS } from '../../shared/tet.ts';
import { CLEAR, type Conditions } from './ambience.ts';
import { hasFireworks, isFestive, isTet, previewSeason, seasonOn } from './season.ts';
import {
  CAU_DOI, FIREWORK_LOOP_SECONDS, FIREWORK_RISE_SECONDS, FIREWORK_SHOW, fireworkLife, fireworkPhase, fireworksLevel,
} from './tetTown.ts';

test('fireworks from a week before Tết through mùng 3, both days included', () => {
  assert.equal(fireworksOn('2027-01-29'), false);
  assert.equal(fireworksOn('2027-01-30'), true);
  assert.equal(fireworksOn('2027-02-06'), true);
  assert.equal(fireworksOn('2027-02-08'), true);
  assert.equal(fireworksOn('2027-02-09'), false);
  // Across a month boundary, and in the last year of the table.
  assert.equal(fireworksOn('2028-01-19'), true);
  assert.equal(fireworksOn('2036-01-30'), true);
  assert.equal(fireworksOn('2037-02-15'), false);
});

test('the fireworks days always fall inside the Tết season', () => {
  for (const season of TET_SEASONS) {
    for (let d = -7; d <= 2; d++) {
      const day = new Date(Date.parse(`${season.tet}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
      assert.ok(season.start <= day && day <= season.end, day);
    }
  }
});

/** A moment on Vietnam's clock, whatever the computer running the tests is set to. */
const vn = (year: number, monthIndex: number, day: number, hour = 0, minute = 0) => new Date(Date.UTC(year, monthIndex, day, hour - 7, minute));

test('the screen shows `tet-eve` on the fireworks days and `tet` on the others', () => {
  assert.equal(seasonOn(vn(2027, 0, 29, 23, 59)), 'tet');
  assert.equal(seasonOn(vn(2027, 0, 30, 0, 0)), 'tet-eve');
  assert.equal(seasonOn(vn(2027, 1, 6, 12)), 'tet-eve');
  assert.equal(seasonOn(vn(2027, 1, 8, 23, 59)), 'tet-eve');
  assert.equal(seasonOn(vn(2027, 1, 9, 0, 0)), 'tet');
  assert.equal(seasonOn(vn(2026, 11, 31)), 'christmas');
});

test('`tet-eve` is the Tết look with fireworks, never the Christmas one', () => {
  assert.equal(isTet('tet-eve'), true);
  assert.equal(hasFireworks('tet-eve'), true);
  assert.equal(hasFireworks('tet'), false);
  assert.equal(hasFireworks('christmas'), false);
  assert.equal(hasFireworks('none'), false);
  assert.equal(isFestive('tet-eve'), false);
  assert.equal(previewSeason('tet-eve'), 'tet-eve');
  assert.equal(previewSeason('tet'), 'tet');
});

/** How many fireworks are in the sky at `time`. */
const inSky = (time: number) => FIREWORK_SHOW.filter((f) => fireworkPhase(f, time) >= 0).length;

test('a few bursts at a time: never more than three in the sky, with a quiet spell each loop', () => {
  let most = 0;
  let quiet = 0;
  for (let t = 0; t < FIREWORK_LOOP_SECONDS; t += 0.05) {
    most = Math.max(most, inSky(t));
    quiet = inSky(t) === 0 ? quiet + 0.05 : quiet;
  }
  assert.ok(most <= 3, `at most ${most}`);
  assert.ok(quiet >= 10, `${quiet.toFixed(1)} s quiet`);
});

test('every burst stays clear of the edges, and is over before the loop starts again', () => {
  for (const f of FIREWORK_SHOW) {
    assert.ok(f.x >= 0.15 && f.x <= 0.9, `x ${f.x}`);
    assert.ok(f.height >= 0 && f.height <= 1);
    assert.ok(f.at + fireworkLife(f) < FIREWORK_LOOP_SECONDS);
  }
});

test('a firework rises, then bursts, then is gone, and the show loops', () => {
  const f = FIREWORK_SHOW[0]!;
  assert.equal(fireworkPhase(f, f.at), 0);
  assert.ok(Math.abs(fireworkPhase(f, f.at + FIREWORK_RISE_SECONDS / 2) - 0.5) < 1e-9);
  assert.ok(Math.abs(fireworkPhase(f, f.at + FIREWORK_RISE_SECONDS) - 1) < 1e-9);
  assert.equal(fireworkPhase(f, f.at + fireworkLife(f) + 0.01), -1);
  assert.equal(fireworkPhase(f, f.at + FIREWORK_LOOP_SECONDS + 0.5), fireworkPhase(f, f.at + 0.5));
  // Any clock works, even before the first loop.
  assert.equal(fireworkPhase(f, f.at - FIREWORK_LOOP_SECONDS + 0.5), fireworkPhase(f, f.at + 0.5));
});

const look = (daylight: number, weather: Partial<Conditions> = {}) => ({ daylight, weather: { ...CLEAR, ...weather } });

test('only once it is properly dark: none at sunset, all of them at night', () => {
  assert.equal(fireworksLevel(look(1)), 0);
  // `?time=dusk` is sunset itself, when daylight is half.
  assert.equal(fireworksLevel(look(0.5)), 0);
  assert.ok(fireworksLevel(look(0.3)) > 0 && fireworksLevel(look(0.3)) < 1);
  assert.equal(fireworksLevel(look(0)), 1);
});

test('none in a thunderstorm, dimmer in rain and fog, and storm clouds by day never start them', () => {
  assert.equal(fireworksLevel(look(0, { storm: true, precipitation: 'rain', intensity: 1 })), 0);
  assert.equal(fireworksLevel(look(0, { precipitation: 'rain', intensity: 0.7 })), 0.65);
  assert.ok(Math.abs(fireworksLevel(look(0, { fog: 0.75 })) - 0.55) < 1e-9);
  assert.equal(fireworksLevel(look(1, { gloom: 0.9 })), 0);
});

test('the câu đối: two lines of four words, read from the left', () => {
  assert.deepEqual([CAU_DOI.left.length, CAU_DOI.right.length], [4, 4]);
  assert.equal(CAU_DOI.left.join(' '), 'An Khang Thịnh Vượng');
  assert.equal(CAU_DOI.right.join(' '), 'Vạn Sự Như Ý');
});
