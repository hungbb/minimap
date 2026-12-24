// Tests for the Tết wishes API, through a real Node.js server and its data files, and for the
// rules that need a clock or a save the tests control (createTet on its own).
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createApp } from '../server.ts';
import { createTet, type TetData } from './core.ts';
import type { TetView } from '../../shared/tet.ts';
import type { ApiRequest, Team } from '../core.ts';

const ADMIN = { 'x-admin-password': 'secret' };
// Noon in Hà Nội on the third day of the 2027 season.
const IN_SEASON = new Date('2027-01-18T05:00:00Z');
const SEASON_2027 = { start: '2027-01-16', tet: '2027-02-06', end: '2027-02-20' };

async function setup(t: TestContext, now = IN_SEASON) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minimap-tet-'));
  const dataFile = path.join(dir, 'data.json');
  const tetFile = path.join(dir, 'tet.json');
  fs.writeFileSync(path.join(dir, 'index.html'), '<div id="root"></div>');
  const clock = { now };
  const options = { dataFile, publicDir: dir, adminPassword: 'secret', timeZone: 'Asia/Ho_Chi_Minh', now: () => clock.now };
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
  const view = async (): Promise<TetView> => (await api('GET', '/api/tet')).json;
  const hang = (username: string, text: unknown) => api('PUT', '/api/tet/wish', { text }, as(username));
  const stored = (): TetData => JSON.parse(fs.readFileSync(tetFile, 'utf8'));
  // Starting the server runs its timed changes, as its 30-second timer does.
  async function restart() {
    await app.stop();
    app = createApp(options);
    port = await app.start(0);
  }
  return { api, join, as, view, hang, stored, restart, clock, tetFile, dataFile };
}

test('anyone can read the wishes without logging in, newest first', async (t) => {
  const { join, view, hang, clock } = await setup(t);
  await join('lan', 'bob');
  assert.deepEqual(await view(), { season: SEASON_2027, open: true, wishes: [] });
  await hang('lan', 'An khang thịnh vượng!');
  clock.now = new Date(IN_SEASON.getTime() + 60_000);
  await hang('bob', 'Vạn sự như ý');
  const { wishes } = await view();
  assert.deepEqual(wishes, [
    { username: 'bob', text: 'Vạn sự như ý', at: '2027-01-18T05:01:00.000Z' },
    { username: 'lan', text: 'An khang thịnh vượng!', at: '2027-01-18T05:00:00.000Z' },
  ]);
});

test('a member hangs one wish, edits it to the front, and it is kept in its own file', async (t) => {
  const { api, join, view, hang, stored, restart, clock, dataFile } = await setup(t);
  await join('lan', 'bob');
  const first = await hang('lan', '  Năm mới\n vui vẻ  ');
  assert.equal(first.status, 200);
  assert.deepEqual(first.json, { username: 'lan', text: 'Năm mới vui vẻ', at: IN_SEASON.toISOString() });
  clock.now = new Date(IN_SEASON.getTime() + 1000);
  await hang('bob', 'Phát tài');
  clock.now = new Date(IN_SEASON.getTime() + 2000);
  const edited = await hang('lan', 'Sức khoẻ dồi dào');
  assert.equal(edited.json.at, '2027-01-18T05:00:02.000Z');
  assert.deepEqual((await view()).wishes.map((w) => [w.username, w.text]), [['lan', 'Sức khoẻ dồi dào'], ['bob', 'Phát tài']]);
  assert.deepEqual(stored(), {
    season: '2027-02-06',
    wishes: [['lan', { text: 'Sức khoẻ dồi dào', at: '2027-01-18T05:00:02.000Z' }], ['bob', { text: 'Phát tài', at: '2027-01-18T05:00:01.000Z' }]],
  });
  assert.equal(JSON.parse(fs.readFileSync(dataFile, 'utf8')).tet, undefined);
  await restart();
  assert.equal((await view()).wishes.length, 2);
  // Only for people who are logged in.
  assert.deepEqual(await api('PUT', '/api/tet/wish', { text: 'Hi' }), { status: 401, json: { error: 'Please log in again.' } });
});

