// Tests for the Tết dates (each year's season, its edges, and a table that still reaches ahead)
// and for the wish rules the server and the browser share.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  cleanWish,
  closedText,
  fireworksOn,
  MAX_WISH,
  newestFirst,
  shortDay,
  TET_DAYS,
  TET_SEASONS,
  tetSeasonOn,
  wishLength,
  wishSeason,
  WishRuleError,
} from './tet.ts';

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

test('a wish is trimmed, with line breaks and runs of spaces turned into single spaces', () => {
  assert.equal(cleanWish('  An khang\n\nthịnh   vượng!\t '), 'An khang thịnh vượng!');
  assert.equal(cleanWish('Vạn sự\r\nnhư ý\u2028năm mới'), 'Vạn sự như ý năm mới');
  assert.equal(cleanWish('x'), 'x');
});

test('a wish that is empty, not text, or has control characters is refused with what to do', () => {
  const refused = (value: unknown) => {
    try {
      cleanWish(value);
    } catch (err) {
      assert.ok(err instanceof WishRuleError);
      return err.message;
    }
    assert.fail(`${JSON.stringify(value)} was accepted`);
  };
  assert.equal(refused(''), 'Write a wish first.');
  assert.equal(refused(' \n\t '), 'Write a wish first.');
  for (const value of [undefined, null, 42, ['hi'], { text: 'hi' }]) assert.equal(refused(value), 'Write your wish as text.');
  for (const bad of ['a\u0000b', 'bell\u0007', 'del\u007f', 'c1\u0085x', 'lone \ud800 half', 'flip \u202e this', 'iso\u2066late']) {
    assert.equal(refused(bad), 'Your wish has a hidden control character. Type it again without it.', JSON.stringify(bad));
  }
});

test('150 characters is the most, counted so Vietnamese accents never count twice', () => {
  assert.equal(cleanWish('a'.repeat(MAX_WISH)).length, MAX_WISH);
  assert.throws(() => cleanWish('a'.repeat(MAX_WISH + 1)), { message: 'Your wish is too long. Keep it to 150 characters.' });
  // "ệ" typed as e and two combining marks is stored and counted as the one letter it is.
  const decomposed = 'e\u0323\u0302';
  assert.equal(cleanWish(decomposed), 'ệ');
  assert.equal(cleanWish(decomposed.repeat(MAX_WISH)), 'ệ'.repeat(MAX_WISH));
  // Emoji outside the first 65,536 count once, not twice as a text box's maxLength would.
  assert.equal(wishLength('🧧🌼'), 2);
  assert.equal(cleanWish('🧧'.repeat(MAX_WISH)).length, MAX_WISH * 2);
  assert.throws(() => cleanWish('🧧'.repeat(MAX_WISH + 1)), WishRuleError);
});

test('wishes stay open on every fireworks day, when the map shows the `tet-eve` look', () => {
  for (const tet of TET_DAYS) {
    for (let d = -10; d <= 5; d++) {
      const day = addDays(tet, d);
      if (fireworksOn(day)) assert.equal(wishSeason(day).open, true, day);
    }
  }
  assert.equal(fireworksOn('2027-01-30'), true);
});

test('wishes are open during the season, by the day given, and say when they open otherwise', () => {
  assert.deepEqual(wishSeason('2027-01-16'), { season: { start: '2027-01-16', tet: '2027-02-06', end: '2027-02-20' }, open: true });
  assert.deepEqual(wishSeason('2027-02-20').open, true);
  assert.deepEqual(wishSeason('2027-01-15'), { season: null, open: false, opensOn: '2027-01-16' });
  assert.deepEqual(wishSeason('2027-02-21'), { season: null, open: false, opensOn: '2028-01-05' });
  assert.deepEqual(wishSeason('2036-02-12'), { season: null, open: false });
  assert.equal(closedText('2026-12-01'), 'Wishes open on 16 Jan.');
  assert.equal(closedText('2027-02-21'), 'Wishes open on 5 Jan.');
  assert.equal(closedText('2036-02-12'), 'Wishes are closed for now.');
  assert.equal(shortDay('2034-01-29'), '29 Jan');
});

test('wishes sort newest first, and a tie goes by username', () => {
  const wish = (username: string, at: string) => ({ username, text: 'x', at });
  const sorted = [wish('b', '2027-01-20T01:00:00.000Z'), wish('c', '2027-01-21T01:00:00.000Z'), wish('a', '2027-01-20T01:00:00.000Z')].sort(newestFirst);
  assert.deepEqual(sorted.map((w) => w.username), ['c', 'a', 'b']);
});
