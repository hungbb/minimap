// Tests for the Tết dates: each year's season, its edges, and a table that still reaches ahead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, TET_DAYS, TET_SEASONS, tetSeasonOn } from './tet.ts';

test('the season runs from three weeks before Tết to Rằm tháng Giêng, both days included', () => {
  const season = { start: '2027-01-16', tet: '2027-02-06', end: '2027-02-20' };
  assert.deepEqual(tetSeasonOn('2027-01-16'), season);
  assert.deepEqual(tetSeasonOn('2027-02-06'), season);
  assert.deepEqual(tetSeasonOn('2027-02-20'), season);
  assert.equal(tetSeasonOn('2027-01-15'), null);
  assert.equal(tetSeasonOn('2027-02-21'), null);
});

test('a season that starts in the first days of January, just after the year turns', () => {
  assert.equal(tetSeasonOn('2030-12-31'), null);
  assert.equal(tetSeasonOn('2031-01-01'), null);
  assert.deepEqual(tetSeasonOn('2031-01-02'), { start: '2031-01-02', tet: '2031-01-23', end: '2031-02-06' });
});

test('Vietnam’s own date, where it differs from the Chinese calendar', () => {
  assert.equal(tetSeasonOn('2030-02-02')?.tet, '2030-02-02');
  assert.equal(tetSeasonOn('2030-01-12')?.start, '2030-01-12');
  assert.equal(tetSeasonOn('2030-01-11'), null);
});

test('a season ending in March, in a leap year', () => {
  assert.deepEqual(tetSeasonOn('2034-03-05'), { start: '2034-01-29', tet: '2034-02-19', end: '2034-03-05' });
  assert.equal(tetSeasonOn('2034-03-06'), null);
  assert.equal(addDays('2032-02-28', 1), '2032-02-29');
  assert.equal(addDays('2031-01-23', -21), '2031-01-02');
});

test('past the end of the table there is no Tết', () => {
  assert.equal(tetSeasonOn('2037-02-15'), null);
  assert.equal(tetSeasonOn('2026-02-17'), null);
});

test('every season falls inside January to March, in order, and never touches December', () => {
  assert.equal(TET_SEASONS.length, TET_DAYS.length);
  TET_SEASONS.forEach((season, i) => {
    const year = season.tet.slice(0, 4);
    assert.ok(season.start >= `${year}-01-01` && season.end < `${year}-04-01`, season.tet);
    if (i) assert.ok(TET_SEASONS[i - 1]!.tet < season.tet);
  });
});

test('the table reaches at least a year ahead: if this fails, add the next years of Tết', () => {
  const last = TET_DAYS[TET_DAYS.length - 1]!;
  const yearAhead = addDays(new Date().toISOString().slice(0, 10), 365);
  assert.ok(yearAhead < last, `The Tết table ends on ${last}. Add the next years to shared/tet.ts.`);
});
