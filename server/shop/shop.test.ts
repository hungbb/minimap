// Tests for the marketplace's API, through a real Node.js server and its data files.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createApp } from '../server.ts';
import { createShop } from './core.ts';
import { ApiError } from '../core.ts';

const ADMIN = { 'x-admin-password': 'secret' };

async function setup(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minimap-shop-'));
  const dataFile = path.join(dir, 'data.json');
  fs.writeFileSync(path.join(dir, 'index.html'), '<div id="root"></div>');
  const options = { dataFile, publicDir: dir, adminPassword: 'secret', now: () => new Date('2026-11-10T12:00:00Z') };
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
  async function join(username: string, points: number) {
    await api('POST', '/api/admin/users', { username }, ADMIN);
    const { token } = (await api('POST', '/api/claim', { username, pin: '1234' })).json;
    if (points) await api('POST', '/api/points/admin/adjust', { username, amount: points, reason: 'Test' }, ADMIN);
    return { Authorization: `Bearer ${token}` };
  }
  const balance = async (username: string): Promise<number> =>
    (await api('GET', '/api/points')).json.board.find((l: { username: string }) => l.username === username).balance;
  async function restart() {
    await app.stop();
    app = createApp(options);
    port = await app.start(0);
  }
  return { api, join, balance, restart, dir, port: () => port };
}

test('buying takes the points, puts the item on, and is kept in its own file', async (t) => {
  const { api, join, balance, restart, dir } = await setup(t);
  const lan = await join('lan', 100);
  assert.equal((await api('POST', '/api/shop/buy', { item: 'eyes.sparkle' })).status, 401);
  const bought = await api('POST', '/api/shop/buy', { item: 'eyes.sparkle' }, lan);
  assert.deepEqual([bought.status, bought.json.owned, bought.json.equipped], [200, ['eyes.sparkle'], { eyes: 'eyes.sparkle' }]);
  assert.equal(bought.json.purchases[0].paid, 60);
  assert.equal(await balance('lan'), 40);
  assert.ok(fs.existsSync(path.join(dir, 'shop.json')));
  await restart();
  assert.deepEqual((await api('GET', '/api/shop')).json, { equipped: [['lan', { eyes: 'eyes.sparkle' }]] });
});

test('nobody buys twice, buys what they cannot afford, or buys what is not sold', async (t) => {
  const { api, join, balance } = await setup(t);
  const lan = await join('lan', 100);
  const buy = (body: unknown) => api('POST', '/api/shop/buy', body, lan);
  assert.equal((await buy({ item: 'anim.dance' })).status, 409);
  for (const body of [{ item: 'eyes.laser' }, {}, { item: 'food.cake' }, { item: 'food.kibble', quantity: 0 }, { item: 'food.kibble', quantity: 1.5 }, { item: 'food.kibble', quantity: 21 }]) {
    assert.equal((await buy(body)).status, 400, JSON.stringify(body));
  }
  // Two quick taps: one goes through, and the item is paid for once.
  const taps = await Promise.all([buy({ item: 'mouth.cat' }), buy({ item: 'mouth.cat' })]);
  assert.deepEqual(taps.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await buy({ item: 'mouth.cat' })).status, 409);
  assert.equal(await balance('lan'), 60);
});

test('people wear only what they own, each item in its own slot', async (t) => {
  const { api, join } = await setup(t);
  const lan = await join('lan', 200);
  await api('POST', '/api/shop/buy', { item: 'head.cap' }, lan);
  await api('POST', '/api/shop/buy', { item: 'head.beanie' }, lan);
  const wear = (equipped: unknown) => api('PATCH', '/api/shop/me', { equipped }, lan);
  assert.deepEqual((await wear({ head: 'head.cap' })).json.equipped, { head: 'head.cap' });
  assert.deepEqual((await wear({ head: null })).json.equipped, {});
  for (const bad of [{ head: 'head.halo' }, { eyes: 'head.cap' }, { head: 7 }, 'head.cap', null]) {
    assert.equal((await wear(bad)).status, 400, JSON.stringify(bad));
  }
});

test('the Cat whisperer title is for close friends of the cat', async (t) => {
  const { api, join, balance } = await setup(t);
  const lan = await join('lan', 1000);
  assert.equal((await api('POST', '/api/shop/buy', { item: 'title.catwhisperer' }, lan)).status, 409);
  assert.equal(await balance('lan'), 1000);
});

test('purchases go into the backup, and deleted people drop out', async (t) => {
  const { api, join } = await setup(t);
  const lan = await join('lan', 100);
  await api('POST', '/api/shop/buy', { item: 'eyes.sparkle' }, lan);
  const backup = (await api('GET', '/api/admin/data', undefined, ADMIN)).json;
  const broken = structuredClone(backup);
  broken.shop.equipped[0][1] = { head: 'head.halo' };
  assert.equal((await api('PUT', '/api/admin/data', broken, ADMIN)).status, 400);
  await api('DELETE', '/api/admin/users/lan', undefined, ADMIN);
  assert.deepEqual((await api('GET', '/api/admin/data', undefined, ADMIN)).json.shop.owned, []);
  assert.equal((await api('PUT', '/api/admin/data', backup, ADMIN)).status, 200);
  assert.deepEqual((await api('GET', '/api/shop')).json.equipped, [['lan', { eyes: 'eyes.sparkle' }]]);
});

test('points come back when an item or cat food cannot be handed over', async () => {
  let balance = 100;
  const shop = createShop({
    saved: null,
    save: () => Promise.reject(new Error('disk full')),
    team: {
      player: () => ({ username: 'lan', pinVersion: 1 }),
      members: () => ['lan'],
      sign: () => '',
      requireAdmin: () => {},
      places: () => [],
      resetAt: () => '05:00',
      whereabouts: () => [],
    },
    wallet: {
      spend: async (_name, amount) => void (balance -= amount),
      refund: async (_name, amount) => void (balance += amount),
    },
    cat: { addFood: () => Promise.reject(new ApiError(409, 'Too much food.')), affinityOf: () => 0 },
  });
  const buy = (item: string) =>
    shop.handle({ method: 'POST', url: new URL('http://x/api/shop/buy'), header: () => undefined, readJson: async () => ({ item }) });
  const error = console.error;
  console.error = () => {};
  try {
    assert.equal((await buy('eyes.sparkle'))?.status, 500);
    assert.equal((await buy('food.tuna'))?.status, 409);
  } finally {
    console.error = error;
  }
  assert.equal(balance, 100);
  assert.deepEqual(shop.view().equipped, []);
});
