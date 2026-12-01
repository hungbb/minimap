// The Tết mai tree's corner: Main Office keeps its bottom-left seat free, and the tree fills it
// without standing behind anyone or the cat.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Place, TeamUser } from '../../shared/types.ts';
import { computeLayout, petSpot, standingArea, type Rect } from './layout.ts';
import { MAI_BLOSSOMS, MAI_BRANCHES, MAI_BULBS, MAI_CARD_SPOTS, MAI_ENVELOPES, MAI_LANTERNS, MAI_MAX_SIZE, maiTreeSpot, TET_LIGHT_COLOURS } from './tetLook.ts';
import { LIGHT_COLOURS } from './season.ts';

const office = (id: string): Place => ({ id, name: id, kind: 'office' });
const PLACES = [office('main'), office('other')];

const user = (username: string, place: string | null): TeamUser => ({
  username, nickname: username, place, status: '', updatedAt: null, claimed: true, look: null,
});

const people = (count: number, place = 'main') => Array.from({ length: count }, (_, i) => user(`${place}${String(i).padStart(2, '0')}`, place));

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;

for (const portrait of [false, true]) {
  const shape = portrait ? 'phone' : 'wide';

  for (const count of [0, 1, 5, 15]) {
    test(`${shape} map, ${count} in Main Office: the mai tree fills the free corner, clear of everyone`, () => {
      const users = [...people(count), ...people(3, 'other'), ...people(4, 'wfh')];
      const layout = computeLayout(PLACES, users, { portrait, keepCorner: true });
      const main = layout.zones.find((z) => z.id === 'main')!;
      const spot = maiTreeSpot(layout, PLACES)!;
      assert.equal(spot.zoneId, 'main');
      const tree: Rect = { x: spot.x, y: spot.y - spot.size, w: spot.size, h: spot.size };

      // In the room's bottom-left corner, inside its walls.
      assert.ok(tree.x > main.x && tree.y + tree.h < main.y + main.h);
      assert.ok(tree.x + tree.w <= main.x + main.w * 0.6 && tree.y > main.y + main.h / 3);

      // Everyone still has a seat in their room, and nobody stands in the tree's box.
      assert.equal(layout.seats.size, users.length);
      const seats = [...layout.seats.values()].filter((seat) => seat.zone.id === 'main');
      assert.equal(seats.length, count);
      const area = standingArea(main);
      for (const seat of seats) {
        assert.ok(seat.x >= area.x && seat.x <= area.x + area.w && seat.y >= area.y && seat.y <= area.y + area.h);
        const box = { x: seat.x - seat.cell / 2, y: seat.y - seat.cell / 2, w: seat.cell, h: seat.cell };
        assert.ok(!overlap(box, tree), `a seat at ${seat.x}, ${seat.y} is behind the tree`);
      }
      // The tree is as big as a person's own space, but never a giant in an emptier room.
      if (seats[0]) assert.ok(spot.size >= seats[0].cell);
      assert.ok(spot.size <= MAI_MAX_SIZE);

      // The cat keeps its corner, clear of the tree.
      const cat = petSpot(layout, PLACES)!;
      assert.deepEqual(cat, petSpot(computeLayout(PLACES, users, { portrait }), PLACES));
      assert.ok(!overlap({ x: cat.x - cat.size / 2, y: cat.y - cat.size, w: cat.size, h: cat.size }, tree));
    });
  }

  test(`${shape} map: only Main Office keeps a corner, and the other rooms seat people as always`, () => {
    const users = [...people(5), ...people(6, 'other'), ...people(2, 'wfh'), ...people(3, 'off'), user('late', null)];
    const kept = computeLayout(PLACES, users, { portrait, keepCorner: true });
    const usual = computeLayout(PLACES, users, { portrait });
    assert.deepEqual(kept.zones, usual.zones);
    assert.equal(usual.freeCorner, null);
    assert.equal(maiTreeSpot(usual, PLACES), null);
    for (const u of users) {
      if (u.place === 'main') continue;
      assert.deepEqual(kept.seats.get(u.username), usual.seats.get(u.username), u.username);
    }
  });
}

test('a full Main Office makes room for the tree with one more slot in its grid', () => {
  const users = people(15);
  const usual = computeLayout(PLACES, users);
  const kept = computeLayout(PLACES, users, { keepCorner: true });
  const cell = (layout: typeof usual) => layout.seats.get('main00')!.cell;
  assert.ok(cell(kept) <= cell(usual));
  // The bottom row starts to the right of the free slot.
  const corner = kept.freeCorner!;
  const bottom = Math.max(...[...kept.seats.values()].map((seat) => seat.y));
  for (const seat of kept.seats.values()) {
    if (Math.abs(seat.y - bottom) < 1e-9) assert.ok(seat.x - seat.cell / 2 >= corner.x + corner.w - 1e-9);
  }
});

test('with no office there is no tree', () => {
  const layout = computeLayout([], people(3, 'wfh'), { keepCorner: true });
  assert.equal(layout.freeCorner, null);
  assert.equal(maiTreeSpot(layout, []), null);
});

test('one design for both maps, inside the drawing, the same on every screen', () => {
  assert.equal(TET_LIGHT_COLOURS.length, LIGHT_COLOURS.length);
  assert.equal(MAI_CARD_SPOTS.length, 24);
  assert.equal(new Set(MAI_CARD_SPOTS.map(String)).size, 24);
  const inside = ([x, y]: readonly number[]) => x! >= 0 && x! <= 100 && y! >= 0 && y! <= 100;
  const points = [
    ...MAI_CARD_SPOTS, ...MAI_BULBS, ...MAI_BLOSSOMS, ...MAI_ENVELOPES,
    ...MAI_LANTERNS.map(({ x, y }) => [x, y]), ...MAI_BRANCHES.flatMap(([, branch]) => branch),
  ];
  assert.ok(points.every(inside));
  // The blossoms come from a seeded random, so 2D and 3D, and every screen, draw the same ones.
  assert.equal(MAI_BLOSSOMS.length, 126);
  assert.deepEqual(MAI_BLOSSOMS[0], [39.29, 54.97, 4.5]);
});