test('a wish that breaks the rules is refused with what to do', async (t) => {
  const { join, view, hang } = await setup(t);
  await join('lan');
  const refused = async (text: unknown) => {
    const res = await hang('lan', text);
    assert.equal(res.status, 400, JSON.stringify(text));
    return res.json.error;
  };
  assert.equal(await refused('   '), 'Write a wish first.');
  assert.equal(await refused(undefined), 'Write your wish as text.');
  assert.equal(await refused(7), 'Write your wish as text.');
  assert.equal(await refused('x'.repeat(151)), 'Your wish is too long. Keep it to 150 characters.');
  assert.equal(await refused('Chúc\u0000mừng'), 'Your wish has a hidden control character. Type it again without it.');
  assert.deepEqual((await view()).wishes, []);
  assert.equal((await hang('lan', 'ạ'.repeat(150))).status, 200);
});

test('outside the season wishes are closed, and say when they open', async (t) => {
  const { api, join, view, hang, clock } = await setup(t, new Date('2026-12-01T05:00:00Z'));
  await join('lan');
  assert.deepEqual(await view(), { season: null, open: false, opensOn: '2027-01-16', wishes: [] });
  assert.deepEqual(await hang('lan', 'Too early'), { status: 409, json: { error: 'Wishes open on 16 Jan.' } });
  // Logging in still comes first.
  assert.equal((await api('PUT', '/api/tet/wish', { text: 'x' })).status, 401);
  // After the last season in the table there is no next one.
  clock.now = new Date('2036-03-01T05:00:00Z');
  assert.deepEqual(await view(), { season: null, open: false, wishes: [] });
  assert.deepEqual((await hang('lan', 'x')).json, { error: 'Wishes are closed for now.' });
});

test('the team’s time zone decides when wishes open, not the server’s clock', async (t) => {
  // 23:30 on 15 Jan in UTC is already 06:30 on 16 Jan in Hà Nội.
  const { join, view, hang, clock } = await setup(t, new Date('2027-01-15T23:30:00Z'));
  await join('lan');
  assert.equal((await view()).open, true);
  assert.equal((await hang('lan', 'Mở hàng!')).status, 200);
  // 16:59 UTC on 20 Feb is 23:59 in Hà Nội, the season's last minute; a minute later it's over.
  clock.now = new Date('2027-02-20T16:59:00Z');
  assert.equal((await view()).wishes.length, 1);
  clock.now = new Date('2027-02-20T17:00:00Z');
  assert.deepEqual(await view(), { season: null, open: false, opensOn: '2028-01-05', wishes: [] });
});

test('when the season ends the wishes are hidden at once, then deleted by the timed changes', async (t) => {
  const { join, view, hang, stored, restart, clock } = await setup(t);
  await join('lan');
  await hang('lan', 'Tết vui');
  clock.now = new Date('2027-02-21T03:00:00Z');
  assert.deepEqual((await view()).wishes, []);
  // Still in the file until the timed changes run (the server runs them when it starts).
  assert.equal(stored().wishes.length, 1);
  await restart();
  assert.deepEqual(stored(), { season: '', wishes: [] });
  // Next year starts bare, and nothing from last year comes back.
  clock.now = new Date('2028-01-06T03:00:00Z');
  assert.deepEqual(await view(), { season: { start: '2028-01-05', tet: '2028-01-26', end: '2028-02-09' }, open: true, wishes: [] });
  assert.deepEqual((await hang('lan', 'Năm mới')).json.text, 'Năm mới');
  assert.equal(stored().season, '2028-01-26');
});

test('a member takes their own wish down, and the admin can take down anyone’s', async (t) => {
  const { api, join, as, view, hang } = await setup(t);
  await join('lan', 'Bob', '__proto__');
  await hang('lan', 'Một');
  await hang('Bob', 'Hai');
  await hang('__proto__', 'Ba');
  assert.equal((await view()).wishes.length, 3);

  assert.equal((await api('DELETE', '/api/tet/wish')).status, 401);
  assert.deepEqual(await api('DELETE', '/api/tet/wish', undefined, as('lan')), { status: 200, json: { removed: true } });
  // Again changes nothing, so a double tap is fine.
  assert.deepEqual(await api('DELETE', '/api/tet/wish', undefined, as('lan')), { status: 200, json: { removed: false } });

  assert.equal((await api('DELETE', '/api/tet/wish/bob')).status, 401);
  assert.equal((await api('DELETE', '/api/tet/wish/bob', undefined, { 'x-admin-password': 'wrong' })).status, 401);
  assert.deepEqual(await api('DELETE', '/api/tet/wish/ghost', undefined, ADMIN), { status: 404, json: { error: 'That username does not exist.' } });
  assert.equal((await api('DELETE', '/api/tet/wish/%E0%A4', undefined, ADMIN)).status, 400);
  // Any spelling of the username, as on the admin page.
  assert.deepEqual(await api('DELETE', '/api/tet/wish/bob', undefined, ADMIN), { status: 200, json: { removed: true } });
  assert.deepEqual((await view()).wishes.map((w) => w.username), ['__proto__']);
  assert.deepEqual(await api('DELETE', '/api/tet/wish/__proto__', undefined, ADMIN), { status: 200, json: { removed: true } });
  assert.deepEqual((await view()).wishes, []);
  assert.equal((await api('GET', '/api/tet/nothing')).status, 404);
});

