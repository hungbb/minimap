// Tests the New Year presents through a real Node server: when a box opens, one for each person,
// the points it pays, and that nothing is paid twice or lost when saving fails.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { createCore } from '../core.ts';
import { createApp } from '../server.ts';
import { createNewYear, type NewYearData } from './core.ts';

const ADMIN = { 'x-admin-password': 'secret' };

async function setup(t: TestContext, start = '2027-01-01T00:05:00+07:00') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minimap-newyear-'));
  const dataFile = path.join(dir, 'data.json');
  const clock = { now: new Date(start) };
  const open = async () => {
    const app = createApp({ dataFile, adminPassword: 'secret', timeZone: 'Asia/Ho_Chi_Minh', now: () => clock.now });
    return { app, url: `http://localhost:${await app.start(0)}` };
  };
  let running = await open();
  t.after(async () => {
    await running.app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function api(method: string, route: string, body?: unknown, headers: Record<string, string> = {}) {
    const response = await fetch(running.url + route, {
      method,
      headers: { ...headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, json: (await response.json()) as any };
  }
  async function join(username: string) {
    await api('POST', '/api/admin/users', { username }, ADMIN);
    const { json } = await api('POST', '/api/claim', { username, pin: '1234' });
    return { Authorization: `Bearer ${json.token}` };
  }
  const balance = async (username: string) =>
    (await api('GET', '/api/points')).json.board.find((row: { username: string }) => row.username === username)?.balance ?? 0;
  const restart = async () => {
    await running.app.stop();
    running = await open();
  };
  return { api, join, balance, clock, restart, dir };
}

test('a box opens only between 00:00 and 00:15 in Vietnam', async (t) => {
  const { api, join, clock, balance } = await setup(t);
  const lan = await join('lan');
  const open = () => api('POST', '/api/newyear/open', undefined, lan);
  clock.now = new Date('2026-12-31T23:59:59.999+07:00');
  assert.deepEqual(await open(), { status: 409, json: { error: 'The presents start falling at midnight.' } });
  clock.now = new Date('2027-01-01T00:15:00+07:00');
  assert.deepEqual(await open(), { status: 409, json: { error: 'The presents are gone. See you next year!' } });
  assert.equal(await balance('lan'), 0);
  assert.deepEqual((await api('GET', '/api/newyear/me', undefined, lan)).json, { present: null });
  clock.now = new Date('2027-01-01T00:14:59.999+07:00');
  const { status, json } = await open();
  assert.equal(status, 200);
  assert.ok(json.present.points >= 500 && json.present.points <= 1000 && json.present.wish);
  assert.equal(await balance('lan'), json.present.points);
  assert.equal((await api('GET', '/api/newyear')).json.now, clock.now.toISOString());
});

test('each person gets one present, however often and however fast they ask', async (t) => {
  const { api, join, balance, clock, restart } = await setup(t);
  const lan = await join('lan');
  const an = await join('an');
  const open = (who: Record<string, string>) => api('POST', '/api/newyear/open', undefined, who);
  const all = await Promise.all([open(lan), open(lan), open(lan), open(an)]);
  assert.deepEqual(all.map((r) => r.status), [200, 200, 200, 200]);
  const mine = all[0]!.json;
  assert.deepEqual([all[1]!.json, all[2]!.json], [mine, mine]);
  assert.equal(await balance('lan'), mine.present.points);
  assert.equal(await balance('an'), all[3]!.json.present.points);
  assert.notEqual(all[3]!.json.present.wish, mine.present.wish);
  // After a restart, and after the boxes are gone, it still shows the same present.
  await restart();
  clock.now = new Date('2027-01-01T09:00:00+07:00');
  assert.deepEqual((await open(lan)).json, mine);
  assert.deepEqual((await api('GET', '/api/newyear/me', undefined, lan)).json, mine);
  assert.equal(await balance('lan'), mine.present.points);
});

test('opening needs a login', async (t) => {
  const { api } = await setup(t);
  assert.equal((await api('POST', '/api/newyear/open')).status, 401);
  assert.equal((await api('GET', '/api/newyear/me')).status, 401);
  assert.equal((await api('GET', '/api/newyear/nothing')).status, 404);
});

test('presents are in the backup, checked on the way back, and leave with a deleted person', async (t) => {
  const { api, join } = await setup(t);
  const lan = await join('lan');
  await join('an');
  assert.equal((await api('GET', '/api/admin/data', undefined, ADMIN)).json.newyear, undefined);
  const { json: mine } = await api('POST', '/api/newyear/open', undefined, lan);
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.deepEqual(backup.newyear, { year: 2027, opened: [['lan', mine.present]] });
  for (const opened of [[['ghost', mine.present]], [['lan', { points: 5000, wish: 'Rich' }]], [['lan', { points: 600 }]], 'lots']) {
    assert.equal((await api('PUT', '/api/admin/data', { ...backup, newyear: { year: 2027, opened } }, ADMIN)).status, 400);
  }
  await api('DELETE', '/api/admin/users/lan', undefined, ADMIN);
  assert.equal((await api('GET', '/api/admin/data', undefined, ADMIN)).json.newyear, undefined);
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  const relogged = await api('POST', '/api/login', { username: 'lan', pin: '1234' });
  const again = await api('POST', '/api/newyear/open', undefined, { Authorization: `Bearer ${relogged.json.token}` });
  assert.deepEqual(again.json, mine);
});

test('when saving or paying fails, the box stays closed and can be tried again', async () => {
  const stored: NewYearData[] = [];
  let saveFails = false;
  let payFails = false;
  let paid = 0;
  const { team } = createCore({ saved: null, save: () => {}, adminPassword: 'secret' } as unknown as Parameters<typeof createCore>[0]);
  const newYear = createNewYear({
    saved: null,
    save: (data) => {
      if (saveFails) throw new Error('disk full');
      stored.push(data);
    },
    team: { ...team, player: () => ({ username: 'lan' }) } as unknown as typeof team,
    award: async (_, points) => {
      if (payFails) throw new Error('no wallet');
      paid += points;
    },
    now: () => new Date('2027-01-01T00:01:00+07:00'),
    random: () => 0,
  });
  const call = (method: string, route: string) =>
    newYear.handle({ method, url: new URL(`http://x${route}`), header: () => undefined, body: async () => null } as never);
  const log = console.error;
  console.error = () => {};
  try {
    saveFails = true;
    assert.equal((await call('POST', '/api/newyear/open'))!.status, 500);
    assert.equal(paid, 0);
    saveFails = false;
    payFails = true;
    assert.equal((await call('POST', '/api/newyear/open'))!.status, 500);
    assert.deepEqual(stored.at(-1)!.opened, []);
  } finally {
    console.error = log;
  }
  payFails = false;
  assert.equal((await call('POST', '/api/newyear/open'))!.status, 200);
  assert.equal(paid, 500);
  assert.equal(stored.at(-1)!.opened.length, 1);
});
