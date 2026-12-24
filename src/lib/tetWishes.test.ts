// Tests for Tết wishes in the browser: the dialog's calls and count, the cards and bubble both maps draw, and the words.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { TetView, TetWish } from '../../shared/tet.ts';
import { ApiFailure } from './api.ts';
import {
  adminTakeDownWish,
  BUBBLE_MS,
  bubbleAt,
  bubbleWish,
  changedWishes,
  draftLength,
  hangWish,
  maiTagText,
  maiTreeLabel,
  MAX_CARDS,
  takeDownWish,
  wishCards,
  wishAgo,
  wishPlace,
  withoutWish,
  withWish,
  type Bubble,
  type WishCard,
} from './tetWishes.ts';

/** A pretend server: answers or fails each call, and remembers what was asked. */
function server(answers: Record<string, unknown>) {
  const calls: string[] = [];
  const request = async <T,>(method: string, url: string, body?: unknown, headers?: Record<string, string>): Promise<T> => {
    calls.push(`${method} ${url} ${JSON.stringify(body ?? null)} ${JSON.stringify(headers ?? {})}`);
    const answer = answers[`${method} ${url}`];
    if (answer instanceof Error) throw answer;
    return answer as T;
  };
  return { calls, request };
}

/** A wish written `minute` minutes into the season. */
const wish = (username: string, minute: number, text = `Wish from ${username}`): TetWish => ({
  username,
  text,
  at: new Date(Date.UTC(2027, 0, 16, 0, minute)).toISOString(),
});

test('hanging a wish sends the cleaned text with my login and gives back the stored wish', async () => {
  const stored = wish('lan', 1, 'An khang thịnh vượng');
  const { calls, request } = server({ 'PUT /api/tet/wish': stored });
  assert.deepEqual(await hangWish('tok', '  An khang\nthịnh vượng ', request), { ok: true, value: stored });
  assert.deepEqual(calls, ['PUT /api/tet/wish {"text":"An khang thịnh vượng"} {"Authorization":"Bearer tok"}']);
});

test('a wish that breaks the rules is explained without asking the server', async () => {
  const { calls, request } = server({});
  assert.deepEqual(await hangWish('tok', '   ', request), { ok: false, error: 'Write a wish first.' });
  assert.deepEqual(await hangWish('tok', 'x'.repeat(151), request), { ok: false, error: 'Your wish is too long. Keep it to 150 characters.' });
  assert.deepEqual(calls, []);
});

test('a refused or failed call comes back as words to show, never as a throw', async () => {
  const { request } = server({
    'PUT /api/tet/wish': new ApiFailure(409, 'Wishes open on 16 Jan.'),
    'DELETE /api/tet/wish': new ApiFailure(0, 'Could not reach the server. Check your connection and try again.'),
  });
  assert.deepEqual(await hangWish('tok', 'Sớm quá', request), { ok: false, error: 'Wishes open on 16 Jan.' });
  assert.deepEqual(await takeDownWish('tok', request), { ok: false, error: 'Could not reach the server. Check your connection and try again.' });
});

test('taking down my wish, and the admin taking down anyone’s', async () => {
  const { calls, request } = server({
    'DELETE /api/tet/wish': { removed: true },
    'DELETE /api/tet/wish/__proto__': { removed: false },
    'DELETE /api/tet/wish/a%2Fb': { removed: true },
  });
  assert.deepEqual(await takeDownWish('tok', request), { ok: true, value: true });
  assert.deepEqual(await adminTakeDownWish('pw', '__proto__', request), { ok: true, value: false });
  assert.deepEqual(await adminTakeDownWish('pw', 'a/b', request), { ok: true, value: true });
  assert.equal(calls[0], 'DELETE /api/tet/wish null {"Authorization":"Bearer tok"}');
  assert.equal(calls[1], 'DELETE /api/tet/wish/__proto__ null {"x-admin-password":"pw"}');
});

test('a confirmed wish goes to the front of the view, and a taken-down one leaves it', () => {
  const view: TetView = { season: null, open: true, wishes: [wish('bob', 2), wish('lan', 1)] };
  const edited = wish('lan', 3, 'Mới');
  assert.deepEqual(withWish(view, edited).wishes, [edited, wish('bob', 2)]);
  assert.deepEqual(withoutWish(view, 'bob').wishes, [wish('lan', 1)]);
  assert.equal(view.wishes.length, 2);
});

