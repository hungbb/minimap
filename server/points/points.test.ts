// Tests for the reward points API, through a real Node.js server and its data files.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createApp } from '../server.ts';
import type { PointsMe, PointsSettings, PointsView } from '../../shared/points.ts';

const ADMIN = { 'x-admin-password': 'secret' };
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** The settings with these rooms' rates changed. */
const withRates = (settings: PointsSettings, rates: Record<string, number>) => ({
  ...settings,
  rates: settings.rates.map((r) => ({ ...r, perHour: rates[r.place] ?? r.perHour })),
});

async function setup(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minimap-points-'));
  const dataFile = path.join(dir, 'data.json');
  const pointsFile = path.join(dir, 'points.json');
  fs.writeFileSync(path.join(dir, 'index.html'), '<div id="root"></div>');
  // A Tuesday morning, in office hours (07:00 to 19:00).
  const clock = { now: new Date('2026-11-10T09:00:00Z') };
  const options = { dataFile, publicDir: dir, adminPassword: 'secret', timeZone: 'UTC', now: () => clock.now };
  let app = createApp(options);
  let port = await app.start(0);
  t.after(async () => {
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function api(method: string, address: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`http://127.0.0.1:${port}${address}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json()) as any };
  }

  const tokens = new Map<string, string>();
  async function join(...usernames: string[]) {
    for (const username of usernames) {
      await api('POST', '/api/admin/users', { username }, ADMIN);
      tokens.set(username, (await api('POST', '/api/claim', { username, pin: '1234' })).json.token);
    }
  }
  const as = (username: string) => ({ Authorization: `Bearer ${tokens.get(username)}` });
  const go = async (username: string, place: string | null) => assert.equal((await api('PATCH', '/api/me', { place }, as(username))).status, 200);
  const view = async (): Promise<PointsView> => (await api('GET', '/api/points')).json;
  const total = async (username: string) => {
    const line = (await view()).board.find((b) => b.username === username)!;
    return { balance: line.balance, pending: line.pending };
  };
  const mine = async (username: string): Promise<PointsMe> => (await api('GET', '/api/points/me', undefined, as(username))).json;
  const later = (ms: number) => (clock.now = new Date(clock.now.getTime() + ms));
  let running = true;
  async function stop() {
    if (running) await app.stop();
    running = false;
  }
  async function restart() {
    await stop();
    app = createApp(options);
    port = await app.start(0);
    running = true;
  }
  // What the server's 30-second timer would do after a jump in time.
  const timers = () => app.runResetIfDue();
  return { api, join, as, go, view, total, mine, later, stop, restart, timers, clock, pointsFile, dataFile };
}


test('time in the main office earns 10 points an hour, counted live and saved in its own file', async (t) => {
  const { join, go, total, mine, later, restart, pointsFile, dataFile, view } = await setup(t);
  await join('lan');
  await go('lan', 'main');
  assert.deepEqual(await mine('lan'), { earningIn: 'main', minutes: [], checkedIn: true });
  later(2 * HOUR);
  assert.deepEqual(await total('lan'), { balance: 0, pending: 20 });

  await go('lan', 'out'); // Out of Office earns nothing.
  later(HOUR);
  assert.deepEqual(await total('lan'), { balance: 0, pending: 20 });
  assert.equal((await mine('lan')).earningIn, null);

  // The finished stay survives a restart, and stays out of the team's file.
  await restart();
  assert.deepEqual(await total('lan'), { balance: 0, pending: 20 });
  assert.ok(fs.existsSync(pointsFile));
  assert.equal('points' in JSON.parse(fs.readFileSync(dataFile, 'utf8')), false);
  assert.deepEqual((await view()).settings.rates.map((r) => [r.place, r.perHour]), [['main', 10], ['other', 5], ['wfh', 5], ['out', 0], ['off', 0]]);
});

test('other offices and work from home earn half by default, at rates the admin sets', async (t) => {
  const { api, join, go, total, mine, later, restart, timers } = await setup(t);
  await join('lan', 'mai', 'kim');
  await go('kim', 'other');
  await go('lan', 'wfh');
  await go('mai', 'main');
  later(2 * HOUR); // 11:00
  assert.deepEqual(await total('lan'), { balance: 0, pending: 10 });
  assert.deepEqual(await total('mai'), { balance: 0, pending: 20 });

  assert.deepEqual(await total('kim'), { balance: 0, pending: 10 });

  await restart(); // A running stay is still in its room.
  await go('lan', 'main');
  await go('mai', 'wfh');
  later(2 * HOUR); // 13:00
  assert.deepEqual(await total('lan'), { balance: 0, pending: 30 });
  assert.deepEqual(await total('mai'), { balance: 0, pending: 30 });
  assert.deepEqual(await mine('mai'), {
    earningIn: 'wfh',
    minutes: [{ place: 'main', minutes: 120 }, { place: 'wfh', minutes: 120 }],
    checkedIn: true,
  });

  const { settings } = (await api('GET', '/api/points/admin', undefined, ADMIN)).json;
  assert.equal((await api('PATCH', '/api/points/admin', withRates(settings, { wfh: 1001 }), ADMIN)).status, 400);
  assert.equal((await api('PATCH', '/api/points/admin', withRates(settings, { wfh: 0, other: 20 }), ADMIN)).status, 200);
  assert.equal((await mine('mai')).earningIn, null);
  assert.deepEqual(await total('kim'), { balance: 0, pending: 80 }); // Four hours at the new rate.
  later(HOUR); // 14:00
  assert.deepEqual(await total('mai'), { balance: 0, pending: 20 });

  // Turned on again, the time in between stays uncounted.
  await api('PATCH', '/api/points/admin', withRates(settings, { wfh: 10 }), ADMIN);
  later(HOUR); // 15:00
  assert.deepEqual(await total('mai'), { balance: 0, pending: 50 });
  later(4 * HOUR); // 19:00
  timers();
  assert.deepEqual(await total('mai'), { balance: 80, pending: 0 });
});

test('data saved with one rate and a work from home share becomes a rate for each room', async (t) => {
  const { api, join, go, total, mine, later, restart, stop, pointsFile } = await setup(t);
  await join('lan', 'mai');
  await go('lan', 'main');
  await go('mai', 'wfh');
  await stop();
  const { rates: _, ...settings } = JSON.parse(fs.readFileSync(pointsFile, 'utf8')).settings;
  const saved = JSON.parse(fs.readFileSync(pointsFile, 'utf8'));
  const since = '2026-11-10T09:00:00Z';
  const old = {
    ...saved,
    settings: { ...settings, perHour: 20, wfhPercent: 25, offices: [] },
    minutes: [['lan', 60]],
    homeMinutes: [['lan', 60], ['mai', 60]],
    stays: [['lan', { since }], ['mai', { since, home: true }]],
  };
  fs.writeFileSync(pointsFile, JSON.stringify(old));
  await restart();
  later(HOUR);
  const { settings: now } = (await api('GET', '/api/points/admin', undefined, ADMIN)).json;
  assert.deepEqual(now.rates.map((r: { perHour: number }) => r.perHour), [20, 5, 5, 0, 0]); // Other Office is now like Work from home.
  assert.deepEqual(await total('lan'), { balance: 0, pending: 45 });
  assert.deepEqual(await total('mai'), { balance: 0, pending: 10 });
  assert.equal((await mine('mai')).earningIn, 'wfh');

  // Settings from before Work from home earned anything, with Other Office chosen to earn.
  await stop();
  fs.writeFileSync(pointsFile, JSON.stringify({ ...old, homeMinutes: undefined, settings: { ...settings, perHour: 20, offices: ['other'] } }));
  await restart();
  const { settings: chosen } = (await api('GET', '/api/points/admin', undefined, ADMIN)).json;
  assert.deepEqual(chosen.rates.map((r: { perHour: number }) => r.perHour), [10, 20, 10, 0, 0]);
});

test('the day’s points reach the balance by themselves when office hours end, once', async (t) => {
  const { api, join, as, go, total, mine, later, timers, restart, view, clock } = await setup(t);
  await join('lan', 'mai');
  await go('lan', 'main');
  await go('mai', 'main');
  later(3 * HOUR); // 12:00
  await go('mai', 'off'); // Leaving early keeps what was earned, added with everyone else's.
  later(7 * HOUR - MINUTE); // 18:59
  timers();
  assert.deepEqual(await total('lan'), { balance: 0, pending: 80 });
  assert.deepEqual(await total('mai'), { balance: 0, pending: 30 });

  later(MINUTE); // 19:00
  timers();
  assert.deepEqual(await total('lan'), { balance: 80, pending: 0 }); // The 8-hour cap.
  assert.deepEqual(await total('mai'), { balance: 30, pending: 0 });
  assert.equal((await mine('lan')).minutes[0]!.minutes, 600);

  // Staying late, looking again and a restart add nothing more.
  later(2 * HOUR);
  timers();
  await restart();
  assert.deepEqual(await total('lan'), { balance: 80, pending: 0 });
  assert.equal((await api('POST', '/api/points/claim', {}, as('lan'))).status, 404);

  clock.now = new Date('2026-11-11T05:00:00Z'); // The morning reset closes the day.
  timers();
  later(HOUR);
  assert.deepEqual(await total('lan'), { balance: 80, pending: 0 });
  const day = (await view()).history[0]!;
  assert.equal(day.day, '2026-11-10');
  assert.deepEqual(
    [...day.lines].sort((a, b) => a.username.localeCompare(b.username)),
    [
      { username: 'lan', earned: 80, penalty: 0 },
      { username: 'mai', earned: 30, penalty: 0 },
    ],
  );
});

test('a server that slept through the evening still pays that day, and nothing after the morning reset', async (t) => {
  const { join, go, total, later, timers, clock, view } = await setup(t);
  await join('lan');
  await go('lan', 'main');
  later(HOUR);
  await total('lan');
  clock.now = new Date('2026-11-12T10:00:00Z'); // Thursday: nobody looked since Tuesday 10:00.
  timers();
  assert.deepEqual(await total('lan'), { balance: 80, pending: 0 });
  assert.deepEqual((await view()).history, [{ day: '2026-11-10', lines: [{ username: 'lan', earned: 80, penalty: 0 }] }]);
});

test('data saved when people had to claim keeps its claims, pays the rest, and keeps its history', async (t) => {
  const { join, go, total, later, restart, stop, pointsFile, view } = await setup(t);
  await join('lan');
  await go('lan', 'main');
  later(3 * HOUR);
  await stop();
  const { credited: _, ...saved } = JSON.parse(fs.readFileSync(pointsFile, 'utf8'));
  const old = {
    ...saved,
    settings: { ...saved.settings, claimWindows: [{ from: '12:00', to: '14:00' }] },
    balances: [['lan', 20]],
    claimed: [['lan', 20]],
    history: [{ day: '2026-11-09', lines: [{ username: 'lan', earned: 0, lost: 15, penalty: 0 }] }],
  };
  fs.writeFileSync(pointsFile, JSON.stringify(old));
  await restart();
  assert.deepEqual(await total('lan'), { balance: 20, pending: 10 });
  assert.equal((await view()).history[0]!.lines[0]!.lost, 15);
  later(7 * HOUR); // 19:00
  assert.deepEqual(await total('lan'), { balance: 80, pending: 0 });
});

test('on a workday, someone who never checks in loses points, but never below zero, and a day nobody comes costs nothing', async (t) => {
  const { join, go, total, later, view } = await setup(t);
  await join('lan', 'mai');
  await go('lan', 'main');
  later(3 * HOUR);
  await go('lan', 'off'); // 30 points on the first day, which costs nobody anything.
  later(24 * HOUR); // Wednesday 12:00

  await go('mai', 'out'); // Mai checks in from outside; Lan never does.
  later(24 * HOUR); // Thursday 12:00
  assert.deepEqual(await total('lan'), { balance: 10, pending: 0 });
  assert.deepEqual(await total('mai'), { balance: 0, pending: 0 });
  assert.deepEqual((await view()).history[0], { day: '2026-11-11', lines: [{ username: 'lan', earned: 0, penalty: 20 }] });

  // Nobody checks in on Thursday: a holiday.
  later(24 * HOUR);
  assert.deepEqual(await total('lan'), { balance: 10, pending: 0 });

  // Friday: Mai checks in, Lan doesn't, and Lan's 10 points only go down to zero.
  await go('mai', 'other');
  later(24 * HOUR);
  assert.deepEqual(await total('lan'), { balance: 0, pending: 0 });
});

test('the admin sets what each room earns, and changes balances by hand with a reason', async (t) => {
  const { api, join, go, total, later, view } = await setup(t);
  await join('lan');
  const settings = (await api('GET', '/api/points/admin', undefined, ADMIN)).json.settings;
  assert.deepEqual([settings.start, settings.end], ['07:00', '19:00']);
  assert.equal((await api('PATCH', '/api/points/admin', { ...settings, rates: [{ place: 'gone', perHour: 5 }] }, ADMIN)).status, 400);
  const early = await api('PATCH', '/api/points/admin', { ...settings, start: '04:00' }, ADMIN);
  assert.equal(early.status, 400);
  assert.match(early.json.error, /morning reset \(05:00\)/);
  assert.equal((await api('PATCH', '/api/points/admin', settings)).status, 401);

  await go('lan', 'main');
  later(HOUR);
  await go('lan', 'out');
  // Rooms such as Out of Office can earn too, from when their rate is set.
  later(HOUR);
  await api('PATCH', '/api/points/admin', withRates(settings, { out: 3 }), ADMIN);
  later(HOUR);
  assert.deepEqual(await total('lan'), { balance: 0, pending: 13 });
  assert.equal((await view()).settings.rates.find((r) => r.place === 'out')?.perHour, 3);

  assert.equal((await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 50, reason: 'Fixed the printer' })).status, 401);
  assert.equal((await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 0, reason: 'x' }, ADMIN)).status, 400);
  assert.equal((await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 5, reason: ' ' }, ADMIN)).status, 400);
  assert.equal((await api('POST', '/api/points/admin/adjust', { username: 'nobody', amount: 5, reason: 'x' }, ADMIN)).status, 400);
  assert.equal((await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 50, reason: 'Fixed the printer' }, ADMIN)).status, 200);
  assert.deepEqual(await total('lan'), { balance: 50, pending: 13 });
  await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: -500, reason: 'Oops' }, ADMIN);
  assert.deepEqual(await total('lan'), { balance: 0, pending: 13 });
  assert.deepEqual((await view()).adjustments.map((a) => [a.amount, a.reason]), [[-500, 'Oops'], [50, 'Fixed the printer']]);
});

test('points are in the backup, are checked on restore, and leave with a deleted person', async (t) => {
  const { api, join, go, later, total, view } = await setup(t);
  await join('lan', 'mai');
  await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 40, reason: 'Welcome' }, ADMIN);
  await api('POST', '/api/points/admin/adjust', { username: 'mai', amount: 30, reason: 'Welcome' }, ADMIN);
  await go('mai', 'main');
  later(3 * HOUR);
  await go('mai', 'off');
  later(7 * HOUR); // 19:00
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.deepEqual(new Map(backup.points.balances), new Map([['lan', 40], ['mai', 60]]));
  assert.deepEqual(new Map(backup.points.credited), new Map([['mai', 30]]));

  const broken = { ...backup, points: { ...backup.points, balances: [['stranger', 5]] } };
  const refused = await api('PUT', '/api/admin/data', broken, ADMIN);
  assert.equal(refused.status, 400);
  assert.match(refused.json.error, /reward points/);

  await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 100, reason: 'Later' }, ADMIN);
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  assert.deepEqual(await total('lan'), { balance: 40, pending: 0 });

  assert.equal((await api('DELETE', '/api/admin/users/mai', undefined, ADMIN)).status, 200);
  const after = await view();
  assert.deepEqual(after.board.map((b) => b.username), ['lan']);
  assert.equal(after.adjustments.some((a) => a.username === 'mai'), false);
});
