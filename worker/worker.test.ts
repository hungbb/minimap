// Runs the real Worker and Durable Object in workerd, Cloudflare's runtime, using the
// settings in wrangler.jsonc. The API's rules are tested in server/server.test.ts, so
// these cover what only the Worker does.

import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createTestHarness, experimental_readRawConfig } from 'wrangler';
import { MAX_BODY } from '../server/core.ts';
import { presentSeason } from '../shared/present.ts';
import { closedText, TET_DAYS, tetSeasonOn } from '../shared/tet.ts';
import type { TeamState, TeamUser } from '../shared/types.ts';

const ADMIN = { 'x-admin-password': 'secret' };
const PAGE = '<div id="root"></div>';
const ROOT = path.join(import.meta.dirname, '..');

// A morning reset 12 hours away, so that none happens in the middle of a test.
function distantResetAt(): string {
  return new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString().slice(11, 16);
}

function workerConfig(dir: string, vars: Record<string, string>) {
  // `build` is left out because these tests use a small page instead of the built ones.
  const { build: _build, ...config } = experimental_readRawConfig({ config: path.join(ROOT, 'wrangler.jsonc') }).rawConfig;
  return {
    ...config,
    main: path.join(ROOT, 'worker', 'index.ts'),
    assets: { ...config.assets, directory: path.join(dir, 'dist') },
    vars: { TZ: 'UTC', RESET_AT: distantResetAt(), ...vars },
  };
}

