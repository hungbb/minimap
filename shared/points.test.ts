// Tests for the reward points rules shared by the server and the browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPoints,
  cleanSettings,
  closeDay,
  DEFAULT_SETTINGS,
  officeHoursOver,
  officeMinutes,
  pointsDay,
  pointsFor,
  roomRates,
  uncredited,
  workdaysText,
} from './points.ts';

const at = (iso: string) => new Date(iso);
const PLACES = ['main', 'other'];
/** The defaults for this map: Main Office 10 an hour, Other Office and Work from home 5. */
const SETTINGS = { ...DEFAULT_SETTINGS, rates: roomRates([], PLACES) };
const worked = (rooms: Record<string, number>) => new Map(Object.entries(rooms));

test('only time in office hours on a workday counts, split by day', () => {
  const s = DEFAULT_SETTINGS; // 07:00 to 19:00, Monday to Friday
  // Tuesday 06:30 to 08:15: 75 minutes, from 07:00.
  assert.deepEqual([...officeMinutes(at('2026-11-10T06:30:00Z'), at('2026-11-10T08:15:00Z'), s, 'UTC')], [['2026-11-10', 75]]);
  // Tuesday 18:00 to Wednesday 08:00: an hour each day, nothing overnight.
  assert.deepEqual([...officeMinutes(at('2026-11-10T18:00:00Z'), at('2026-11-11T08:00:00Z'), s, 'UTC')], [['2026-11-10', 60], ['2026-11-11', 60]]);
  // Saturday counts nothing.
  assert.equal(officeMinutes(at('2026-11-14T09:00:00Z'), at('2026-11-14T12:00:00Z'), s, 'UTC').size, 0);
  // The team's clock decides: 01:00 UTC is 08:00 in Ho Chi Minh City.
  assert.deepEqual([...officeMinutes(at('2026-11-10T01:00:00Z'), at('2026-11-10T02:00:00Z'), s, 'Asia/Ho_Chi_Minh')], [['2026-11-10', 60]]);
});

test('points follow the hourly rate, up to the daily cap, and a balance never goes below zero', () => {
  assert.equal(pointsFor(worked({ main: 90 }), SETTINGS), 15);
  assert.equal(pointsFor(worked({ main: 12 * 60 }), SETTINGS), 80); // capped at 8 hours
  assert.equal(uncredited(worked({ main: 180 }), 20, SETTINGS), 10);
  assert.equal(uncredited(worked({ main: 60 }), 30, SETTINGS), 0, 'a lowered cap never takes points back');
  assert.equal(addPoints(15, -20), 0);
  assert.equal(addPoints(15, 5), 20);
});

test('each room earns its own rate, and all rooms share the daily cap', () => {
  assert.equal(pointsFor(worked({ wfh: 120 }), SETTINGS), 10);
  assert.equal(pointsFor(worked({ other: 120 }), SETTINGS), 10, 'other offices start out like Work from home');
  assert.equal(pointsFor(worked({ wfh: 12 * 60 }), SETTINGS), 40);
  assert.equal(pointsFor(worked({ main: 120, wfh: 60, other: 60 }), SETTINGS), 30);
  assert.equal(pointsFor(worked({ wfh: 6 * 60, main: 6 * 60 }), SETTINGS), 70, 'the best-paid hours fill the cap first');
  assert.equal(pointsFor(worked({ out: 60, off: 60, gone: 60 }), SETTINGS), 0);
  const swapped = { ...SETTINGS, rates: roomRates([{ place: 'main', perHour: 0 }, { place: 'out', perHour: 7 }], PLACES) };
  assert.equal(pointsFor(worked({ main: 60, out: 60 }), swapped), 7);
});

test('a points day runs from one reset to the next, and its office hours end once', () => {
  assert.equal(pointsDay(at('2026-11-10T04:59:00Z'), '05:00', 'UTC'), '2026-11-09');
  assert.equal(pointsDay(at('2026-11-10T05:00:00Z'), '05:00', 'UTC'), '2026-11-10');
  assert.equal(pointsDay(at('2026-11-01T00:30:00Z'), '05:00', 'UTC'), '2026-10-31', 'across a month');

  const over = (iso: string) => officeHoursOver(at(iso), '2026-11-10', DEFAULT_SETTINGS, 'UTC');
  assert.equal(over('2026-11-10T18:59:59Z'), false);
  assert.equal(over('2026-11-10T19:00:00Z'), true);
  assert.equal(over('2026-11-11T02:00:00Z'), true, 'after midnight, before the reset');
});

test('a closed day keeps what was earned, and fines someone on its list who never checked in', () => {
  const credited = new Map([['lan', 30]]);
  assert.deepEqual(closeDay('2026-11-10', ['lan', 'mai', 'kim'], new Set(['lan', 'kim']), credited, DEFAULT_SETTINGS), [
    { username: 'lan', earned: 30, penalty: 0 },
    { username: 'mai', earned: 0, penalty: 20 },
  ]);
  // Nobody came: a holiday.
  assert.deepEqual(closeDay('2026-11-10', ['lan', 'mai'], new Set(), new Map(), DEFAULT_SETTINGS), []);
  // Saturday costs nothing.
  assert.deepEqual(closeDay('2026-11-14', ['lan', 'mai'], new Set(['lan']), new Map(), DEFAULT_SETTINGS), []);
});

test('every room on the map has a rate: the one that was set, or its default', () => {
  assert.deepEqual(roomRates([{ place: 'other', perHour: 8 }, { place: 'gone', perHour: 9 }], PLACES), [
    { place: 'main', perHour: 10 },
    { place: 'other', perHour: 8 },
    { place: 'wfh', perHour: 5 },
    { place: 'out', perHour: 0 },
    { place: 'off', perHour: 0 },
  ]);
});

test('settings are checked, and the first problem is explained', () => {
  const good = { ...SETTINGS, workdays: [5, 1, 1] };
  assert.deepEqual(cleanSettings(good, PLACES), { ...good, workdays: [1, 5] });
  // Settings saved when people had to claim their points still load, without the claim windows.
  assert.deepEqual(cleanSettings({ ...good, claimWindows: [{ from: '12:00', to: '14:00' }] }, PLACES), { ...good, workdays: [1, 5] });
  for (const perHour of [-1, 1001, 12.5, '50', undefined]) {
    assert.match(cleanSettings({ ...good, rates: [{ place: 'main', perHour }] }, PLACES) as string, /Points an hour/);
  }
  const main = { place: 'main', perHour: 1 };
  for (const rates of [[{ place: 'gone', perHour: 1 }], [null], [main, main]]) {
    assert.match(cleanSettings({ ...good, rates }, PLACES) as string, /one rate for each room/);
  }
  assert.match(cleanSettings({ ...good, rates: undefined }, PLACES) as string, /for each room/);
  assert.match(cleanSettings({ ...good, start: '18:00', end: '08:00' }, PLACES) as string, /end after/);
  assert.match(cleanSettings({ ...good, dailyCapHours: 0 }, PLACES) as string, /daily cap/);
  assert.match(cleanSettings('x', PLACES) as string, /object/);
});

test('workdays read naturally', () => {
  assert.equal(workdaysText([1, 2, 3, 4, 5]), 'Mon to Fri');
  assert.equal(workdaysText([5, 1, 3]), 'Mon, Wed, Fri');
  assert.equal(workdaysText([]), 'no days');
});
