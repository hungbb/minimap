// Tests for what the maps show about the office cat, and when it hops.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { PetView } from '../../shared/pet.ts';
import type { Place, TeamUser } from '../../shared/types.ts';
import { comesTo, greetingFor, inMainOffice, newFeed, petShown, pickVisit, voiceFor } from './petLook.ts';

const places: Place[] = [{ id: 'main', name: 'Main', kind: 'office' }, { id: 'other', name: 'Other', kind: 'office' }];
const user = (username: string, place: string | null) => ({ username, place }) as TeamUser;
const view = (fed: string[], day = '2026-11-10'): PetView => ({ name: 'Miu', day, fed, feeds: fed.map((name) => [name, 1]), affinity: [], goodDays: 0, quietDays: 0, stage: 'kitten', toGrow: 5 });

test('only people in the main office keep the cat company', () => {
  const users = [user('a', 'main'), user('b', 'other'), user('c', 'main'), user('d', null)];
  assert.equal(inMainOffice({ places, users }), 2);
  assert.equal(inMainOffice({ places: [], users }), 0);
});

test('the cat naps in an empty office and is happy with company and food', () => {
  assert.equal(petShown(view([]), { places, users: [] }, 0)?.mood, 'sleeping');
  assert.equal(petShown(view(['a']), { places, users: [user('a', 'main'), user('b', 'main')] }, 3)?.mood, 'happy');
  assert.equal(petShown(view([]), { places: [], users: [] }, 0), null);
  assert.equal(petShown(null, { places, users: [] }, 0), null);
});

test('a hop plays for a new feed on the same day only', () => {
  assert.ok(newFeed(view([]), view(['a'])));
  assert.equal(newFeed(view(['a']), view(['a'])), false);
  assert.equal(newFeed(null, view(['a'])), false);
  assert.equal(newFeed(view(['a', 'b'], '2026-11-09'), view(['a', 'b', 'c'])), false);
});

test('the cat visits people it likes more often, and greets them by level', () => {
  const levels = new Map([['friend', 4]]);
  assert.equal(pickVisit([], levels), null);
  assert.equal(pickVisit(['a'], new Map(), () => 0.5), null, 'a room of strangers is left alone more often');
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const visits = { friend: 0, stranger: 0 };
  for (let i = 0; i < 2000; i++) {
    const name = pickVisit(['stranger', 'friend'], levels, random);
    if (name) visits[name as keyof typeof visits] += 1;
  }
  assert.ok(visits.friend > visits.stranger * 5, JSON.stringify(visits));
  assert.deepEqual([1, 2, 3, 4, 5].map(greetingFor), ['sniff', 'purr', 'rub', 'roll', 'cuddle']);
});

test('the cat comes when a friend calls, unless it is asleep, and says more the closer they are', () => {
  const affinity: [string, number][] = [['friend', 10], ['stranger', 9]];
  const awake = petShown({ ...view([]), affinity }, { places, users: [user('friend', 'main')] }, 0)!;
  assert.deepEqual(['friend', 'stranger', 'nobody'].map((name) => comesTo(awake, name)), [true, false, false]);
  const asleep = petShown({ ...view([]), affinity }, { places, users: [] }, 0)!;
  assert.equal(comesTo(asleep, 'friend'), false);
  assert.deepEqual([1, 2, 3, 4, 5].map(voiceFor), [null, null, 'meow', 'mew', 'purr']);
});
