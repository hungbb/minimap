// Tests for the Christmas presents, through a real Node.js server and its data files, and for
// the failures that need a save or a wallet the tests control (createPresent on its own).
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createApp } from '../server.ts';
import { createPresent, type PresentData, type PresentOptions } from './core.ts';
import { MIN_BOXES, MAX_BOXES, MAX_GAP_MINUTES, presentSeason, type PresentView } from '../../shared/present.ts';
import type { ApiRequest, Team } from '../core.ts';

const ADMIN = { 'x-admin-password': 'secret' };
// Tuesday 10:00 in Hà Nội: office hours, so the day's points aren't in the balances yet.
const TEN = new Date('2026-12-22T03:00:00Z');
const later = (minutes: number, from = TEN) => new Date(from.getTime() + minutes * 60_000);

async function setup(t: TestContext, now = TEN) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minimap-present-'));
  const clock = { now };
  const options = { dataFile: path.join(dir, 'data.json'), publicDir: dir, adminPassword: 'secret', timeZone: 'Asia/Ho_Chi_Minh', now: () => clock.now };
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
      assert.equal((await api('POST', '/api/admin/users', { username }, ADMIN)).status, 201);
      tokens.set(username, (await api('POST', '/api/claim', { username, pin: '1234' })).json.token);
    }
  }
  const as = (username: string) => ({ Authorization: `Bearer ${tokens.get(username)}` });
  const view = async (): Promise<PresentView> => (await api('GET', '/api/present')).json;
  const open = (username: string, box: unknown) => api('POST', '/api/present/open', { box }, as(username));
  const balance = async (username: string): Promise<number> =>
    (await api('GET', '/api/points')).json.board.find((b: { username: string }) => b.username === username).balance;
  // Starting the server runs its timed changes, as its 30-second timer does.
  async function restart() {
    await app.stop();
    app = createApp(options);
    port = await app.start(0);
    await new Promise((done) => setTimeout(done, 20));
  }
  return { api, join, as, view, open, balance, restart, clock, dir };
}

test('a box pays the points earned but not received yet plus 100, once, and they are not added again', async (t) => {
  const { api, join, as, view, open, balance, restart, clock } = await setup(t);
  await join('lan', 'bob');
  const main = (await api('GET', '/api/state')).json.places[0].id;
  await api('PATCH', '/api/me', { place: main }, as('lan'));
  clock.now = later(90);
  await restart();
  const { boxes } = await view();
  assert.equal(boxes.length, 2, 'no more boxes than people without one');
  // An hour and a half at 10 points an hour.
  const res = await open('lan', boxes[0]);
  assert.equal(res.status, 200);
  assert.deepEqual([res.json.points, res.json.waiting], [115, 15]);
  assert.deepEqual(res.json.view, { open: true, boxes: [boxes[1]], opened: ['lan'] });
  assert.equal(await balance('lan'), 115);

  assert.deepEqual(await open('lan', boxes[1]), { status: 409, json: { error: 'You already opened your present. The rest are for your teammates.' } });
  assert.deepEqual(await open('bob', boxes[0]), { status: 409, json: { error: 'Someone else just opened that one. Look for another.' } });
  assert.equal((await open('bob', { nope: 1 })).status, 400);
  assert.equal((await api('POST', '/api/present/open', { box: boxes[1] })).status, 401);
  await restart();
  assert.equal((await open('lan', boxes[1])).status, 409, 'still opened after a restart');
  const bob = await open('bob', boxes[1]);
  assert.deepEqual([bob.json.points, bob.json.waiting], [100, 0]);
  assert.equal(await balance('lan'), 115);
  // Office hours end at 19:00: nine more hours, capped at 8 hours that day, less the 15 already paid.
  clock.now = later(9 * 60 + 5);
  await restart();
  assert.equal(await balance('lan'), 180);
});