async function setup(t: TestContext, vars: Record<string, string> = { ADMIN_PASSWORD: 'secret' }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minimap-worker-'));
  fs.mkdirSync(path.join(dir, 'dist', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'dist', 'index.html'), PAGE);
  fs.writeFileSync(path.join(dir, 'dist', 'assets', 'app-abc.js'), 'console.log(1)');

  // The root is the empty folder, so a real .env or .dev.vars can't change the settings.
  const server = createTestHarness({ root: dir, workers: [{ config: workerConfig(dir, vars) }] });
  const { url } = await server.listen();
  const stopListening = new AbortController();
  t.after(async () => {
    stopListening.abort();
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function api(method: string, address: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(new URL(address, url), {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, headers: res.headers, json, text };
  }

  // Adds a person who has claimed their username, and returns their login token.
  async function join(username: string): Promise<string> {
    assert.equal((await api('POST', '/api/admin/users', { username }, ADMIN)).status, 201);
    return (await api('POST', '/api/claim', { username, pin: '1234' })).json.token;
  }
  const me = (token: string, body: unknown) => api('PATCH', '/api/me', body, { Authorization: `Bearer ${token}` });
  const person = async (username: string): Promise<TeamUser | undefined> => {
    const state = (await api('GET', '/api/state')).json as TeamState;
    return state.users.find((u) => u.username === username);
  };
  // Throws away the running object, as Cloudflare does when nobody has used it for a while.
  const evict = () => server.getWorker().evictDurableObject('MINIMAP', { name: 'team' });

  // The same, but open maps stay connected, as when Cloudflare lets a quiet object sleep.
  const hibernate = () => server.getWorker().evictDurableObject('MINIMAP', { name: 'team', webSockets: 'hibernate' });

  const events = () => openEvents(stopListening.signal, url);

  return { server, url, dir, api, join, me, person, evict, hibernate, events };
}

const socketUrl = (url: URL) => new URL('/api/events', url.href.replace(/^http/, 'ws')).href;

// Listens as an open map does. It gives up after 20 seconds, so an update that never comes fails the test.
async function openEvents(signal: AbortSignal, url: URL) {
  const socket = new WebSocket(socketUrl(url));
  const received: string[] = [];
  let wake = () => {};
  socket.addEventListener('message', ({ data }) => {
    received.push(String(data));
    wake();
  });
  signal.addEventListener('abort', () => socket.close());
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', () => reject(new Error('The live updates could not be opened.')));
  });

  async function nextText(): Promise<string> {
    const deadline = AbortSignal.timeout(20 * 1000);
    while (!received.length) {
      await new Promise<void>((resolve, reject) => {
        wake = resolve;
        deadline.addEventListener('abort', () => reject(new Error('No live update came.')));
      });
    }
    return received.shift()!;
  }
  async function nextEvent(name: string): Promise<any> {
    for (;;) {
      const text = await nextText();
      if (text === 'pong') continue;
      const { event, data } = JSON.parse(text);
      if (event === name) return data;
    }
  }
  const nextState = (): Promise<TeamState> => nextEvent('state');
  return { socket, nextText, nextState, nextEvent };
}

test('every page serves the React app, built files come from the assets, and the rest is 404', async (t) => {
  const { api } = await setup(t);
  for (const page of ['/', '/me', '/account', '/admin', '/vote', '/points']) {
    const res = await api('GET', page);
    assert.equal(res.status, 200, page);
    assert.equal(res.text, PAGE, page);
  }
  assert.equal((await api('GET', '/assets/app-abc.js')).text, 'console.log(1)');

  const missing = await api('GET', '/nope');
  assert.equal(missing.status, 404);
  assert.equal(missing.text, 'Not found');
});

test('the API explains that it needs ADMIN_PASSWORD, while the pages still load', async (t) => {
  const { api } = await setup(t, {});
  const res = await api('GET', '/api/state');
  assert.equal(res.status, 500);
  assert.match(res.json.error, /ADMIN_PASSWORD/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal((await api('GET', '/me')).status, 200);
});

test('requests reach the shared API, with its status codes and headers', async (t) => {
  const { api, join, me, person } = await setup(t);
  assert.equal((await api('POST', '/api/admin/users', { username: 'a' })).status, 401);
  assert.equal((await api('GET', '/api/nope')).status, 404);

  const token = await join('a');
  assert.equal((await me(token, { place: 'main', status: 'Hello' })).status, 200);
  assert.equal((await person('a'))?.status, 'Hello');

  for (let i = 0; i < 5; i++) await api('GET', '/api/admin/check', undefined, { 'x-admin-password': 'nope' });
  const locked = await api('GET', '/api/admin/check', undefined, ADMIN);
  assert.equal(locked.status, 429);
  assert.ok(Number(locked.headers.get('retry-after')) > 0);
});

test('a body that is not a JSON object is refused', async (t) => {
  const { url } = await setup(t);
  for (const body of ['{nope', '[1]', 'null']) {
    const res = await fetch(new URL('/api/admin/users', url), { method: 'POST', headers: ADMIN, body });
    assert.equal(res.status, 400, body);
    assert.equal(((await res.json()) as { error: string }).error, 'Invalid JSON.', body);
  }
});

test('a body that is too large is refused, even when it does not say its size', async (t) => {
  const { url } = await setup(t);
  const body = JSON.stringify({ username: 'a'.repeat(MAX_BODY) });

  const sized = await fetch(new URL('/api/admin/users', url), { method: 'POST', headers: ADMIN, body });
  assert.equal(sized.status, 413);

  const unsized = await fetch(new URL('/api/admin/users', url), {
    method: 'POST',
    headers: ADMIN,
    body: new Blob([body]).stream(),
    duplex: 'half',
  } as RequestInit);
  assert.equal(unsized.status, 413);
});

test('data and logins survive the object being thrown away', async (t) => {
  const { join, me, person, evict } = await setup(t);
  const token = await join('a');
  assert.equal((await me(token, { place: 'main', status: 'Still here' })).status, 200);

  await evict();

  assert.equal((await person('a'))?.status, 'Still here');
  assert.equal((await me(token, { status: 'Back' })).status, 200);
  assert.equal((await person('a'))?.status, 'Back');
});

test('live updates start with the current state and then follow every change', async (t) => {
  const { events, join, me } = await setup(t);
  const token = await join('a');

  const live = await events();
  assert.equal((await live.nextState()).users[0]!.status, '');

  const update = live.nextState();
  await me(token, { status: 'Live' });
  assert.equal((await update).users[0]!.status, 'Live');
});

test('open maps stay connected while the object sleeps, and hear about the next change', async (t) => {
  const { events, join, me, hibernate } = await setup(t);
  const token = await join('a');
  const live = await events();
  await live.nextEvent('present'); // The last of the first updates.

  await hibernate();
  live.socket.send('ping');
  assert.equal(await live.nextText(), 'pong');

  assert.equal((await me(token, { status: 'Awake' })).status, 200);
  assert.equal((await live.nextState()).users[0]!.status, 'Awake');
  assert.equal(live.socket.readyState, WebSocket.OPEN);
});

test('an alarm set before the object slept still reaches the maps that are open', async (t) => {
  const { events, join, me, hibernate } = await setup(t);
  const token = await join('a');
  const live = await events();
  await me(token, { place: 'main', scheduled: { at: new Date(Date.now() + 2000).toISOString(), status: 'Dentist' } });
  await hibernate();
  let user: TeamUser;
  do user = (await live.nextState()).users[0]!;
  while (user.place !== 'out');
  assert.equal(user.status, 'Dentist');
});

test('wrong passwords still lock the admin page after the object slept', async (t) => {
  const { api, evict } = await setup(t);
  const guess = () => api('GET', '/api/admin/check', undefined, { 'x-admin-password': 'nope' });
  for (let i = 0; i < 3; i++) assert.equal((await guess()).status, 401);
  await evict();
  for (let i = 0; i < 2; i++) assert.equal((await guess()).status, 401);
  await evict();
  assert.equal((await api('GET', '/api/admin/check', undefined, ADMIN)).status, 429);
});

test('live updates open only for our own pages, and pages from before WebSockets are told to wait', async (t) => {
  const { url } = await setup(t);
  const opens = (origin: string) =>
    new Promise<boolean>((resolve) => {
      // Node.js can set headers here, which browsers can't.
      const socket = new WebSocket(socketUrl(url), { headers: { origin } } as unknown as string[]);
      socket.addEventListener('open', () => (socket.close(), resolve(true)));
      socket.addEventListener('error', () => resolve(false));
    });
  assert.equal(await opens(url.origin), true);
  assert.equal(await opens('https://elsewhere.example'), false);

  const old = await fetch(new URL('/api/events', url));
  assert.equal(old.headers.get('content-type'), 'text/event-stream');
  assert.equal(await old.text(), 'retry: 3600000\n\n');
});

test('an alarm moves someone at the scheduled time, with no request to wake the object', async (t) => {
  const { events, join, me } = await setup(t);
  const token = await join('a');
  await me(token, { place: 'main' });

  // Only the alarm can send this update: the regular wakes for open maps are minutes apart.
  const live = await events();
  await live.nextState();
  const at = new Date(Date.now() + 1000).toISOString();
  const update = live.nextState();
  assert.equal((await me(token, { scheduled: { at, status: 'Dentist' } })).status, 200);
  assert.equal((await update).users[0]!.scheduled?.at, at);

  const moved = await live.nextState();
  assert.equal(moved.users[0]!.place, 'out');
  assert.equal(moved.users[0]!.status, 'Dentist');
  assert.equal(moved.users[0]!.scheduled, null);
});

test(
  'the morning reset that passed while the object was asleep runs when it wakes',
  // The two reset times below land on different dates except in the last minute of the day.
  { skip: new Date().toISOString().slice(11, 16) === '23:59' && 'too close to midnight' },
  async (t) => {
    const { server, dir, join, me, person } = await setup(t, { ADMIN_PASSWORD: 'secret', RESET_AT: '23:59' });
    await me(await join('a'), { place: 'main', status: 'Yesterday' });

    // Today's reset hasn't happened at 23:59. Moving it to 00:00 means it was missed.
    await server.update({
      root: dir,
      workers: [{ config: workerConfig(dir, { ADMIN_PASSWORD: 'secret', RESET_AT: '00:00' }) }],
    });

    const user = await person('a');
    assert.equal(user?.place, null);
    assert.equal(user?.status, '');
  },
);

test('basketball round tickets and rankings survive Durable Object eviction and backup restore', async (t) => {
  const { api, join, evict } = await setup(t);
  const token = await join('hooper');
  assert.equal((await api('POST', '/api/basketball/round')).status, 401);
  const round = await api('POST', '/api/basketball/round', {}, { Authorization: `Bearer ${token}` });
  assert.equal(round.status, 201);
  await evict();
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  // The arcade keeps its tickets under its own storage key, not in the team's data.
  assert.equal(backup.users[0].basketballRound, undefined);
  const week = new Date();
  week.setUTCDate(week.getUTCDate() - (week.getUTCDay() + 6) % 7);
  const entry = { username: 'hooper', score: 42, at: new Date().toISOString() };
  backup.basketball = { week: week.toISOString().slice(0, 10), allTime: [entry], weekly: [entry] };
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  await evict();
  const rankings = (await api('GET', '/api/basketball')).json;
  assert.deepEqual(rankings.allTime, [entry]);
  assert.deepEqual(rankings.weekly, [entry]);
  assert.equal((await api('POST', '/api/basketball/score', { ...round.json, shots: [] }, { Authorization: `Bearer ${token}` })).status, 400);
});

test('votes survive Durable Object eviction, and reach open maps as their own event', async (t) => {
  const { api, join, evict, events } = await setup(t);
  const token = await join('ann');
  const auth = { Authorization: `Bearer ${token}` };
  const endsAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const made = await api('POST', '/api/vote', { title: 'Lunch', endsAt, options: ['Pho', 'Pizza'], voters: [] }, auth);
  assert.equal(made.status, 201);

  assert.equal((await api('POST', `/api/vote/${made.json.id}/ballot`, { choices: ['o2'] }, auth)).status, 200);
  await evict();
  const [vote] = (await api('GET', '/api/vote', undefined, auth)).json.votes;
  assert.deepEqual(vote.mine, ['o2']);
  assert.deepEqual(vote.voted, ['ann']);
  // Votes are kept under their own key, and still go into the admin's backup.
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.deepEqual(backup.vote.votes[0].ballots, [['ann', ['o2']]]);

  // Open maps get the votes when they connect, and again after each change.
  const live = await events();
  const firstVotes = await live.nextEvent('vote');
  assert.equal(firstVotes[0].title, 'Lunch');
  assert.equal(firstVotes[0].mine, undefined, 'live updates never carry anyone’s picks');
  // Closing early moves the end time to now, and open maps hear about it.
  const closing = live.nextEvent('vote');
  const closed = await api('POST', `/api/vote/${made.json.id}/close`, undefined, auth);
  assert.equal(closed.status, 200);
  assert.ok(Date.parse(closed.json.endsAt) <= Date.now());
  assert.equal((await closing)[0].endsAt, closed.json.endsAt);
  const update = live.nextEvent('vote');
  assert.equal((await api('DELETE', `/api/vote/${made.json.id}`, undefined, ADMIN)).status, 200);
  assert.deepEqual(await update, []);
});

test('fund links survive Durable Object eviction, and open maps get the fund as its own event', async (t) => {
  const { api, join, evict, events } = await setup(t);
  await join('ann');
  // No sheet link, so the test never reads Google Sheets.
  assert.equal((await api('PATCH', '/api/fund/admin', { links: [['ann', 'Ann Nguyen']] }, ADMIN)).status, 200);
  await evict();
  const view = (await api('GET', '/api/fund/admin', undefined, ADMIN)).json;
  assert.deepEqual(view.links, [['ann', 'Ann Nguyen']]);
  assert.equal(view.sheet, '');
  // Kept under its own key, and still in the admin's backup.
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.deepEqual(backup.fund.links, [['ann', 'Ann Nguyen']]);
  const live = await events();
  assert.deepEqual(await live.nextEvent('fund'), []);
});

test('the office cat survives Durable Object eviction, and open maps get it as its own event', async (t) => {
  const { api, join, evict, events } = await setup(t);
  const lan = await join('lan');
  assert.equal((await api('PATCH', '/api/pet/admin', { name: 'Tofu' }, ADMIN)).status, 200);
  await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 100, reason: 'Cat food' }, ADMIN);
  assert.equal((await api('POST', '/api/shop/buy', { item: 'food.kibble' }, { Authorization: `Bearer ${lan}` })).status, 200);
  assert.equal((await api('POST', '/api/pet/feed', { food: 'kibble' }, { Authorization: `Bearer ${lan}` })).status, 200);
  await evict();
  const view = (await api('GET', '/api/pet')).json;
  assert.deepEqual([view.name, view.fed, view.stage], ['Tofu', ['lan'], 'kitten']);
  // Kept under its own key, and still in the admin's backup.
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.equal(backup.pet.name, 'Tofu');
  const live = await events();
  assert.equal((await live.nextEvent('pet')).name, 'Tofu');
});

