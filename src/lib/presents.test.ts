// Where the Christmas presents lie on the maps, and when someone gets confetti.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Place, TeamUser } from '../../shared/types.ts';
import { computeLayout, parkActivities } from './layout.ts';
import { presentReactions, presentSpots, PRESENT_SIZE } from './presents.ts';

const places: Place[] = [{ id: 'main', name: 'Main', kind: 'office' }, { id: 'two', name: 'Two', kind: 'office' }];
const team = (n: number, place: (i: number) => string | null) => Array.from({ length: n }, (_, i) => ({ username: `u${i}`, place: place(i) }) as TeamUser);
const boxes = ['a1', 'b2', 'c3', 'd4', 'e5'];

test('boxes lie off the street, clear of people, of the games and of each other', () => {
  for (const portrait of [false, true]) {
    const layout = computeLayout(places, team(20, (i) => ['main', 'two', 'wfh', 'out', null][i % 5]!), { portrait });
    const spots = presentSpots(layout, places, boxes);
    assert.deepEqual(spots.map((s) => s.id), boxes);
    assert.deepEqual(presentSpots(layout, places, boxes), spots, 'the same on every screen');
    const street = layout.zones.find((z) => z.kind === 'street')!;
    for (const s of spots) {
      const lobby = layout.zones.find((z) => z.kind === 'lobby')!;
      assert.ok(s.y <= lobby.y || s.y >= lobby.y + lobby.h || s.x >= lobby.x + lobby.w, 'not under the Recent updates card');
      assert.ok(s.y <= street.y || s.y - PRESENT_SIZE >= street.y + street.h);
      for (const seat of layout.seats.values()) assert.ok(Math.abs(seat.x - s.x) >= seat.cell / 2 || Math.abs(seat.y - (s.y - PRESENT_SIZE / 2)) >= seat.cell / 2);
      for (const a of Object.values(parkActivities(layout)!)) assert.ok(s.x <= a.x || s.x >= a.x + a.w || s.y <= a.y || s.y - PRESENT_SIZE >= a.y + a.h);
      for (const o of spots) if (o !== s) assert.ok(Math.abs(o.x - s.x) >= PRESENT_SIZE || Math.abs(o.y - s.y) >= PRESENT_SIZE);
    }
  }
});

test('a new box never moves the ones already there, and a packed map still has room for all', () => {
  const layout = computeLayout(places, team(6, () => 'main'));
  assert.deepEqual(presentSpots(layout, places, boxes).slice(0, 2), presentSpots(layout, places, boxes.slice(0, 2)));
  const packed = computeLayout(places, team(100, (i) => ['main', 'two', 'wfh', 'off', null][i % 5]!), { portrait: true });
  assert.equal(presentSpots(packed, places, boxes).length, boxes.length);
  assert.deepEqual(presentSpots(layout, places, []), []);
});

test('confetti for someone who has just opened one, not for a map that has just loaded', () => {
  const view = (opened: string[], open = true) => ({ open, boxes: [], opened });
  assert.deepEqual(presentReactions(view(['a']), view(['a', 'b'])).map((r) => [r.username, r.kind]), [['b', 'confetti']]);
  assert.deepEqual(presentReactions(null, view(['a'])), []);
});
