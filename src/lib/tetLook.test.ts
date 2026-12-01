// The Tết mai tree's corner: Main Office keeps its bottom-left seat free, and the tree fills it
// without standing behind anyone or the cat. And the wish bubble, which never covers anyone.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Place, TeamUser } from '../../shared/types.ts';
import { computeLayout, petSpot, standingArea, type Rect } from './layout.ts';
import { assemblyMarkBox } from './assembly.ts';
import {
  MAI_BLOSSOMS, MAI_BRANCHES, MAI_BULBS, MAI_CARD_SPOTS, MAI_ENVELOPES, MAI_LANTERNS, MAI_MAX_SIZE, maiTreeSpot, personBox,
  raisedCornerBubble, screenWishBubble, TET_LIGHT_COLOURS, wishBubblePlanSizes, wishBubbleSizes3d, wishBubbleSpot, WISH_BUBBLE_SIZES, wishCardTilt,
} from './tetLook.ts';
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

test('each card leans by its spot, a little, the same on every screen', () => {
  const tilts = MAI_CARD_SPOTS.map((_, i) => wishCardTilt(i));
  assert.ok(tilts.every((t) => Math.abs(t) <= 6));
  assert.ok(new Set(tilts).size > 1);
  assert.deepEqual(tilts, MAI_CARD_SPOTS.map((_, i) => wishCardTilt(i)));
});

test('the tree’s corner, which the 3D map blocks so nobody walks under the crown, costs nobody a seat', () => {
  for (const portrait of [false, true]) {
    for (const count of [0, 1, 5, 9, 15]) {
      const users = [...people(count), ...people(2, 'other')];
      const layout = computeLayout(PLACES, users, { portrait, keepCorner: true });
      const corner = layout.freeCorner!;
      assert.equal(layout.seats.size, users.length);
      for (const seat of layout.seats.values()) assert.ok(!overlap({ x: seat.x - seat.cell / 2, y: seat.y - seat.cell / 2, w: seat.cell, h: seat.cell }, corner));
      const cat = petSpot(layout, PLACES)!;
      assert.ok(!overlap({ x: cat.x - cat.size / 2, y: cat.y - cat.size, w: cat.size, h: cat.size }, corner));
    }
  }
});

// The wish bubble, at the scales of a laptop, a wall TV and a phone.
for (const [shape, portrait, pxPerUnit] of [['wide', false, 11.5], ['tv', false, 17], ['phone', true, 3.6]] as const) {
  for (const count of [0, 1, 3, 5, 9, 15]) {
    for (const assembled of [false, true]) {
      test(`${shape}, ${count} in Main Office${assembled ? ', assembled' : ''}: the bubble covers nobody and stays in the room`, () => {
        const users = [...people(count), ...people(2, 'other')];
        const layout = computeLayout(PLACES, users, { portrait, keepCorner: true });
        const main = layout.zones.find((z) => z.id === 'main')!;
        const sizes = shape === 'tv' ? (['big', 'full', 'narrow', 'slim', 'compact'] as const) : (['full', 'narrow', 'slim', 'compact'] as const);
        const title = { x: main.x, y: main.y, w: 180 / pxPerUnit, h: 30 / pxPerUnit };
        const spot = wishBubbleSpot(layout, PLACES, { pxPerUnit, sizes, keepOut: [title], assembled });
        if (!spot) return assert.equal(shape, 'phone', 'only a phone may have no room for a bubble');
        assert.ok(spot.x >= main.x && spot.y >= main.y && spot.x + spot.w <= main.x + main.w && spot.y + spot.h <= main.y + main.h);
        assert.ok(spot.w * pxPerUnit >= WISH_BUBBLE_SIZES[spot.size].minW - 1e-6 && spot.w * pxPerUnit <= WISH_BUBBLE_SIZES[spot.size].maxW + 1e-6);
        for (const seat of layout.seats.values()) {
          if (seat.zone.id === 'main') assert.ok(!overlap(spot, personBox(seat, pxPerUnit)), `covers someone at ${seat.x}, ${seat.y}`);
        }
        const tree = maiTreeSpot(layout, PLACES)!;
        assert.ok(!overlap(spot, { x: tree.x, y: tree.y - tree.size, w: tree.size, h: tree.size }));
        assert.ok(!overlap(spot, title));
        if (assembled) assert.ok(!overlap(spot, assemblyMarkBox(main, pxPerUnit)), 'covers the assembly’s ✦ mark');
      });
    }
  }
}

test('a quiet office: the bubble stands over the tree; a full one: in the top-right corner', () => {
  const sizes = ['full', 'narrow', 'slim', 'compact'] as const;
  const quiet = computeLayout(PLACES, [...people(1), ...people(2, 'other')], { keepCorner: true });
  assert.equal(wishBubbleSpot(quiet, PLACES, { pxPerUnit: 11.5, sizes })?.mode, 'tree');
  const full = computeLayout(PLACES, [...people(15), ...people(2, 'other')], { keepCorner: true });
  assert.equal(wishBubbleSpot(full, PLACES, { pxPerUnit: 11.5, sizes })?.mode, 'corner');
});