test('wishes go into the backup under tet, are checked on restore, and leave with deleted people', async (t) => {
  const { api, join, view, hang, stored } = await setup(t);
  assert.equal((await api('GET', '/api/admin/data', undefined, ADMIN)).json.tet, undefined);
  await join('lan', 'bob');
  await hang('lan', 'Một');
  await hang('bob', 'Hai');
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.equal(backup.tet.season, '2027-02-06');
  assert.deepEqual(backup.tet.wishes.map((pair: [string]) => pair[0]), ['lan', 'bob']);

  for (const broken of [
    { season: 'soon', wishes: [] },
    { season: '2027-02-06', wishes: [['ghost', { text: 'Boo', at: IN_SEASON.toISOString() }]] },
    { season: '2027-02-06', wishes: [['lan', { text: 'a', at: 'x' }]] },
    { season: '2027-02-06', wishes: [['lan', { text: 'x'.repeat(151), at: IN_SEASON.toISOString() }]] },
    { season: '2027-02-06', wishes: [['lan', { text: 'a', at: IN_SEASON.toISOString() }], ['lan', { text: 'b', at: IN_SEASON.toISOString() }]] },
  ]) {
    const res = await api('PUT', '/api/admin/data', { ...backup, tet: broken }, ADMIN);
    assert.equal(res.status, 400, JSON.stringify(broken));
    assert.match(res.json.error, /^That backup can't be imported: /);
  }
  assert.equal((await view()).wishes.length, 2);

  assert.equal((await api('DELETE', '/api/admin/users/bob', undefined, ADMIN)).status, 200);
  assert.deepEqual((await view()).wishes.map((w) => w.username), ['lan']);
  assert.deepEqual(stored().wishes.map(([username]) => username), ['lan']);
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  assert.deepEqual((await view()).wishes.map((w) => w.text).sort(), ['Hai', 'Một']);
  // A backup from before wishes has none.
  const { tet: _tet, ...older } = backup;
  assert.equal((await api('PUT', '/api/admin/data', older, ADMIN)).status, 200);
  assert.deepEqual((await view()).wishes, []);
});

// ---- createTet on its own ----------------------------------------------------------------------

function team(username = 'lan', members = ['lan', 'bob', '__proto__']): Team {
  return {
    player: () => ({ username, pinVersion: 1 }),
    members: () => members,
    sign: () => '',
    requireAdmin: () => {},
    places: () => [],
    resetAt: () => '05:00',
    whereabouts: () => [],
  };
}

function request(method: string, address: string, body: unknown = {}): ApiRequest {
  return { method, url: new URL(`http://x${address}`), header: () => undefined, readJson: async () => body as Record<string, unknown> };
}

test('a wish whose save fails is undone, and the reply says so', async () => {
  let fail = false;
  const views: TetView[] = [];
  const tet = createTet({
    saved: null,
    save: () => {
      if (fail) throw new Error('disk full');
    },
    team: team(),
    onChange: (view) => views.push(view),
    now: () => IN_SEASON,
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  assert.equal((await tet.handle(request('PUT', '/api/tet/wish', { text: 'Một' })))?.status, 200);
  fail = true;
  const failed = await tet.handle(request('PUT', '/api/tet/wish', { text: 'Hai' }));
  assert.equal(failed?.status, 500);
  assert.equal((await tet.handle(request('DELETE', '/api/tet/wish')))?.status, 500);
  assert.deepEqual(tet.view().wishes.map((w) => w.text), ['Một']);
  assert.equal(views.length, 1);
});

test('two quick edits behind a slow save are kept in order, and the last one wins', async () => {
  let release = () => {};
  const saves: TetData[] = [];
  let clock = IN_SEASON.getTime();
  const tet = createTet({
    saved: null,
    save: async (data) => {
      saves.push(structuredClone(data));
      if (saves.length === 1) await new Promise<void>((done) => (release = done));
    },
    team: team('__proto__'),
    now: () => new Date(clock++),
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const first = tet.handle(request('PUT', '/api/tet/wish', { text: 'Một' }));
  const second = tet.handle(request('PUT', '/api/tet/wish', { text: 'Hai' }));
  await new Promise((done) => setTimeout(done, 10));
  assert.equal(saves.length, 1);
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal((a?.body as { text: string }).text, 'Một');
  assert.equal((b?.body as { text: string }).text, 'Hai');
  assert.deepEqual(saves.map((s) => s.wishes.map(([name, w]) => [name, w.text])), [[['__proto__', 'Một']], [['__proto__', 'Hai']]]);
  assert.deepEqual(tet.view().wishes.map((w) => [w.username, w.text]), [['__proto__', 'Hai']]);
  assert.equal(Object.getPrototypeOf({}), Object.prototype);
});

test('a take-down sent while a hang is still saving takes that wish down, and an empty one saves nothing', async () => {
  let release = () => {};
  const saves: TetData[] = [];
  const tet = createTet({
    saved: { season: SEASON_2027.tet, wishes: [['bob', { text: 'Của Bob', at: '2027-01-17T00:00:00.000Z' }]] },
    save: async (data) => {
      saves.push(structuredClone(data));
      if (saves.length === 1) await new Promise<void>((done) => (release = done));
    },
    team: team(),
    now: () => IN_SEASON,
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  // The admin's take-down of Bob's wish is saving slowly, so Lan's hang waits in the queue,
  // not yet applied, when Lan's take-down arrives.
  const adminTakeDown = tet.handle(request('DELETE', '/api/tet/wish/bob'));
  await new Promise((done) => setTimeout(done, 10));
  const hung = tet.handle(request('PUT', '/api/tet/wish', { text: 'Một' }));
  await new Promise((done) => setTimeout(done, 10));
  const takenDown = tet.handle(request('DELETE', '/api/tet/wish'));
  await new Promise((done) => setTimeout(done, 10));
  release();
  assert.deepEqual((await adminTakeDown)?.body, { removed: true });
  assert.equal((await hung)?.status, 200);
  assert.deepEqual((await takenDown)?.body, { removed: true });
  assert.deepEqual(tet.view().wishes, []);
  assert.deepEqual(saves.at(-1)?.wishes, []);

  // Nothing left to take down: no save, and the reply says so.
  const count = saves.length;
  assert.deepEqual((await tet.handle(request('DELETE', '/api/tet/wish')))?.body, { removed: false });
  assert.equal(saves.length, count);
});

test('tick deletes a past season’s wishes once, and tells open maps when a season opens', async () => {
  const clock = { now: new Date('2027-02-20T10:00:00Z') };
  const saves: TetData[] = [];
  const views: TetView[] = [];
  const tet = createTet({
    saved: { season: '2027-02-06', wishes: [['bob', { text: 'Còn đây', at: '2027-02-01T00:00:00.000Z' }]] },
    save: (data) => void saves.push(structuredClone(data)),
    team: team(),
    onChange: (view) => views.push(view),
    now: () => clock.now,
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  await tet.tick();
  assert.deepEqual([saves.length, views.length], [0, 0]);
  clock.now = new Date('2027-02-21T00:00:00Z');
  await tet.tick();
  assert.deepEqual(saves, [{ season: '', wishes: [] }]);
  assert.deepEqual(views, [{ season: null, open: false, opensOn: '2028-01-05', wishes: [] }]);
  await tet.tick();
  assert.equal(saves.length, 1);
  // Opening needs no save, only word to the open maps.
  clock.now = new Date('2028-01-05T01:00:00Z');
  await tet.tick();
  assert.equal(saves.length, 1);
  assert.equal(views.length, 2);
  assert.equal(views[1]!.open, true);
});

test('a damaged file keeps only the wishes that keep to the rules', () => {
  const tet = createTet({
    saved: {
      season: '2027-02-06',
      wishes: [
        ['lan', { text: 'Tốt', at: '2027-01-17T00:00:00Z' }],
        ['bob', { text: '  untrimmed ', at: '2027-01-17T00:00:00Z' }],
        ['__proto__', { text: 'Ok', at: 'never' }],
        'junk',
      ] as unknown as TetData['wishes'],
    },
    save: () => {},
    team: team(),
    now: () => IN_SEASON,
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  assert.deepEqual(tet.view().wishes, [{ username: 'lan', text: 'Tốt', at: '2027-01-17T00:00:00.000Z' }]);
});