test('a box also pays the points never claimed on past days, once, and only to the one who opened it', async (t) => {
  const { api, join, view, open, balance, restart, clock, dir } = await setup(t);
  await join('lan', 'bob');
  await restart();
  // Days from when people had to claim their points, as they are stored.
  const file = path.join(dir, 'points.json');
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  backup.points = {
    ...JSON.parse(fs.readFileSync(file, 'utf8')),
    history: [
      { day: '2026-12-21', lines: [{ username: 'lan', earned: 0, lost: 56, penalty: 0 }, { username: 'bob', earned: 0, lost: 30, penalty: 0 }] },
      { day: '2026-12-18', lines: [{ username: 'lan', earned: 0, penalty: 20 }] },
      { day: '2026-12-16', lines: [{ username: 'lan', earned: 40, lost: 40, penalty: 0 }] },
    ],
  };
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  const res = await open('lan', (await view()).boxes[0]);
  assert.deepEqual([res.status, res.json.points, res.json.waiting], [200, 196, 96]);
  assert.equal(await balance('lan'), 196);
  const history = async () => (await api('GET', '/api/points')).json.history;
  assert.deepEqual(await history(), [
    { day: '2026-12-21', lines: [{ username: 'lan', earned: 56, penalty: 0 }, { username: 'bob', earned: 0, lost: 30, penalty: 0 }] },
    { day: '2026-12-18', lines: [{ username: 'lan', earned: 0, penalty: 20 }] },
    { day: '2026-12-16', lines: [{ username: 'lan', earned: 80, penalty: 0 }] },
  ]);
  assert.equal(await balance('bob'), 0);
  // Next Christmas there is nothing left to pay again.
  clock.now = new Date('2027-12-22T03:00:00Z');
  await restart();
  const before = await balance('lan');
  const again = await open('lan', (await view()).boxes[0]);
  assert.deepEqual([again.json.points, again.json.waiting], [100, 0]);
  assert.equal(await balance('lan'), before + 100);
});

test('someone who opened a present before it paid past days gets those points once, with no second bonus', async (t) => {
  const { api, join, view, open, balance, restart, dir } = await setup(t);
  await join('lan', 'bob');
  await restart();
  assert.equal((await open('lan', (await view()).boxes[0])).json.points, 100);
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  backup.points = {
    ...JSON.parse(fs.readFileSync(path.join(dir, 'points.json'), 'utf8')),
    history: [{ day: '2026-12-21', lines: [{ username: 'lan', earned: 0, lost: 56, penalty: 0 }, { username: 'bob', earned: 0, lost: 30, penalty: 0 }] }],
  };
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  for (let i = 0; i < 2; i++) {
    await restart();
    assert.equal(await balance('lan'), 156);
    assert.equal(await balance('bob'), 0, 'bob has not opened one yet');
  }
  assert.deepEqual((await api('GET', '/api/points')).json.history[0].lines, [
    { username: 'lan', earned: 56, penalty: 0 },
    { username: 'bob', earned: 0, lost: 30, penalty: 0 },
  ]);
});

test('quick double clicks and two people on one box pay once', async (t) => {
  const { join, view, open, balance, restart } = await setup(t);
  await join('lan', 'bob', 'mai');
  await restart();
  const { boxes } = await view();
  const twice = await Promise.all([open('lan', boxes[0]), open('lan', boxes[1])]);
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await balance('lan'), 100);
  const left = (await view()).boxes[0];
  const race = await Promise.all([open('bob', left), open('mai', left)]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
});