test('in an assembled office the corner bubble moves aside of the ✦ mark, which it covered before', () => {
  const sizes = ['full', 'narrow', 'slim', 'compact'] as const;
  const layout = computeLayout(PLACES, [...people(15), ...people(2, 'other')], { keepCorner: true });
  const main = layout.zones.find((z) => z.id === 'main')!;
  const mark = assemblyMarkBox(main, 11.5);
  const plain = wishBubbleSpot(layout, PLACES, { pxPerUnit: 11.5, sizes })!;
  assert.ok(overlap(plain, mark), 'without the rule the bubble sat over the mark');
  // It moves aside, just left of the mark, keeping its size.
  const kept = wishBubbleSpot(layout, PLACES, { pxPerUnit: 11.5, sizes, assembled: true })!;
  assert.ok(!overlap(kept, mark));
  assert.deepEqual([kept.mode, kept.size], [plain.mode, plain.size]);
  assert.ok(kept.x + kept.w <= mark.x);
  // The mark sits 20 px in from the room's right edge and 56 px down, 32 px across.
  assert.deepEqual(assemblyMarkBox({ x: 0, y: 0, w: 100, h: 50 }, 2), { x: 74, y: 28, w: 16, h: 16 });
});

test('the bubble keeps clear of the câu đối either side of Main Office’s name tab, which it covered before', () => {
  // As the 2D map hangs them: the tab 26 px in (20 on a phone), a scroll 3 px each side of it,
  // 13 by 52 px (9.5 by 38 on a phone). The map measures them and passes them in keepOut.
  let covered = false;
  for (const [shape, portrait, pxPerUnit, inset, scrollW, scrollH] of [['wide', false, 11.5, 26, 13, 52], ['tv', false, 17, 26, 13, 52], ['phone', true, 3.6, 20, 9.5, 38]] as const) {
    for (const count of [0, 1, 3, 5, 9, 15]) {
      const layout = computeLayout(PLACES, [...people(count), ...people(2, 'other')], { portrait, keepCorner: true });
      const main = layout.zones.find((z) => z.id === 'main')!;
      const title = { x: main.x + inset / pxPerUnit, y: main.y, w: (portrait ? 110 : 150) / pxPerUnit, h: 26 / pxPerUnit };
      const scroll = (x: number) => ({ x, y: main.y, w: scrollW / pxPerUnit, h: scrollH / pxPerUnit });
      const scrolls = [scroll(title.x - (3 + scrollW) / pxPerUnit), scroll(title.x + title.w + 3 / pxPerUnit)];
      const sizes = shape === 'tv' ? (['big', 'full', 'narrow', 'slim', 'compact'] as const) : (['full', 'narrow', 'slim', 'compact'] as const);
      const plain = wishBubbleSpot(layout, PLACES, { pxPerUnit, sizes, keepOut: [title] });
      if (plain && scrolls.some((s) => overlap(plain, s))) covered = true;
      const spot = wishBubbleSpot(layout, PLACES, { pxPerUnit, sizes, keepOut: [title, ...scrolls] });
      if (spot) for (const s of scrolls) assert.ok(!overlap(spot, s), `${shape}, ${count}: covers a scroll`);
    }
  }
  assert.ok(covered, 'without the rule the bubble sat over a scroll');
});

test('no office, no bubble', () => {
  const layout = computeLayout([], people(3, 'wfh'), { keepCorner: true });
  assert.equal(wishBubbleSpot(layout, [], { pxPerUnit: 10, sizes: ['full'] }), null);
});

test('3D: over a narrow room’s name tab, the bubble takes the back wall’s width, under the camera buttons', () => {
  const screen = { corner: { x: 340, y: 230 }, backLeftX: 70, tabTop: 200, barBottom: 50 };
  const sizes = ['full', 'slim', 'compact'] as const;
  // Beside the tab there was no room; over it, 270 px wide: full fits, its bottom 6 px over the tab.
  assert.deepEqual(raisedCornerBubble(screen, sizes), { size: 'full', width: 270, raise: 36 });
  // Too close to the camera buttons for two lines: one line.
  assert.equal(raisedCornerBubble({ ...screen, tabTop: 110 }, sizes)?.size, 'compact');
  // No sky at all: the side panel takes over.
  assert.equal(raisedCornerBubble({ ...screen, tabTop: 80 }, sizes), null);
  // A back wall narrower than every size: none.
  assert.equal(raisedCornerBubble({ ...screen, backLeftX: 220 }, sizes), null);
  // The assembly ring over the wall stays in sight.
  assert.equal(raisedCornerBubble({ ...screen, ring: { left: 180, right: 230, top: 120, bottom: 170 } }, ['full']), null);
  assert.equal(raisedCornerBubble({ ...screen, ring: { left: 10, right: 60, top: 120, bottom: 170 } }, ['full'])?.size, 'full');
});

