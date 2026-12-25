// Tests for the reward points rules shared by the server and the browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPoints,
  cleanSettings,
  closeDay,
  DEFAULT_SETTINGS,
  earningOffices,
  officeHoursOver,
  officeMinutes,
  pointsDay,
  pointsFor,
  uncredited,
  workdaysText,
} from './points.ts';

const at = (iso: string) => new Date(iso);
const PLACES = ['main', 'other'];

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
  assert.equal(pointsFor({ office: 90, home: 0 }, DEFAULT_SETTINGS), 15);
  assert.equal(pointsFor({ office: 12 * 60, home: 0 }, DEFAULT_SETTINGS), 80); // capped at 8 hours
  assert.equal(uncredited({ office: 180, home: 0 }, 20, DEFAULT_SETTINGS), 10);
  assert.equal(uncredited({ office: 60, home: 0 }, 30, DEFAULT_SETTINGS), 0, 'a lowered cap never takes points back');
  assert.equal(addPoints(15, -20), 0);
  assert.equal(addPoints(15, 5), 20);
});

test('work from home earns its share, and shares the daily cap with the office', () => {
  const s = DEFAULT_SETTINGS; // 10 an hour, home at 50%, 8 hours at most
  assert.equal(pointsFor({ office: 0, home: 120 }, s), 10);
  assert.equal(pointsFor({ office: 0, home: 12 * 60 }, s), 40, 'a full day at home is half a full day in the office');
  assert.equal(pointsFor({ office: 120, home: 120 }, s), 30);
  assert.equal(pointsFor({ office: 6 * 60, home: 6 * 60 }, s), 70, 'office hours fill the cap first');
  assert.equal(pointsFor({ office: 9 * 60, home: 60 }, s), 80);
  assert.equal(pointsFor({ office: 60, home: 60 }, { ...s, wfhPercent: 0 }), 10);
  assert.equal(pointsFor({ office: 60, home: 60 }, { ...s, wfhPercent: 100 }), 20);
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

test('the main office earns unless the admin picked others still on the map', () => {
  assert.deepEqual(earningOffices({ offices: [] }, PLACES), ['main']);
  assert.deepEqual(earningOffices({ offices: ['other', 'gone'] }, PLACES), ['other']);
  assert.deepEqual(earningOffices({ offices: ['gone'] }, PLACES), ['main']);
  assert.deepEqual(earningOffices({ offices: [] }, []), []);
});

test('settings are checked, and the first problem is explained', () => {
  const good = { ...DEFAULT_SETTINGS, offices: ['other'], workdays: [5, 1, 1] };
  assert.deepEqual(cleanSettings(good, PLACES), { ...good, workdays: [1, 5] });
  // Settings saved when people had to claim their points still load, without the claim windows.
  assert.deepEqual(cleanSettings({ ...good, claimWindows: [{ from: '12:00', to: '14:00' }] }, PLACES), { ...good, workdays: [1, 5] });
  assert.match(cleanSettings({ ...good, perHour: -1 }, PLACES) as string, /Points an hour/);
  for (const wfhPercent of [-1, 101, 12.5, '50', undefined]) {
    assert.match(cleanSettings({ ...good, wfhPercent }, PLACES) as string, /Work from home rate/);
  }
  assert.match(cleanSettings({ ...good, start: '18:00', end: '08:00' }, PLACES) as string, /end after/);
  assert.match(cleanSettings({ ...good, offices: ['gone'] }, PLACES) as string, /offices that are on the map/);
  assert.match(cleanSettings({ ...good, dailyCapHours: 0 }, PLACES) as string, /daily cap/);
  assert.match(cleanSettings('x', PLACES) as string, /object/);
});

test('workdays read naturally', () => {
  assert.equal(workdaysText([1, 2, 3, 4, 5]), 'Mon to Fri');
  assert.equal(workdaysText([5, 1, 3]), 'Mon, Wed, Fri');
  assert.equal(workdaysText([]), 'no days');
});
