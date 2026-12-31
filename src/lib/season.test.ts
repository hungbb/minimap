// The seasonal looks' dates and previews, and the Christmas lights, tree, Santa and sleigh.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bulbSpots, christmasTreeSpot, isFestive, isNewYear, isTet, LIGHT_COLOURS, parkGap, previewSeason, santaSpot, seasonOn, sleighProgress, twinkle } from './season.ts';
import { computeLayout, parkActivities } from './layout.ts';
import { parkTrees } from './parkTrees.ts';

/** A moment on Vietnam's clock, whatever the computer running the tests is set to. */
const vn = (year: number, monthIndex: number, day: number, hour = 0, minute = 0) => new Date(Date.UTC(year, monthIndex, day, hour - 7, minute));
const on = (month: number, day: number) => seasonOn(vn(2026, month - 1, day, 12));

test('Christmas, Santa included, runs from the first of December to the last', () => {
  assert.equal(on(11, 30), 'none');
  assert.equal(seasonOn(vn(2026, 10, 30, 23, 59)), 'none');
  assert.equal(seasonOn(vn(2026, 11, 1, 0, 0)), 'christmas');
  assert.equal(on(12, 24), 'christmas');
  assert.equal(on(12, 26), 'christmas');
  assert.equal(seasonOn(vn(2026, 11, 31, 23, 59)), 'christmas');
  assert.equal(seasonOn(vn(2027, 0, 1, 0, 0)), 'new-year');
  assert.equal(isFestive('none'), false);
  assert.equal(isFestive('christmas'), true);
});

test('Tết runs from three weeks before Tết to Rằm tháng Giêng, on Vietnam’s calendar', () => {
  // Tết 2027 is 6 February.
  assert.equal(seasonOn(vn(2027, 0, 15, 23, 59)), 'new-year');
  assert.equal(seasonOn(vn(2027, 0, 16, 0, 0)), 'tet');
  assert.equal(seasonOn(vn(2027, 1, 6, 12)), 'tet-eve');
  assert.equal(seasonOn(vn(2027, 1, 20, 23, 59)), 'tet');
  assert.equal(seasonOn(vn(2027, 1, 21, 0, 0)), 'none');
  // Tết 2031 is 23 January, so its season starts on 2 January, the day after New Year's.
  assert.equal(seasonOn(vn(2030, 11, 31, 23, 59)), 'christmas');
  assert.equal(seasonOn(vn(2031, 0, 1, 12)), 'new-year');
  assert.equal(seasonOn(vn(2031, 0, 2, 0, 0)), 'tet');
  // Past the end of the Tết table there is no Tết look, but Christmas goes on.
  assert.equal(seasonOn(vn(2037, 1, 15, 12)), 'none');
  assert.equal(seasonOn(vn(2040, 11, 24, 12)), 'christmas');
});

test('the New Year look fills January until Tết takes over, and starts at the same moment everywhere', () => {
  assert.equal(seasonOn(new Date('2026-12-31T16:59:59.999Z')), 'christmas');
  assert.equal(seasonOn(new Date('2026-12-31T17:00:00Z')), 'new-year');
  assert.equal(seasonOn(vn(2027, 0, 16)), 'tet');
  // Tết 2029 is on 13 February, so its look starts on 23 January.
  assert.equal(seasonOn(vn(2029, 0, 22, 23, 59)), 'new-year');
  assert.equal(seasonOn(vn(2029, 0, 23)), 'tet');
  // With no Tết to take over, it ends with January.
  assert.equal(seasonOn(vn(2040, 0, 31, 23, 59)), 'new-year');
  assert.equal(seasonOn(vn(2040, 1, 1)), 'none');
  assert.equal(isNewYear('new-year'), true);
  assert.equal(isNewYear('christmas'), false);
  assert.equal(isFestive('new-year'), false);
  assert.equal(isTet('new-year'), false);
});

test('Tết has no Christmas look: no snow, Santa or Christmas trees', () => {
  assert.equal(isFestive('tet'), false);
  assert.equal(isTet('tet'), true);
  assert.equal(isTet('christmas'), false);
  assert.equal(isTet('none'), false);
});

test('a preview takes only the names it knows', () => {
  assert.equal(previewSeason('christmas'), 'christmas');
  assert.equal(previewSeason('new-year'), 'new-year');
  assert.equal(previewSeason('tet'), 'tet');
  assert.equal(previewSeason('tet-eve'), 'tet-eve');
  assert.equal(previewSeason('Tet'), null);
  assert.equal(previewSeason('santa'), null);
  assert.equal(previewSeason('none'), 'none');
  assert.equal(previewSeason('summer'), null);
  assert.equal(previewSeason(null), null);
});

test('lights twinkle at different times, and stay steady without motion', () => {
  for (let i = 0; i < LIGHT_COLOURS.length; i++) {
    for (const time of [0, 0.4, 1.1, 7.3]) {
      const level = twinkle(i, time, false);
      assert.ok(level >= 0.35 && level <= 1);
      assert.equal(twinkle(i, time, true), 1);
    }
  }
  assert.notEqual(twinkle(0, 1, false), twinkle(1, 1, false));
});

test('bulbs spread evenly along a string', () => {
  assert.deepEqual(bulbSpots(10, 5), [0.25, 0.75]);
  assert.equal(bulbSpots(1, 5).length, 2);
  const spots = bulbSpots(100, 4);
  assert.equal(spots.length, 25);
  assert.ok(spots.every((s) => s > 0 && s < 1));
});

test('the Christmas tree towers over its gap in the park, with Santa beside it', () => {
  for (const portrait of [false, true]) {
    const layout = computeLayout([{ id: 'main', name: 'Main office', kind: 'office' }], [], { portrait });
    const park = layout.park!;
    const tree = christmasTreeSpot(layout)!;
    const activities = parkActivities(layout)!;
    assert.ok(tree.w > 0 && tree.h > tree.w);
    const gap = parkGap(park, activities)!;
    assert.ok(Math.abs(tree.x - (gap.x + gap.w / 2)) < 1e-9);
    assert.ok(tree.w <= Math.max(gap.w * 1.5, park.h * 0.45) + 1e-9);
    assert.ok(tree.y <= park.y + park.h && tree.y - tree.h >= park.y - 1e-9);
    const santa = santaSpot(tree);
    assert.ok(santa.x < tree.x && santa.x > tree.x - tree.w / 2 && santa.size > 0);
    // The ordinary tree that stands in the same gap the rest of the year is in the middle of it.
    assert.ok(parkTrees(park).some((t) => Math.abs(t.x - (gap.x + gap.w / 2)) < 1e-9));
  }
  assert.equal(christmasTreeSpot({ park: null }), null);
});

test('the sleigh crosses the sky, rests, and comes back', () => {
  assert.equal(sleighProgress(0, false), 0);
  assert.equal(sleighProgress(9, false), 0.5);
  assert.equal(sleighProgress(30, false), null);
  assert.equal(sleighProgress(42 + 9, false), 0.5);
  assert.equal(sleighProgress(30, true), 0.78);
});
