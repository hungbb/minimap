// Tests that every shop item has art, and that titles, frames and animations read correctly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeskSlot, ITEMS } from '../../shared/shop.ts';
import { EMOTE_EVERY_MS, EMOTE_MS, emoteProgress, emoteTurn, isTransformed, untilNextTurn } from './emotes.ts';
import { animOf, deskOf, deskWear, frameOf, headroom, titleOf, wearArt, withWear } from './shopArt.ts';

test('every item on the body has lines or a named shape, inside the drawing space', () => {
  for (const item of ITEMS) {
    const art = wearArt({ [item.slot]: item.id });
    if (isDeskSlot(item.slot)) {
      assert.equal(`${item.slot}.${deskOf({ [item.slot]: item.id })[item.slot]}`, item.id);
      continue;
    }
    if (['frame', 'title', 'anim'].includes(item.slot)) continue;
    const lines = [...art.strokes, ...art.clipped];
    assert.ok(lines.length || art.head || art.back || art.aura || art.skin, item.id);
    for (const { points } of lines) {
      assert.equal(points.length % 2, 0, item.id);
      points.forEach((n, i) => assert.ok(n >= 0 && n <= (i % 2 ? 62 : 64), `${item.id} point ${n}`));
    }
  }
});

test('items have unique ids, and a price that fits how rare they are', () => {
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
  const cheapest = [0, 1, 2, 3, 4].map((r) => Math.min(...ITEMS.filter((i) => i.rarity === r).map((i) => i.price)));
  assert.deepEqual(cheapest, [...cheapest].sort((a, b) => a - b));
  // Only the legendary premium wings cost as much as an animation.
  assert.ok(Math.min(...ITEMS.filter((i) => i.slot === 'anim').map((i) => i.price)) > Math.max(...ITEMS.filter((i) => i.slot !== 'anim' && i.rarity < 4).map((i) => i.price)));
});

test('nothing worn, or something no longer sold, draws nothing', () => {
  assert.deepEqual(wearArt(undefined).strokes, []);
  assert.equal(wearArt({ head: 'head.gone' }).head, null);
  assert.deepEqual([titleOf({}), frameOf({}), animOf({ anim: 'anim.gone' })], [null, null, null]);
  assert.deepEqual(titleOf({ title: 'title.legend' }), { text: 'Office legend', style: 'gold' });
  assert.ok(headroom({ head: 'head.wizard' }) > headroom({}));
});

test('desk things show in the Main Office only', () => {
  const places = [{ id: 'main', name: 'Main', kind: 'office' as const }, { id: 'other', name: 'Other', kind: 'office' as const }];
  const wear = { drink: 'drink.beer' };
  assert.equal(deskWear({ place: 'main', wear }, places), wear);
  assert.equal(deskWear({ place: 'other', wear }, places), undefined);
  assert.equal(deskWear({ place: null, wear }, []), undefined);
  assert.deepEqual(deskOf({ drink: 'drink.gone' }), { computer: null, meal: null, drink: null, gadget: null });
});

test('what people wear is added to the users it belongs to', () => {
  const users = [{ username: 'a' }, { username: '__proto__' }];
  const [a, b] = withWear(users, [['__proto__', { head: 'head.cap' }]]);
  assert.deepEqual([a?.wear, b?.wear], [undefined, { head: 'head.cap' }]);
  assert.equal(withWear(users, []), users);
});

test('every animation has a length, plays once a turn, and ends', () => {
  for (const item of ITEMS.filter((i) => i.slot === 'anim')) assert.ok(EMOTE_MS[animOf({ anim: item.id })!], item.id);
  assert.equal(emoteTurn('lan', EMOTE_EVERY_MS * 5) - emoteTurn('lan', EMOTE_EVERY_MS * 4), 1);
  const wait = untilNextTurn('lan', 12_345);
  assert.deepEqual([emoteTurn('lan', 12_345 + wait - 1), emoteTurn('lan', 12_345 + wait)].map((n) => n - emoteTurn('lan', 12_345)), [0, 1]);
  assert.equal(emoteProgress('dance', 0, EMOTE_MS.dance! / 2), 0.5);
  assert.equal(emoteProgress('dance', 0, EMOTE_MS.dance!), null);
  assert.deepEqual([0.05, 0.5, 0.95].map(isTransformed), [false, true, false]);
});