test(
  'reward points, settings and stays survive Durable Object eviction, and maps get a points event',
  // Office hours must start at or after the morning reset, so the reset is at
  // midnight rather than the usual 12 hours from now, which falls after them half the day. The
  // reset would run mid-test only in the minute after midnight.
  { skip: new Date().toISOString().slice(11, 16) === '00:00' && 'too close to the reset' },
  async (t) => {
    const { api, join, me, evict, events } = await setup(t, { ADMIN_PASSWORD: 'secret', RESET_AT: '00:00' });
    const lan = await join('lan');
    const admin = (await api('GET', '/api/points/admin', undefined, ADMIN)).json;
    const settings = { ...admin.settings, rates: admin.settings.rates.map((r: { place: string }) => (r.place === 'main' ? { ...r, perHour: 12 } : r)) };
    assert.equal((await api('PATCH', '/api/points/admin', settings, ADMIN)).status, 200);
    assert.equal((await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 25, reason: 'Welcome' }, ADMIN)).status, 200);
    assert.equal((await me(lan, { place: 'main' })).status, 200);
    await evict();

    const mine = (await api('GET', '/api/points/me', undefined, { Authorization: `Bearer ${lan}` })).json;
    assert.equal(mine.earningIn, 'main');
    const view = (await api('GET', '/api/points')).json;
    assert.equal(view.board[0].balance, 25);
    assert.equal(view.settings.rates[0].perHour, 12);
    const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
    assert.equal(backup.points.settings.rates[0].perHour, 12);
    const live = await events();
    assert.equal((await live.nextEvent('points')).board[0].username, 'lan');
  },
);