// ---- Cards -------------------------------------------------------------------------------------

const spots = (cards: WishCard[]) => Object.fromEntries(cards.map((c) => [c.username, c.spot]));

test('the first cards hang newest first in the tree’s spot order, at most 24', () => {
  const many = Array.from({ length: 30 }, (_, i) => wish(`p${i}`, i));
  const cards = wishCards(many);
  assert.equal(MAX_CARDS, 24);
  assert.equal(cards.length, 24);
  assert.deepEqual(cards.slice(0, 3).map((c) => [c.username, c.spot]), [['p29', 0], ['p28', 1], ['p27', 2]]);
  assert.equal(cards.at(-1)!.username, 'p6');
  assert.deepEqual(wishCards([]), []);
});

test('a card keeps its spot when its writer edits it or someone else’s comes or goes', () => {
  const first = wishCards([wish('a', 1), wish('b', 2), wish('c', 3)]);
  assert.deepEqual(spots(first), { c: 0, b: 1, a: 2 });
  // a edits: newest now, but stays where it hangs.
  const edited = wishCards([wish('a', 9, 'new words'), wish('b', 2), wish('c', 3)], first);
  assert.deepEqual(spots(edited), { c: 0, b: 1, a: 2 });
  assert.equal(edited[0]!.text, 'new words');
  // b is taken down and d arrives: d takes the free spot.
  const swapped = wishCards([wish('a', 9), wish('c', 3), wish('d', 10)], edited);
  assert.deepEqual(spots(swapped), { d: 1, c: 0, a: 2 });
  assert.deepEqual(swapped.map((c) => c.username), ['d', 'a', 'c']);
});

test('when the tree is full, a new wish takes the spot of the oldest card, which leaves', () => {
  const full = wishCards(Array.from({ length: 24 }, (_, i) => wish(`p${i}`, i)));
  const oldestSpot = full.find((c) => c.username === 'p0')!.spot;
  const next = wishCards([...Array.from({ length: 24 }, (_, i) => wish(`p${i}`, i)), wish('new', 99)], full);
  assert.equal(next.length, 24);
  assert.equal(next.find((c) => c.username === 'new')!.spot, oldestSpot);
  assert.equal(next.some((c) => c.username === 'p0'), false);
  for (const card of next.filter((c) => c.username !== 'new')) assert.equal(card.spot, full.find((c) => c.username === card.username)!.spot);
});

// ---- Bubble ------------------------------------------------------------------------------------

/** Runs the bubble every second for `seconds`, and lists who showed, once per turn. */
function watch(wishes: TetWish[], seconds: number, start: Bubble | null = null, t0 = 0) {
  let bubble = start;
  const shown: string[] = [];
  for (let s = 0; s <= seconds; s++) {
    bubble = bubbleAt(wishes, bubble, t0 + s * 1000);
    if (bubble && shown.at(-1) !== bubble.username) shown.push(bubble.username);
  }
  return { bubble, shown };
}

test('the bubble shows each wish for 8 seconds, newest first, round and round', () => {
  const wishes = [wish('a', 1), wish('b', 2), wish('c', 3)];
  let bubble = bubbleAt(wishes, null, 0);
  assert.deepEqual(bubble, { username: 'c', since: 0, next: ['b', 'a'], seen: wishes[2]!.at });
  assert.equal(bubbleAt(wishes, bubble, BUBBLE_MS - 1), bubble);
  bubble = bubbleAt(wishes, bubble, BUBBLE_MS);
  assert.equal(bubble!.username, 'b');
  assert.deepEqual(watch(wishes, 47).shown, ['c', 'b', 'a', 'c', 'b', 'a']);
  assert.equal(bubbleWish(wishes, bubble)!.text, 'Wish from b');
});