test('3D: each screen tries the sizes that suit it, big only on a wide one', () => {
  assert.deepEqual(wishBubbleSizes3d(1920), ['big', 'full', 'slim', 'compact']);
  assert.deepEqual(wishBubbleSizes3d(1024), ['full', 'slim', 'compact']);
  assert.deepEqual(wishBubbleSizes3d(390), ['compact']);
  assert.equal(wishBubblePlanSizes(1920)[0], 'big');
  assert.ok(!wishBubblePlanSizes(1024).includes('big'));
});

test('3D: the bubble takes at most 45% of Main Office on screen (55% for one line), and stops short of its name tab', () => {
  const tree = { mode: 'tree' as const, home: { x: 300, y: 400 }, free: Infinity, barBottom: 56, tagPx: 22 };
  // A wide room: the biggest size, capped at its own widest.
  assert.deepEqual(screenWishBubble({ ...tree, room: 1200 }, ['big', 'full']), { size: 'big', width: 440, tailX: 60, raise: 0 });
  // 600 px of room: 45% is 270, too narrow for big (300), so full.
  assert.deepEqual(screenWishBubble({ ...tree, room: 600 }, ['big', 'full']), { size: 'full', width: 270, tailX: 60, raise: 0 });
  // 300 px: two lines would be 135, under every two-line size; one line may take 55%, 165.
  assert.deepEqual(screenWishBubble({ ...tree, room: 300 }, ['full', 'slim', 'compact']), { size: 'compact', width: 165, tailX: 60, raise: 0 });
  // In the corner, the room left beside the name tab is the limit.
  const corner = { ...tree, mode: 'corner' as const, room: 1200, free: 250 };
  assert.deepEqual(screenWishBubble(corner, ['big', 'full']), { size: 'full', width: 250, tailX: 60, raise: 0 });
  assert.equal(screenWishBubble({ ...corner, free: 140 }, ['big', 'full', 'slim', 'compact']), null);
});

test('3D: the bubble never goes up under the camera buttons', () => {
  // Over the tree, a size that would reach under the buttons is skipped for a shorter one.
  const tree = { mode: 'tree' as const, room: 1200, free: Infinity, barBottom: 56, tagPx: 22 };
  // full needs 72 + 12 + 22 + 6 = 112 px above the crown's top, beyond the buttons' 56: y 168.
  assert.equal(screenWishBubble({ ...tree, home: { x: 300, y: 168 } }, ['full'])?.size, 'full');
  assert.equal(screenWishBubble({ ...tree, home: { x: 300, y: 160 } }, ['full', 'compact'])?.size, 'compact');
  // In the corner it may sit up to 24 px lower, over the back wall, rather than shrink.
  const corner = { ...tree, mode: 'corner' as const, free: Infinity };
  assert.deepEqual(screenWishBubble({ ...corner, home: { x: 900, y: 124 } }, ['full']), { size: 'full', width: 360, tailX: 60, raise: -10 });
  assert.equal(screenWishBubble({ ...corner, home: { x: 900, y: 100 } }, ['full']), null);
  // Off screen, nothing to stay under: only the width counts.
  assert.equal(screenWishBubble({ ...corner, home: null }, ['full'])?.size, 'full');
});

test('3D: the bubble stops short of the assembly ring, on whichever side it grows', () => {
  const ring = { left: 500, right: 560, top: 300, bottom: 360 };
  // In the corner it grows leftwards from x 900: it stops 8 px short of the ring's right.
  const corner = { mode: 'corner' as const, room: 1200, home: { x: 900, y: 380 }, free: Infinity, barBottom: 56, tagPx: 22, ring };
  assert.equal(screenWishBubble(corner, ['full'])?.width, 332);
  // A ring right where it starts: that size can't go.
  assert.equal(screenWishBubble({ ...corner, ring: { ...ring, left: 880, right: 940 } }, ['full']), null);
  // Over the tree it grows rightwards from 60 px left of the crown, so it stops short of a ring to the right.
  const tree = { ...corner, mode: 'tree' as const, home: { x: 300, y: 420 }, ring: { left: 450, right: 510, top: 300, bottom: 360 } };
  // It starts at x 240 and the ring is at 450, so 202 px are left: too narrow for full, enough for one line.
  assert.equal(screenWishBubble(tree, ['full']), null);
  assert.deepEqual(screenWishBubble(tree, ['full', 'compact']), { size: 'compact', width: 202, tailX: 60, raise: 0 });
  // A ring well away from it changes nothing.
  assert.equal(screenWishBubble({ ...corner, ring: { left: 10, right: 60, top: 300, bottom: 360 } }, ['full'])?.width, 360);
});