test('birthdays and wishes survive Durable Object eviction, and open maps get them as their own event', async (t) => {
  const { api, join, evict, events } = await setup(t);
  const lan = await join('lan');
  const bob = await join('bob');
  // Today in UTC, the time zone these tests give the Worker.
  const today = new Date().toISOString().slice(0, 10);
  assert.equal((await api('PATCH', '/api/celebrate/me', { birthday: today.slice(5) }, { Authorization: `Bearer ${lan}` })).status, 200);
  assert.equal((await api('POST', '/api/celebrate/wish', { to: 'lan' }, { Authorization: `Bearer ${bob}` })).status, 200);
  await evict();
  const view = (await api('GET', '/api/celebrate')).json;
  assert.equal(view.today, today);
  assert.deepEqual(view.celebrations[0].wishes, ['bob']);
  // Kept under its own key, and still in the admin's backup.
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  assert.deepEqual(backup.celebrate.people, [['lan', { birthday: today.slice(5), joined: null }]]);
  const live = await events();
  assert.equal((await live.nextEvent('celebrate')).celebrations[0].username, 'lan');
});

test('shop purchases survive Durable Object eviction, and open maps get what people wear', async (t) => {
  const { api, join, evict, events } = await setup(t);
  const auth = { Authorization: `Bearer ${await join('lan')}` };
  await api('POST', '/api/points/admin/adjust', { username: 'lan', amount: 100, reason: 'Welcome' }, ADMIN);
  assert.equal((await api('POST', '/api/shop/buy', { item: 'eyes.sparkle' }, auth)).status, 200);
  await evict();
  assert.deepEqual((await api('GET', '/api/shop/me', undefined, auth)).json.owned, ['eyes.sparkle']);
  assert.equal((await api('GET', '/api/points')).json.board[0].balance, 40);
  const live = await events();
  assert.deepEqual(await live.nextEvent('shop'), { equipped: [['lan', { eyes: 'eyes.sparkle' }]] });
});