test('presents drop only in December, and go into the backup', async (t) => {
  const { api, join, view, open, clock, restart } = await setup(t, new Date('2026-11-30T16:59:00Z'));
  await join('lan', 'bob');
  await restart();
  assert.deepEqual(await view(), { open: false, boxes: [], opened: [] });
  assert.equal((await open('lan', 'x')).json.error, 'Presents only drop in December.');
  // A minute later it is 1 December in Hà Nội.
  clock.now = new Date('2026-11-30T17:00:00Z');
  await restart();
  assert.equal((await view()).boxes.length, 2);
  await open('lan', (await view()).boxes[0]);

  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.deepEqual(backup.present.opened.map((p: [string]) => p[0]), ['lan']);
  const broken = { ...backup, present: { ...backup.present, opened: [['ghost', clock.now.toISOString()]] } };
  assert.equal((await api('PUT', '/api/admin/data', broken, ADMIN)).status, 400);
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  assert.deepEqual((await view()).opened, ['lan']);
  await api('DELETE', '/api/admin/users/lan', undefined, ADMIN);
  assert.deepEqual((await view()).opened, []);

  clock.now = new Date('2026-12-31T17:00:00Z');
  assert.equal((await view()).open, false);
  clock.now = new Date('2027-12-01T03:00:00Z');
  await restart();
  assert.equal((await view()).opened.length, 0, 'everyone gets another one next year');
});

/** The feature alone, with a big team. */
function alone(options: Partial<PresentOptions> = {}) {
  const clock = { now: TEN };
  const members = Array.from({ length: 20 }, (_, i) => `m${i}`);
  const saves: PresentData[] = [];
  const team = { members: () => members, player: () => ({ username: 'm0' }) } as unknown as Team;
  const present = createPresent({
    saved: null,
    save: (data) => void saves.push(structuredClone(data)),
    team,
    wallet: { creditWithBonus: async () => 0, payMissed: async () => {} },
    now: () => clock.now,
    timeZone: 'Asia/Ho_Chi_Minh',
    ...options,
  });
  const open = (box: string) =>
    present.handle({ method: 'POST', url: new URL('http://x/api/present/open'), header: () => undefined, readJson: async () => ({ box }) } as ApiRequest);
  return { present, clock, saves, open };
}

test('boxes drop one at a time after the first few, up to the most the map holds', async () => {
  const { present, clock, saves, open } = alone();
  await present.tick();
  assert.equal(present.view().boxes.length, MIN_BOXES);
  await present.tick();
  assert.equal(saves.length, 1, 'nothing due, nothing saved');
  clock.now = later(MAX_GAP_MINUTES);
  await present.tick();
  assert.ok(present.view().boxes.length > MIN_BOXES);
  // A night with nobody looking fills the map, and no further.
  clock.now = later(600);
  await present.tick();
  assert.equal(present.view().boxes.length, MAX_BOXES);
  // Opening one on a full map doesn't make the next pop up at once.
  assert.equal((await open(present.view().boxes[0]!))!.status, 200);
  await present.tick();
  assert.equal(present.view().boxes.length, MAX_BOXES - 1);
});

test('there is always a box while someone still needs one, however fast they are opened', async () => {
  let who = '';
  const members = Array.from({ length: 20 }, (_, i) => `m${i}`);
  const { present, open } = alone({ team: { members: () => members, player: () => ({ username: who }) } as unknown as Team });
  await present.tick();
  for (const [i, name] of members.entries()) {
    who = name;
    const { boxes } = present.view();
    assert.equal(boxes.length, Math.min(MIN_BOXES, members.length - i), `boxes for ${name}`);
    assert.equal((await open(boxes[0]!))!.status, 200);
  }
  assert.deepEqual(present.view().boxes, [], 'none left over once everyone has had one');
});

test('a present that cannot be paid out or saved stays on the map', async () => {
  const failing = alone({ wallet: { creditWithBonus: async () => { throw new Error('disk full'); }, payMissed: async () => {} } });
  await failing.present.tick();
  const before = failing.present.view();
  const { error } = console;
  console.error = () => {};
  try {
    assert.equal((await failing.open(before.boxes[0]!))!.status, 500);
  } finally {
    console.error = error;
  }
  assert.deepEqual(failing.present.view(), before);
  assert.deepEqual(failing.saves.at(-1)!.opened, []);
});

test('only December is a Christmas', () => {
  assert.equal(presentSeason('2026-12-01'), '2026');
  assert.equal(presentSeason('2026-12-31'), '2026');
  assert.equal(presentSeason('2027-01-01'), '');
});