test('a new or edited wish shows next, then the round carries on', () => {
  const wishes = [wish('a', 1), wish('b', 2), wish('c', 3)];
  // c is showing, b is next.
  let bubble = bubbleAt(wishes, null, 0)!;
  // a edits theirs 3 seconds in: it shows next, before b.
  const edited = [wish('a', 10, 'Edited'), wish('b', 2), wish('c', 3)];
  bubble = bubbleAt(edited, bubble, 3000)!;
  assert.deepEqual([bubble.username, bubble.since, bubble.next], ['c', 0, ['a', 'b']]);
  // Then a new round, newest first: a again, as it is the newest now.
  assert.deepEqual(watch(edited, 24, bubble, 4000).shown, ['c', 'a', 'b', 'a']);
  // A brand-new wish does the same.
  const added = [...edited, wish('d', 11)];
  assert.equal(bubbleAt(added, bubbleAt(added, bubble, 4000), BUBBLE_MS)!.username, 'd');
});

test('editing the wish that is showing gives its new words a full turn', () => {
  const bubble = bubbleAt([wish('a', 1), wish('b', 2)], null, 0)!;
  const after = bubbleAt([wish('a', 1), wish('b', 9, 'Better')], bubble, 6000)!;
  assert.deepEqual([after.username, after.since, after.next], ['b', 6000, ['a']]);
  assert.equal(bubbleAt([wish('a', 1), wish('b', 9, 'Better')], after, 6000 + BUBBLE_MS - 1)!.username, 'b');
});

test('a wish taken down gives way at once, and the bubble hides when none are left', () => {
  const bubble = bubbleAt([wish('a', 1), wish('b', 2)], null, 0)!;
  assert.equal(bubble.username, 'b');
  const after = bubbleAt([wish('a', 1)], bubble, 1000)!;
  assert.deepEqual([after.username, after.since], ['a', 1000]);
  // One wish stays up, turn after turn.
  assert.equal(bubbleAt([wish('a', 1)], after, 1000 + BUBBLE_MS)!.username, 'a');
  assert.equal(bubbleAt([], after, 2000), null);
  assert.equal(bubbleWish([wish('a', 1)], null), null);
});

test('changed wishes: none on first load, then the new and edited ones', () => {
  const before = [wish('lan', 1), wish('minh', 2)];
  assert.deepEqual(changedWishes(null, before), []);
  assert.deepEqual(changedWishes(before, [wish('lan', 5), wish('minh', 2), wish('an', 6)]).sort(), ['an', 'lan']);
  assert.deepEqual(changedWishes(before, [wish('minh', 2)]), []);
});

test('the dialog counts a draft as the server will, never as a text box’s maxLength', () => {
  assert.equal(draftLength('  An  khang\n thịnh vượng  '), 'An khang thịnh vượng'.length);
  assert.equal(draftLength('e\u0323\u0302'), 1);
  assert.equal(draftLength('🧧🌼'), 2);
  assert.equal(draftLength('   '), 0);
});

test('the tree’s name and tag say how many wishes, and what to do', () => {
  assert.equal(maiTreeLabel(0), 'Mai tree, no New Year wishes yet. Open to hang the first one.');
  assert.equal(maiTreeLabel(1), 'Mai tree, 1 New Year wish. Open to read them and hang yours.');
  assert.equal(maiTreeLabel(5), 'Mai tree, 5 New Year wishes. Open to read them and hang yours.');
  assert.deepEqual([maiTagText(0), maiTagText(1), maiTagText(6)], ['Mai · Hang a wish', 'Mai · 1 wish', 'Mai · 6 wishes']);
});

test('when a wish was hung, in words', () => {
  const now = new Date('2027-01-20T12:00:00Z');
  const ago = (ms: number) => wishAgo(new Date(now.getTime() - ms).toISOString(), now);
  assert.equal(ago(20_000), 'just now');
  assert.equal(ago(-60_000), 'just now');
  assert.equal(ago(5 * 60_000), '5 min ago');
  assert.equal(ago(3 * 3_600_000), '3 h ago');
  assert.equal(ago(30 * 3_600_000), 'yesterday');
  assert.equal(ago(50 * 3_600_000), '2 days ago');
});

test('a wish shows exactly once: in the map’s bubble when it fits, else in the side panel', () => {
  assert.equal(wishPlace(true, true), 'map');
  assert.equal(wishPlace(true, false), 'panel');
  // No wish, or a map that hasn't said yet: neither.
  assert.equal(wishPlace(false, false), null);
  assert.equal(wishPlace(false, true), null);
  assert.equal(wishPlace(true, null), null);
});