test('Tết wishes are kept under their own key, reach open maps, and a past season’s are deleted', async (t) => {
  const { api, join, evict, events } = await setup(t);
  const lan = await join('lan');
  const asLan = { Authorization: `Bearer ${lan}` };
  // Real time runs here, and the Worker's TZ is UTC, so this works in and out of the season.
  const today = new Date().toISOString().slice(0, 10);
  const season = tetSeasonOn(today);
  const view = async () => (await api('GET', '/api/tet')).json;
  assert.deepEqual([(await view()).open, (await view()).season], [Boolean(season), season]);
  if (season) {
    assert.equal((await api('PUT', '/api/tet/wish', { text: 'An khang thịnh vượng' }, asLan)).status, 200);
    await evict();
    assert.deepEqual((await view()).wishes.map((w: { text: string }) => w.text), ['An khang thịnh vượng']);
    assert.equal((await api('GET', '/api/admin/data', undefined, ADMIN)).json.tet.season, season.tet);
    assert.deepEqual(await api('DELETE', '/api/tet/wish', undefined, asLan).then((r) => r.json), { removed: true });
  } else {
    assert.deepEqual((await api('PUT', '/api/tet/wish', { text: 'Too early' }, asLan)).json, { error: closedText(today) });
  }
  assert.equal((await api('DELETE', '/api/tet/wish')).status, 401);
  assert.deepEqual((await api('DELETE', '/api/tet/wish/ghost', undefined, ADMIN)).status, 404);
  assert.deepEqual((await api('DELETE', '/api/tet/wish/lan', undefined, ADMIN)).json, { removed: false });

  // A backup from another year's Tết: its wishes are hidden at once, and the timed changes that
  // run on the next requests delete them from storage, so they don't come back after eviction.
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  const other = TET_DAYS.find((day) => day !== season?.tet)!;
  const tet = { season: other, wishes: [['lan', { text: 'Năm cũ', at: '2020-01-01T00:00:00.000Z' }]] };
  assert.equal((await api('PUT', '/api/admin/data', { ...backup, tet }, ADMIN)).status, 200);
  assert.deepEqual((await view()).wishes, []);
  for (let i = 0; i < 20 && (await api('GET', '/api/admin/data', undefined, ADMIN)).json.tet; i++) await new Promise((done) => setTimeout(done, 100));
  await evict();
  assert.equal((await api('GET', '/api/admin/data', undefined, ADMIN)).json.tet, undefined);
  assert.deepEqual((await view()).wishes, []);
  // Open maps get the wishes as their own event, last because evicting the object would close them.
  const live = await events();
  assert.deepEqual(await live.nextEvent('tet'), await view());
});

test('Christmas presents are kept under their own key and reach open maps as their own event', async (t) => {
  const { api, join, evict, events } = await setup(t);
  const asLan = { Authorization: `Bearer ${await join('lan')}` };
  // Real time runs here, and the Worker's TZ is UTC, so this works in and out of December.
  const season = presentSeason(new Date().toISOString().slice(0, 10));
  const view = async () => (await api('GET', '/api/present')).json;
  assert.equal((await view()).open, Boolean(season));
  if (season) {
    // A backup with a box in it, as the next one may be minutes away.
    const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
    const present = { season, nextAt: '2100-01-01T00:00:00.000Z', boxes: ['box-1'], opened: [] };
    assert.equal((await api('PUT', '/api/admin/data', { ...backup, present }, ADMIN)).status, 200);
    const res = await api('POST', '/api/present/open', { box: 'box-1' }, asLan);
    assert.deepEqual([res.status, res.json.points], [200, 100]);
    await evict();
    assert.deepEqual(await view(), { open: true, boxes: [], opened: ['lan'] });
    assert.equal((await api('GET', '/api/points')).json.board[0].balance, 100);
  } else {
    assert.equal((await api('POST', '/api/present/open', { box: 'box-1' }, asLan)).status, 409);
  }
  const live = await events();
  assert.deepEqual(await live.nextEvent('present'), await view());
});
